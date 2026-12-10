# Documento de Arquitectura de Software
## Proyecto: Portafolio
**Versión:** 1.3.0

---

## 1. Topología del Sistema
Mi portafolio utiliza una aplicación fullstack de Next.js (App Router) desplegada de forma nativa en Vercel. La aplicación web, sus Route Handlers y Server Actions permanecen en el mismo proyecto; una imagen OCI equivalente conserva la portabilidad para ejecución local o proveedores alternativos.

* **Dominio y DNS:** Cloudflare en modo DNS only.
* **Aplicación y API:** Vercel con Next.js y Vercel Functions.
* **Dominio relacional y vectorial:** PostgreSQL y pgvector alojados en Supabase.
* **Correo de contacto:** Resend con plantillas React Email y Gmail como destino.
* **IA:** Google Gemini para documentos, proyectos y chat contextual. Las conversaciones se guardan en el PostgreSQL existente con RLS y retención de tres días.

### 1.1 Internacionalización y Preferencias de Interfaz
Los prefijos `/es` y `/en` son obligatorios para las rutas públicas. El Proxy interviene solo en `/`: selecciona español cuando es el idioma principal aceptado por el navegador e inglés para cualquier otro idioma. Cualquier otra ruta sin prefijo o con un idioma no soportado devuelve 404.

Los textos de interfaz que no son contenido administrable permanecen en diccionarios JSON cargados exclusivamente en el servidor. El contenido profesional se consulta en PostgreSQL usando un idioma previamente validado. La preferencia visual inicial se obtiene del tema del sistema mediante `next-themes`; una selección manual tiene prioridad y queda persistida en el navegador.

---

## 2. Estrategia de Persistencia de Datos

### 2.1 Base de Datos Primaria: PostgreSQL (Supabase)
PostgreSQL almacenará las entidades estructuradas del portafolio y el CV, además de los vectores del sistema RAG. Prisma 7.10 con `@prisma/adapter-pg` será la capa de acceso de la aplicación a estos datos, administrados desde el CMS. Los scripts operativos de conectividad pueden usar `pg` directamente sin exponer consultas de dominio.

Los datos independientes del idioma, como fechas, URLs, orden, visibilidad y telemetría, permanecerán en la entidad principal. Los campos localizables se almacenarán en tablas de traducción con una restricción única por entidad e idioma. Este modelo evita duplicar datos operativos y permite exigir versiones completas en español e inglés desde el CMS.

El esquema ejecutable se encuentra en `prisma/schema.prisma`. Sus decisiones principales son:

* Todas las entidades administrables usan UUID, un `slug` estable, orden, visibilidad y timestamps según corresponda.
* `Profile`, `Experience`, `Education`, `Project`, `SkillCategory` y `Skill` separan los datos operativos de sus tablas de traducción.
* `ProfileTranslation` contiene el título, la biografía pública y el mensaje editable de contacto. La presentación pública no mantiene una biografía corta adicional.
* Las fechas de experiencia y educación se almacenan como `date`; los periodos proporcionados por mes usan el primer día para el inicio y el último día para el final, mientras la interfaz muestra únicamente mes y año. El CMS exige un estado vigente explícito por registro: vigente persiste `endDate = null`, mientras no vigente exige mes final. No existe un indicador global que presuponga empleo o formación actual.
* Los proyectos se identifican por `slug`. `repositoryFullName` y las URLs son opcionales para permitir proyectos privados o sin repositorio publicado.
* `ProjectStatus` normaliza el ciclo de vida y `progressPct` tiene una restricción SQL entre 0 y 100. `lastTelemetryAt` solo cambia al recibir telemetría y no al editar contenido.
* `SkillPresentation` define categorías `ICON_TILES` o `BADGES`. Las claves de icono se resuelven mediante un registro permitido en la aplicación; la base de datos no almacena componentes ni SVG arbitrarios.
* Las categorías de habilidades localizan su título y una descripción breve editable. Las tecnologías se presentan con iconos permitidos y las capacidades abstractas como badges de ancho adaptable.
* pgvector se habilita una vez con el administrador de Supabase. La primera migración verifica esta precondición; la migración de integración de proyectos añade posteriormente vectores de 768 dimensiones para el modelo seleccionado `gemini-embedding-001`.

El seed inicial contiene perfil, una experiencia, una formación académica y tres categorías de habilidades: desarrollo de software e infraestructura con iconos, y habilidades de ingeniería con badges. No crea ni elimina proyectos, por lo que puede repetirse después de incorporar propuestas públicas.

Las consultas públicas deben filtrar por el `Locale` solicitado. El CMS no debe publicar una entidad mientras falte una traducción requerida; por ello, el fallback a inglés aplica al enrutamiento, no a registros incompletos dentro de la base de datos.

### 2.2 Acceso Público, CV Y Caché

Las rutas localizadas conservan metadatos independientes de PostgreSQL para que el build no necesite credenciales. El Server Component de contenido llama a `connection()` antes del DAL, por lo que Prisma solo se ejecuta al recibir una petición. `unstable_cache` mantiene DTOs separados para el portafolio y el CV por idioma durante 300 segundos; ambos usan la etiqueta `portfolio`, que el CMS invalida después de una transacción exitosa. El portafolio filtra mediante `showOnPortfolio`, mientras `/es/cv` y `/en/cv` filtran mediante `showOnCv` y ofrecen una composición HTML optimizada para impresión A4 o Carta. El CV usa una columna principal amplia para resumen, experiencia, proyectos y educación, junto a una columna complementaria más estrecha para habilidades e idiomas.

El DAL selecciona únicamente campos públicos, exige la traducción solicitada, convierte fechas y enums a valores serializables y valida URLs externas. Los componentes nunca reciben modelos Prisma ni acceden directamente a variables de entorno. Una inconsistencia de contenido produce el estado de error localizado en lugar de mezclar idiomas o presentar datos parciales.

### 2.3 Documentos Profesionales Generados

`AiContext`, `JobApplication` y `DocumentArtifact` forman un subsistema privado. El contexto actual se actualiza en su misma fila; cada solicitud guardada conserva la vacante original y produce artefactos `ATS_CV` y `COVER_LETTER`. Los artefactos registran locale, modelo, hash de fuentes, estado y contenido JSONB validado, sin contadores internos. `AiContext` conserva el nombre físico de la tabla mediante un mapping; la migración final impone un único contexto actual. La transición de esquema se detalla en [document-schema-transition.md](document-schema-transition.md). El CMS permite filtrar y eliminar artefactos; cuando una solicitud sin seguimiento (sin oportunidad ni eventos) pierde su último artefacto, también elimina la fila huérfana; una postulación con seguimiento conserva su historial. No se almacena HTML generado.

La generación es manual y requiere simultáneamente autorización, `CMS_WRITES_ENABLED=true`, `DOCUMENT_GENERATION_ENABLED=true` y al menos una clave en `GEMINI_API_KEYS`. Gemini recibe las fuentes como JSON tratado como datos y devuelve JSON conforme a un schema cerrado. El servidor valida la respuesta con Zod, exige que los slugs coincidan exactamente y entrega al cliente únicamente un borrador narrativo efímero. El administrador puede editar ese contenido antes de guardarlo. La procedencia inmutable del borrador se firma con `AUTH_SECRET`, y su UUID actúa como clave idempotente ante reintentos. La acción de guardado vuelve a cargar las fuentes, rechaza el borrador si cambió su `sourceHash` y recompone fechas, empresas, URLs, habilidades e identidad desde el DTO canónico; así la IA y el editor solo controlan síntesis, descripciones y bullets.

Las claves de Gemini forman un pool server-only sin persistencia. Cada instancia activa selecciona un inicio aleatorio y asigna las solicitudes sucesivas por round-robin. Si una credencial recibe `401`, `403`, `408`, `425`, `429` o un error `5xx`, si falla la red, o si la respuesta no satisface el contrato estructurado, la misma solicitud prueba una vez cada clave restante en orden circular. También se permite continuar ante un `400` que identifique explícitamente una API key inválida, caducada o bloqueada; los demás errores `4xx` no se reintentan porque cambiar de credencial no puede corregir la solicitud. La coordinación es deliberadamente local a cada instancia serverless; el inicio aleatorio evita concentrar todos los cold starts en la primera clave sin introducir almacenamiento compartido.

El CV público se genera por locale en primera persona, se edita en el workspace y solo se guarda como borrador cuando el administrador lo confirma; otra acción separada permite publicarlo. Publicar archiva el CV público anterior. `sourceHash` permite marcar documentos desactualizados sin regenerarlos. Si se elimina el CV publicado, `/es/cv` o `/en/cv` vuelve al CV derivado directamente de las fuentes. Los CV ATS y cartas siguen el mismo flujo de generación, edición y guardado y permanecen bajo `/admin`. La vista privada y el documento impreso usan los mismos componentes React y estilos de impresión que el CV público; el navegador permite imprimir o guardar esa composición como PDF sin mantener un segundo renderizador ni persistir binarios duplicados. Los documentos se consultan con filtros y paginación server-side y la interfaz se actualiza mediante el App Router después de cada mutación.

### 2.4 Presentación y Evolución de Proyectos

Las cards usan una portada tipográfica con nombre, resumen, tecnologías y un mapa de áreas documentadas. El modal presenta un atlas: resumen y enlaces, tecnologías, problema/solución, experiencia pública, administración de datos y operación, arquitectura, hitos a todo el ancho y decisiones/resultados. Los tres campos de áreas son opcionales en el JSONB narrativo para conservar snapshots anteriores; se generan en ambos idiomas solo cuando las fuentes los respaldan. Las capturas forman una galería secundaria con proporciones uniformes, sin recorte y con ampliación al original, identificadas como evidencias de su versión de origen. Los hitos globales y personales se separan. En móvil el modal ocupa la pantalla. Su ámbito de foco está anclado al viewport sin transformaciones ni recorte; la burbuja conserva sus coordenadas y tamaño sobre la ficha.

`ProjectIntegration` vincula un repositorio por ID estable: los públicos con el token compartido y los privados o de organizaciones mediante una instalación de la GitHub App (véase [project-disclosure-rollout.md](project-disclosure-rollout.md#vinculación-unificada)). El worker descubre metadatos, documentación, manifiestos, una muestra de código/pruebas, actividad de GitHub e imágenes. Gemini genera y reevalúa hitos fundamentados; el servicio valida citas textuales, conserva IDs y guarda estado, justificación ES/EN, extractos y hashes junto al snapshot en la columna JSONB `ProjectKnowledge.narrative`. No hay archivo de hitos requerido ni edición/publicación manual. Las imágenes se descubren en enlaces Markdown y carpetas habituales u opcionales por propósito; los binarios permanecen en GitHub. El avance cuenta objetivos completados con pesos iguales, incluyendo los no verificados en el denominador; no representa esfuerzo ni terminación total. Las comprobaciones de lease y fuentes protegen la sustitución atómica de la publicación anterior. Los snapshots legacy se reevalúan automáticamente en la próxima sincronización, sin DDL adicional.

Gemini redacta campos estructurados ES/EN y analiza imágenes reales normalizadas por Sharp; las clasifica por carpetas `interface`, `features`, `diagrams` y `results` y describe solo contenido observable. Reutiliza el análisis visual por hash/modelo/política. `gemini-embedding-001` produce vectores normalizados de 768 dimensiones; `ProjectKnowledgeChunk` los almacena en `extensions.vector(768)`. RAG recupera hasta seis fragmentos públicos, incluidas observaciones visuales identificadas como tales, valida citas y responde con referencias o abstención. Las cuotas no guardan conversaciones. La recuperación automática combina el webhook, el cron diario y un scheduler de quince minutos en GitHub Actions. Véase [project-integration.md](project-integration.md).

### 2.5 Apariencia Del Sitio

`SiteSettings` (fila única), `SiteSettingsTranslation` (ES/EN) y `SiteMedia` guardan la identidad pública: marca, iniciales, logo, foto, portada, textos de la portada, metadatos e idiomas del CV. Las imágenes se normalizan con Sharp a WebP (el logo admite SVG saneado) y se guardan como `bytea`; `/api/site-media/[id]` las sirve con caché inmutable porque cada subida crea un identificador nuevo. `getSiteIdentity(locale)` usa `unstable_cache` con la etiqueta `portfolio` y, si la base no responde, devuelve valores neutros de los diccionarios y `SITE_URL`. La versión optimista de `SiteSettings` cubre solo los textos para que una subida de imagen no invalide un formulario abierto. Las redes viven en `SocialLink` y se administran desde Perfil.

### 2.6 Capa De IA

`src/lib/ai` define un contrato común de salida estructurada (`generateStructured`) con adaptadores para Gemini, Anthropic, OpenAI y endpoints compatibles con OpenAI. `AiSettings` guarda por tarea (`documents`, `projects`, `jobs`, `assistant`) el proveedor, el modelo y, para Claude, el esfuerzo. La resolución descarta proveedores sin credenciales y vuelve al primero disponible. Cada adaptador recibe el mismo esquema JSON y el servidor valida la respuesta con Zod antes de usarla. El chat público usa llamadas a funciones de Gemini y el RAG conserva `gemini-embedding-001`.

### 2.7 Búsqueda De Empleo

El módulo extiende el subsistema de documentos. `JobApplication` añade estado, canal, portal, contacto, fechas de seguimiento, `sharedSnapshot` y `updatedAt` optimista; las solicitudes previas pasan a "Preparando". Tablas nuevas:

* `JobSearchProfile` (fila única): criterios de búsqueda, datos compartidos por defecto y preferencias.
* `JobSource` y `JobOpportunity`: fuentes y ofertas con `dedupeKey` único, requisitos y la afinidad (`match` JSONB) cacheada por `matchHash`.
* `JobApplicationEvent`: línea de tiempo con tipo y origen (usuario, sistema, Gmail, asistente o Claude Code).
* `ShareLink`: enlaces privados por artefacto con hash del token, caducidad, revocación y visitas únicas.
* `MailboxConnection` y `MailboxMessage`: conexión de Gmail con token cifrado y metadatos clasificados.
* `JobAssistantThread`, `JobAssistantMessage` y `JobAttachment`: conversaciones, propuestas (JSONB) y capturas.
* `AccessToken`: tokens MCP como hash, con caducidad, revocación y último uso.

`DocumentKind` añade `MESSAGE` y `CUSTOM`. La descarga de ofertas (`safe-fetch`) resuelve DNS, rechaza direcciones privadas y acota redirecciones, tiempo y tamaño. El envío usa Resend con una clave de idempotencia derivada de la postulación y de la petición revisada. Ningún proceso automático envía: el cron (`/api/cron/jobs`), el asistente y el servidor MCP (`/api/mcp`, JSON-RPC sin estado) solo crean datos o propuestas que el propietario aplica con Server Actions que revalidan. Guía de uso en [job-search.md](job-search.md).

---

### 2.8 Ajustes Desde El Panel

`PlatformSetting` guarda pares clave-valor cuyos nombres coinciden con las variables históricas (`RESEND_API_KEY`, `JOB_SEARCH_ENABLED`…). El registro `src/lib/platform/registry.ts` define cada clave, su grupo en Configuración y su formato (interruptor, secreto, URL, correo, remitente, modelo, PEM…), y valida la forma de cada valor antes de guardarlo.

- **Lectura:** `platformValue`, `platformValues` y `platformFlag` (`src/lib/platform/settings.ts`) devuelven el valor del panel o, si no existe, la variable de entorno. Un interruptor apagado en el panel gana a una variable en `true`. Cada instancia cachea la tabla 30 segundos; guardar limpia la caché local. Si la tabla aún no existe o la base no responde, se usan las variables.
- **Secretos:** se cifran con AES-256-GCM (`v1:iv:tag:datos`, comprobado por un `CHECK`) con la clave de `integrationKey()`: `INTEGRATIONS_ENCRYPTION_KEY` o, si falta, HKDF-SHA256 de `AUTH_SECRET`. Nunca vuelven al navegador; la pantalla indica solo su origen (panel, variable o sin configurar). Un secreto que no puede descifrarse se trata como ausente y se marca para volver a escribirlo.
- **Preview:** ignora la tabla por completo y, con otro `AUTH_SECRET`, tampoco podría descifrarla. Guardar exige administrador y `isCmsWriteEnabled()`.
- **Módulos:** `src/lib/platform/features.ts` combina el interruptor de escritura con cada módulo (`isJobSearchEnabled`, `isGmailSyncEnabled`, `isMcpEnabled`, `isDocumentGenerationEnabled`, `contactConfiguration`, `applicationSender`); chat y proyectos tienen sus equivalentes en sus módulos. Todas son asíncronas.
- **Estado:** `getCapabilities()` calcula cada función con los valores efectivos y enumera lo que falta por nombre de ajuste; Configuración lo enlaza al campo correspondiente o muestra el nombre de la variable de despliegue.

## 3. Estrategia de Autenticación y Autorización

El chat público tiene su propio límite de identidad por cookie opaca y nunca usa
la cookie OAuth como identidad del visitante. `ChatConversation`, `ChatTurn` y
`ChatMessage` están protegidos por RLS para impedir acceso directo de roles públicos.
El servidor aplica propiedad de conversación, idempotencia y leases; el administrador
se autoriza mediante el mecanismo existente. Las conversaciones no se mezclan con
el corpus vectorial público. La retención se evalúa por mensaje (72 horas), con
excepciones de fijado. Véase [chat.md](chat.md).

### 3.1 Autenticación (SSO con GitHub)
El acceso al CMS se realiza exclusivamente mediante Single Sign-On con GitHub. NextAuth.js orquesta OAuth 2.0 sin gestionar contraseñas propias y mantiene una sesión JWT cifrada con una duración absoluta máxima de doce horas. Un timestamp firmado e inmutable evita que la renovación deslizante prolongue ese límite.

* **Credenciales:** `AUTH_GITHUB_ID` y `AUTH_GITHUB_SECRET`, generados en GitHub.
* **Sesión:** JWT cifrado mediante `AUTH_SECRET`, sin tablas de cuentas o sesiones.
* **Entornos:** local, Preview y Production usan aplicaciones OAuth y secretos independientes.
* **Minimización:** la autorización no solicita scopes adicionales de GitHub. Se consulta una vez el perfil público, se descartan nombre, correo y avatar, y solo el ID numérico se conserva en el JWT y la sesión.

Las rutas `/admin/*` y `/api/auth/*` se redirigen primero al origen declarado en `NEXTAUTH_URL` cuando un alias alternativo alcanza la aplicación. Esto evita iniciar OAuth en un host y recibir el callback en otro, donde no existiría la cookie de estado que protege el flujo.

El origen se valida antes de redirigir: debe contener exclusivamente esquema y host, usar HTTPS fuera de loopback y coincidir con `davidaranda.dev` en Production o `preview.davidaranda.dev` en Preview. La aplicación publica además CSP, protección anti-framing, `nosniff`, política de permisos y referrer policy; `/api/auth/*` declara `noindex, nofollow`. La pantalla de acceso no recopila credenciales y comunica la minimización aplicada al perfil de GitHub.

NextAuth.js no presenta su página de acceso integrada. Tanto un inicio directo como la recuperación posterior a un callback interrumpido pasan por `/admin/auth-error`, recuperan el locale guardado y vuelven a la pantalla de acceso propia; así no se mezclan estilos, recursos externos ni formularios de fallback con el CMS.

### 3.2 Autorización (Whitelist por Entorno)
El acceso a `/admin/*` está restringido al propietario del ecosistema. El callback de autenticación compara `account.providerAccountId`, el identificador numérico que NextAuth.js normaliza desde GitHub, con `ADMIN_GITHUB_ID`; después, el DAL vuelve a comparar ese ID en cada petición para revocar sesiones existentes cuando cambie la whitelist. El perfil crudo, el correo y el login no participan en la autorización porque pueden variar o ser mutables.

```typescript
callbacks: {
  async signIn({ account }) {
    return account?.provider === "github"
      && account.providerAccountId === process.env.ADMIN_GITHUB_ID;
  }
}
```

`/admin` detecta el idioma y redirige a `/admin/es` o `/admin/en`. El login permanece fuera del layout protegido, mientras el dashboard y cada consulta administrativa exigen autorización server-side. El CMS ofrece CRUD de perfil, experiencia, educación, categorías de habilidades, habilidades y proyectos. Las mutaciones usan Server Actions consideradas endpoints públicos: autorizan nuevamente, validan con Zod y ejecutan transacciones Prisma que conservan juntas las traducciones ES/EN.

`updatedAt` actúa como versión optimista para impedir que una pestaña obsoleta sobrescriba una edición reciente. Las categorías reciben además una nueva versión cuando cambia una habilidad hija, para proteger los borrados en cascada. Después del commit se llama `updateTag("portfolio")`; si solo falla esa invalidación, la interfaz confirma que el guardado ocurrió y conserva la nueva versión.

`CMS_WRITES_ENABLED` es una segunda barrera operacional y falla de forma segura. Preview comparte la base Supabase exclusivamente para lecturas: aunque el flag se configure accidentalmente en `true`, `VERCEL_ENV=preview` bloquea las mutaciones. Preview tampoco recibe `DIRECT_URL`, ejecuta migraciones ni ejecuta seeds.

---

## 4. Variables de Entorno

Los secretos estarán disponibles solo en el servidor. El prefijo `NEXT_PUBLIC_` no se utilizará para credenciales, conexiones o firmas.

Solo son obligatorias en el hosting las variables necesarias antes de entrar al panel o que deben ser distintas por entorno: `DATABASE_URL`, `DIRECT_URL`, `SITE_URL`, `NEXTAUTH_URL`, `AUTH_*`, `ADMIN_GITHUB_ID`, `CMS_WRITES_ENABLED` y `CRON_SECRET` (más `PROJECT_GOVERNANCE_ENABLED` como puerta de despliegue). Los interruptores de módulos y las credenciales de servicios (IA, Resend, Turnstile, Google, GitHub, almacenamiento) se gestionan en Configuración (sección 2.8); sus variables de la tabla siguen funcionando como respaldo y un valor del panel tiene prioridad.

| Variable | Propósito |
| --- | --- |
| `SITE_URL` | Origen absoluto usado en canonical y alternates de metadatos. |
| `HOSTNAME` | Interfaz de red utilizada por el servidor del contenedor. |
| `PORT` | Puerto de escucha asignado al contenedor. |
| `HOST_PORT` | Puerto del host utilizado por Docker Compose; no se inyecta en el contenedor. |
| `DATABASE_URL` | Conexión agrupada de Prisma a PostgreSQL/Supabase. |
| `DIRECT_URL` | Pooler de sesión usado por Prisma CLI y migraciones. |
| `NEXTAUTH_URL` | Origen exacto del callback OAuth para cada entorno. |
| `AUTH_SECRET` | Cifrado e integridad de sesiones JWT de Auth.js. |
| `AUTH_GITHUB_ID` | Identificador OAuth de GitHub. |
| `AUTH_GITHUB_SECRET` | Secreto OAuth de GitHub. |
| `ADMIN_GITHUB_ID` | Identificador estable autorizado para el CMS. |
| `CMS_WRITES_ENABLED` | Habilitación explícita de mutaciones administrativas. |
| `DOCUMENT_GENERATION_ENABLED` | Habilitación explícita de llamadas a Gemini y creación de artefactos. |
| `PROJECT_INTEGRATION_ENABLED` | Habilitación explícita de configuración y sincronización de proyectos; bloqueada en Preview. |
| `PROJECT_RAG_ENABLED` | Habilita consultas sobre el corpus público, junto con el flag de integración. |
| `CHAT_ENABLED` | Habilita la burbuja global y persistencia privada; siempre bloqueada en Preview. |
| `PROJECT_GITHUB_TOKEN` | Token opcional de lectura de repositorios públicos y de la actividad del propietario (repositorios propios, de organizaciones y contribuciones) para el listado del CMS. |
| `CONTACT_DELIVERY_ENABLED` | Habilitación explícita de la entrega del formulario. |
| `RESEND_API_KEY` | Credencial server-only para enviar correo mediante Resend. |
| `CONTACT_FROM_EMAIL` | Remitente verificado de las notificaciones de contacto. |
| `CONTACT_TO_EMAIL` | Buzón privado de destino. |
| `TURNSTILE_SITE_KEY` | Identificador público entregado al formulario en runtime. |
| `TURNSTILE_SECRET_KEY` | Credencial server-only para validar Turnstile. |
| `GITHUB_WEBHOOK_SECRET` | Validación de firmas del webhook. |
| `GITHUB_APP_ID` / `GITHUB_APP_PRIVATE_KEY` | GitHub App de solo lectura para repositorios privados y de organizaciones. |
| `GITHUB_APP_WEBHOOK_SECRET` | Validación de firmas del webhook de la App. |
| `GITHUB_APP_SLUG` | Opcional: enlace de instalación de la App en el CMS. |
| `GEMINI_API_KEYS` | Pool server-only de claves de Google Gemini, separadas por comas o saltos de línea. |
| `GEMINI_MODEL` | Modelo Gemini usado para generación; por defecto `gemini-3-flash-preview`. |
| `GEMINI_DIGEST_MODEL` | Opcional: modelo más ligero para los resúmenes por fuente de proyectos; por defecto `GEMINI_MODEL`. |
| `CRON_SECRET` | Autorización de tareas programadas. |
| `PREVIEW_SITE_URL` | Opcional: origen estable de Preview aceptado por el proxy. |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | Proveedor Claude para las tareas configurables. |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | Proveedor OpenAI. |
| `OPENAI_COMPATIBLE_BASE_URL` / `OPENAI_COMPATIBLE_API_KEY` / `OPENAI_COMPATIBLE_MODEL` | Endpoint compatible con OpenAI (local u OpenRouter). |
| `JOB_SEARCH_ENABLED` | Habilita el módulo de empleo; requiere escrituras del CMS. |
| `APPLICATION_FROM_EMAIL` | Remitente de los correos de postulación; por defecto `CONTACT_FROM_EMAIL`. |
| `GMAIL_SYNC_ENABLED` / `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Lectura de Gmail con un cliente OAuth propio. |
| `INTEGRATIONS_ENCRYPTION_KEY` | Opcional: clave AES-256-GCM (32 bytes) de los secretos guardados; si falta se deriva de `AUTH_SECRET` con HKDF. |
| `MCP_ENABLED` | Expone `/api/mcp` para Claude Code. |

El repositorio versiona `.env.example` para desarrollo nativo y `.env.docker.example` para ejecución local en contenedor, ambos sin secretos. Los archivos reales `.env` y `.env.docker` permanecen fuera de Git. Cada plataforma mantiene una configuración equivalente. `SITE_URL` es la única variable de aplicación proporcionada durante el build porque forma parte de los metadatos estáticos. Las variables operativas, conexiones y credenciales se inyectan en runtime; ninguna credencial se incorpora como argumento de build. `NODE_ENV=production` permanece fija como invariante de la imagen.

---

## 5. Entrega y Operación

### 5.1 Flujo de CI/CD

GitHub Actions y Vercel implementan este flujo:

1. Ejecutar pruebas, lint y build en pull requests y pushes a `develop` y `main`.
2. Desplegar `develop` como Preview protegido y `main` como Production público mediante Vercel.
3. Revisar visual y funcionalmente Preview antes de solicitar la promoción a `main`.
4. Aplicar migraciones compatibles mediante el workflow manual y el environment protegido correspondiente.
5. Publicar la imagen OCI `latest` y `sha-<commit>` en GHCR únicamente después de integrar un commit verificado en `main`.
6. Conservar en Vercel, GitHub y los proveedores de datos únicamente los secretos requeridos por cada entorno.

Vercel despliega directamente desde GitHub y no consume la imagen de GHCR. Docker permanece como contrato de portabilidad independiente.

Los metadatos localizados se generan durante el build y usan `SITE_URL` para incorporar canonical y alternates correctos. El contenido profesional se renderiza bajo demanda y recibe `DATABASE_URL` exclusivamente en runtime. Todas las credenciales y conexiones privadas permanecen fuera de la imagen. El área administrativa no carga Vercel Web Analytics.

### 5.2 Flujo de Tráfico

Cloudflare conserva la zona DNS, pero los registros del portafolio permanecen en modo DNS only y apuntan a Vercel para evitar un doble proxy. El recorrido actual es:

```text
Visitante o administrador
  -> Cloudflare DNS
  -> Vercel
  -> Next.js (páginas, Route Handlers y Server Actions)
  -> Supabase / GitHub OAuth / Resend
```

`/api/health/live` comprueba el proceso sin consultar dependencias. `/api/health/ready` verifica PostgreSQL, el perfil, las traducciones públicas y el SHA de Vercel o de la imagen. Esta separación evita interpretar una interrupción temporal de Supabase como un fallo del proceso.

### 5.3 Separación De Entornos

Production y Preview usan la misma base Supabase para evitar un segundo proyecto. Preview solo consulta datos: no ejecuta mutaciones, migraciones ni seeds. El único `DIRECT_URL` reside en el environment `production` de GitHub y solo puede usarse desde `main`. Las aplicaciones OAuth, `AUTH_SECRET` y `NEXTAUTH_URL` se mantienen separadas por origen.

Las integraciones que no deben operar en Preview permanecen detrás de flags server-only específicos. `CONTACT_DELIVERY_ENABLED` controla la entrega del formulario sin depender de `NODE_ENV`; `CMS_WRITES_ENABLED` controla las mutaciones administrativas y `VERCEL_ENV=preview` impone además un bloqueo de seguridad aunque el flag se configure erróneamente.

### 5.4 Estrategia de Portabilidad

El `Dockerfile` funciona como contrato de ejecución para evitar el acoplamiento exclusivo a Vercel. La imagen puede ejecutarse localmente y en cualquier proveedor compatible con OCI. Cloudflare administra el dominio para permitir cambios de origen sin trasladar el DNS autoritativo.
