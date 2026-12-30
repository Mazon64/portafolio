# Despliegue Del Portafolio

## Topología

El portafolio público utiliza `https://davidaranda.dev` y el último Preview de `develop` utiliza `https://preview.davidaranda.dev`. Los demás proyectos pueden usar subdominios como `proyecto.davidaranda.dev` sin compartir rutas, assets ni APIs con este despliegue.

```text
Internet
  -> Cloudflare DNS
  -> Vercel (Next.js y Vercel Functions)
  -> Supabase PostgreSQL
```

Vercel es el destino principal del frontend y despliega directamente desde GitHub. Docker y GHCR se mantienen como una ruta independiente para VPS, NAS u otro proveedor de contenedores.

El formulario de contacto entrega una notificación al correo del dueño mediante Resend, está protegido por Cloudflare Turnstile y no persiste el contenido de los mensajes en PostgreSQL. Resend también entrega los avisos al dueño y las postulaciones.

Vercel Web Analytics recopila páginas vistas y navegación mediante la integración oficial para Next.js. La instrumentación no requiere secretos ni variables adicionales.

## 1. Proyecto En Vercel

1. Importa el repositorio `Mazon64/portafolio` desde el panel de Vercel.
2. Conserva `main` como Production Branch y el directorio raíz predeterminado. `develop` utiliza el entorno Preview integrado de Vercel.
3. Usa el preset de Next.js y deja los comandos de instalación y build en sus valores automáticos.
4. Activa **Automatically expose System Environment Variables**. La ruta de readiness usa `VERCEL_GIT_COMMIT_SHA` para identificar la versión desplegada.
5. Confirma que Production usa Node.js 24. `package.json` también fija `24.x`.
6. En la sección **Analytics** del proyecto, confirma que Web Analytics está habilitado.
7. Activa Vercel Authentication con **Standard Protection** para mantener Production público y exigir acceso al proyecto en los Preview.
8. Vincula `preview.davidaranda.dev` al entorno Preview y a la rama `develop`.
9. Publica una regla WAF `host ends with .vercel.app -> deny` para que la aplicación solo se sirva mediante dominios propios.

`vercel.json` mantiene las funciones en `sfo1`, cerca de la base de datos de Supabase en Oregon. Vercel construye `feature/*` como Preview efímero, `develop` como Preview estable y `main` como Production; los demás prefijos de rama permanecen ignorados. `next.config.ts` genera `output: "standalone"` fuera de Vercel para Docker y lo desactiva en Vercel, donde el adaptador nativo genera su propia salida.

## 2. Variables De Vercel

Configura estas variables en **Settings > Environment Variables**. Todo lo demás (módulos, proveedores de IA, Resend, Turnstile, Google, GitHub y almacenamiento) se guarda en **Admin → Configuración**; ver [Ajustes desde el panel](#ajustes-desde-el-panel).

| Variable | Entornos | Valor |
| --- | --- | --- |
| `DATABASE_URL` | Production y Preview | Transaction Pooler del único proyecto Supabase, puerto `6543` |
| `AUTH_SECRET` | Production y Preview | Valor aleatorio distinto para cada entorno |
| `AUTH_GITHUB_ID` | Production y Preview | Client ID de la aplicación OAuth propia del entorno |
| `AUTH_GITHUB_SECRET` | Production y Preview | Client secret de la aplicación OAuth propia del entorno |
| `ADMIN_GITHUB_ID` | Production y Preview | ID numérico estable de la única cuenta autorizada |
| `CRON_SECRET` | Production | Cadena aleatoria para las tareas programadas |
| `CMS_WRITES_ENABLED` | Preview | `false`, barrera explícita además del bloqueo del código |
| `NEXTAUTH_URL` | Preview | Opcional: `https://preview.davidaranda.dev`, para que los Preview efímeros inicien sesión en el estable |

La dirección pública sale de `VERCEL_PROJECT_PRODUCTION_URL` (el dominio de producción más corto del proyecto, aquí `davidaranda.dev`), así que `SITE_URL` y `NEXTAUTH_URL` no hacen falta en Production. Production guarda cambios por defecto; `CMS_WRITES_ENABLED=false` lo dejaría en solo lectura.

No configures `DIRECT_URL` en Vercel. `postinstall` genera Prisma con una URL ficticia que no establece ninguna conexión. Las migraciones se ejecutan exclusivamente desde GitHub Actions con el pooler de sesión almacenado en el environment `production`.

Preview y Production comparten `DATABASE_URL`, pero Preview nunca escribe: el código rechaza mutaciones cuando `VERCEL_ENV=preview` aunque el flag se herede o configure erróneamente, y Preview conserva `CMS_WRITES_ENABLED=false` como barrera explícita. También ignora los ajustes del panel. Preview no recibe `DIRECT_URL` y nunca ejecuta migraciones ni seeds.

Los cambios de variables en Vercel solo se aplican a deployments nuevos. Después de editar una variable de Production, crea un Redeploy del último deployment de `main` o promueve un nuevo commit verificado; volver a ejecutar únicamente GitHub Actions no actualiza el runtime. Confirma siempre el target **Production** y deja Preview con sus valores propios.

Las claves de Gemini se guardan en **Configuración → IA** y debe haber al menos una. El servidor descarta entradas vacías y duplicadas, reparte solicitudes por round-robin dentro de cada instancia activa y prueba las claves restantes ante `401`, `403`, `408`, `425`, `429`, errores `5xx`, fallos de red o una respuesta estructural inválida. También prueba la siguiente clave ante un `400` que identifique explícitamente una API key inválida o caducada; los demás errores `4xx` detienen el intento. Al agregar, revocar o rotar claves, reemplaza el valor completo; el cambio se aplica en segundos.

Basta con un proveedor de IA. En **Admin → Configuración → IA** se elige el proveedor, el modelo y el esfuerzo de cada tarea (documentos, fichas de proyectos, análisis de ofertas y asistente de empleo); solo se ofrecen los proveedores con credenciales. El chat público y la búsqueda semántica de proyectos (embeddings) siguen en Gemini. Las claves de API de Claude y OpenAI se facturan por uso, aparte de los planes de claude.ai y ChatGPT; para trabajar con una suscripción se conecta el asistente en **Configuración → Asistentes** (sección de búsqueda de empleo).

El modelo de Gemini se elige en Configuración; por defecto es `gemini-3-flash-preview`. Si Google retira una versión, cámbialo allí sin volver a desplegar.

Las integraciones de contacto se limitan a Production mediante el módulo **Formulario de contacto**, porque Preview ignora el panel. En Preview la interfaz permanece disponible, pero `/api/contact` no expone la site key ni llama a Turnstile o Resend y rechaza cualquier intento de entrega con el error genérico del formulario. La generación documental aplica la misma separación con su módulo: Preview puede revisar la interfaz y el fallback del CV, pero nunca envía contexto o vacantes al proveedor de IA.

La dirección del sitio es la de producción también en Preview, para que canonical y alternates nunca anuncien una URL temporal. Vercel evita por defecto que sus Preview Deployments sean indexados. Si el formulario debe probarse fuera de local, se deben crear credenciales separadas de Resend y Turnstile para Preview; nunca se copian los secretos de Production.

### Correo Y Protección Del Formulario

Resend entrega tres tipos de correo: los mensajes del formulario de contacto, los avisos al
dueño y las postulaciones a reclutadores. Los tres salen del mismo dominio verificado.

1. **Dominio de envío.** En Resend → Domains agrega el dominio del sitio (por ejemplo
   `davidaranda.dev`) o un subdominio. Con Cloudflare, **Auto configure** crea los registros
   de envío; si los copias a mano, son el TXT `resend._domainkey` (DKIM) y el registro
   `send`, que es el Return-Path (SPF y rebotes).
   - **El Return-Path se elige al agregar el dominio y no se puede cambiar después.** Por
     defecto es `send.<dominio>`; para otro nombre, como `mail`, escríbelo en
     *Advanced options* antes de crear el dominio. Ese nombre debe estar libre en el DNS:
     borra antes cualquier dominio o registro de Resend que lo use (por ejemplo, un dominio
     de envío `mail.<dominio>` anterior).
   - **No actives Receiving** si el correo del dominio lo recibe otro proveedor (Google
     Workspace, por ejemplo): cambiaría el MX de la raíz.
   - No toques el MX, el SPF ni el DMARC que ya tenga la raíz.
   - Si la clave de API está limitada a un dominio, debe incluir este.
2. **Direcciones**, en **Admin → Configuración → Correo**, cuando Resend marque el dominio
   como verificado:
   - **Tu correo:** donde llegan los mensajes y los avisos (por ejemplo
     `contacto@davidaranda.dev`).
   - **Remitente de avisos:** `Portafolio <avisos@davidaranda.dev>`. No necesita buzón,
     porque solo escribe al dueño.
   - **Remitente de postulaciones:** `Nombre <tu@davidaranda.dev>`. Es la dirección que ven
     los reclutadores; las respuestas van al correo del perfil.
3. **Pruebas.** En **Configuración → Avisos por correo** envía el aviso de prueba y la prueba
   del remitente de postulaciones; ambas llegan solo a tu correo. Envía también un mensaje
   desde el formulario en cada idioma y confirma que **Responder** apunta al visitante.
4. **Forge.** Si el registro de Return-Path es un CNAME a `send.forge.rmta.net`, el dominio ya
   envía con Resend Forge y no hay nada que hacer. Si en *Configuration* aparece
   *Activate Resend Forge*, actívalo con un nombre libre y añade en Cloudflare el CNAME que
   muestre Resend, en modo **DNS only** (nube gris).
   - Forge no tiene costo pero no se puede revertir.
   - Forge no admite seguimiento de aperturas ni clics: con el seguimiento encendido, el
     dominio sigue enviando por la infraestructura anterior. El sitio no lo usa, porque las
     visitas al CV se miden con el enlace privado.
5. **Webhook (opcional).** En Resend → Webhooks crea un endpoint
   `<SITE_URL>/api/webhooks/resend` con los eventos `email.delivered`,
   `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed` y
   `email.suppressed`. Guarda su secreto (`whsec_…`) en Configuración → Correo.
   - Las postulaciones muestran en su historial si el correo se entregó, rebotó o lo
     marcaron como spam, y un problema de entrega genera un aviso.
   - Sin secreto la ruta responde 503 y no procesa nada.
6. **Turnstile.** En Cloudflare Turnstile crea un widget Managed limitado al dominio, guarda
   sus claves en Configuración → Correo y activa **Formulario de contacto** en Módulos.

La notificación usa React Email con una composición editorial monocromática, wordmark tipográfico y fallback de texto plano. El asunto y las etiquetas siguen el locale de origen (`/es` o `/en`); los valores introducidos por el visitante se escapan durante el render de React.

Para desarrollo local se pueden guardar en **Configuración → Correo** las claves de prueba que Cloudflare documenta como **always passes** (site key `1x00000000000000000000AA`, secret key `1x0000000000000000000000000000000AA`).

La site key se entrega al cliente desde `GET /api/contact` en runtime para conservar la portabilidad de la imagen Docker. La secret key y las credenciales de Resend permanecen exclusivamente en el servidor. El endpoint exige que el módulo esté activo y verifica además la acción `contact`, el hostname, el origen, el tamaño, el honeypot y el límite básico por IP antes de solicitar la entrega. La IP se toma de `X-Forwarded-For`, que Vercel sobrescribe; con Docker, el proxy que pongas delante debe hacer lo mismo.

### GitHub OAuth Y CMS

GitHub OAuth Apps admite una URL de callback por aplicación. Crea tres aplicaciones independientes para evitar compartir secretos o callbacks:

| Entorno | Homepage URL | Authorization callback URL |
| --- | --- | --- |
| Local | `http://localhost:3000` | `http://localhost:3000/api/auth/callback/github` |
| Preview | `https://preview.davidaranda.dev` | `https://preview.davidaranda.dev/api/auth/callback/github` |
| Production | `https://davidaranda.dev` | `https://davidaranda.dev/api/auth/callback/github` |

Genera un `AUTH_SECRET` independiente para cada entorno y guarda client secrets exclusivamente en el proveedor correspondiente. `ADMIN_GITHUB_ID` debe ser el ID numérico inmutable, no el login `Mazon64`; se puede consultar mediante la API pública de GitHub y debe verificarse antes de habilitar el CMS.

Las aplicaciones OAuth no necesitan scopes adicionales. NextAuth.js debe enviar un scope vacío, omitir la consulta a `/user/emails` y conservar únicamente el ID numérico del perfil público; el CMS no utiliza correo, avatar, organizaciones ni repositorios para autenticar o autorizar.

Inicia siempre el acceso administrativo desde el dominio canónico de cada entorno. Si un alias alternativo alcanza la aplicación, `/admin/*` y `/api/auth/*` se redirigen hacia el origen canónico (en Production, la dirección del sitio; en Preview, `NEXTAUTH_URL` si se define) antes de comenzar OAuth, porque la cookie de estado y el callback deben pertenecer al mismo origen. Los hosts `*.vercel.app` permanecen denegados por WAF antes de llegar a esta capa.

En Preview, completa primero Vercel Authentication y confirma que su cookie de acceso sigue vigente antes de pulsar **Continuar con GitHub**. Standard Protection también intercepta `/api/auth/callback/github`; sin esa sesión previa, Vercel redirige el callback a su propio SSO antes de que NextAuth.js pueda validarlo.

El panel está disponible en `/admin/es` y `/admin/en`; `/admin` detecta el idioma. NextAuth.js rechaza cualquier proveedor distinto de GitHub y cualquier ID fuera de la whitelist. El DAL y las Server Actions repiten la autorización para no depender del layout. Las escrituras actualizan el perfil y sus dos traducciones en una transacción, rechazan versiones obsoletas e invalidan la caché pública solo después del commit.

Para preparar Preview:

1. Configura en Vercel Preview el mismo `DATABASE_URL` de Production.
2. Crea una aplicación OAuth exclusiva para `https://preview.davidaranda.dev`.
3. Configura `AUTH_SECRET`, las credenciales OAuth y `ADMIN_GITHUB_ID` solo para Preview (y, opcional, `NEXTAUTH_URL`).
4. Configura `CMS_WRITES_ENABLED=false` y comprueba que el formulario rechace mutaciones.
5. Verifica autenticación, autorización, lectura del perfil y cierre de sesión sin editar datos.
6. Revisa `/admin/es/documents`: debe leerse y rechazar la generación.

## 3. Migraciones

### Procedimiento

En GitHub usa únicamente el environment protegido `production` para migraciones:

| Nombre | Tipo | Valor |
| --- | --- | --- |
| `DIRECT_URL` | Secret | Session Pooler del único proyecto Supabase, puerto `5432` |

El workflow manual **Database Migrations** ejecuta `prisma migrate deploy`, comprueba el estado final y solo acepta ejecuciones desde `main`. Configura el environment `production` con revisores requeridos y una regla de deployment branches limitada a `main`: GitHub crea el environment sin ninguna protección y, hasta que la añadas, solo el propio workflow comprueba la rama. Preview no almacena `DIRECT_URL`.

En una instalación nueva, una sola ejecución aplica todas las migraciones en orden. Vercel nunca aplica migraciones durante el build. Para un cambio de esquema en una base que ya está en uso:

1. Crea una migración expand compatible con la versión publicada.
2. Integra en `main` únicamente la migración compatible, sin código que todavía dependa de ella.
3. Ejecuta **Database Migrations** desde `main` después de la aprobación requerida.
4. Verifica que Production y Preview continúen funcionando con el esquema expandido.
5. Promueve en un cambio posterior el código que utiliza el nuevo esquema.
6. Realiza eliminaciones contract incompatibles solo después de retirar todos sus usos.

Las notas siguientes describen cada migración de módulo y cómo se comporta el código mientras falta.

### Documentos

`20260902090000_add_generated_documents` es expand-only. El código captura exclusivamente el error de tabla inexistente y conserva el CV actual, así que es compatible antes y después de la migración. El módulo **Documentos con IA** se activa en Configuración después de confirmar las tablas.

La retirada de contadores documentales e historial de contexto se hizo en fases
separadas (`20260908120000_expand_unversioned_documents` y
`20260909150000_contract_unversioned_documents`): consulta
[document-schema-transition.md](document-schema-transition.md). La migración expand
precede al código de escritura; la migración contract solo se ejecuta después del
cambio de aplicación y del retiro de deployments antiguos. Su inclusión en Git no
equivale a su ejecución en la base compartida.

`20261230090000_archive_generated_documents` es expand-only: permite archivar cualquier
documento generado sin fecha de publicación. Mientras falta, si existe algún documento sin
archivar, guardar la privacidad de un proyecto falla sin aplicar ningún cambio, y tampoco
se completa la retirada al desinstalar la GitHub App. Aplícala antes de restringir un proyecto.

### Chat Contextual

`20260915100000_contextual_chat` es expand-only y se entregó antes que el código
que la usa: primero la migración, aplicada por el workflow protegido desde `main`, y
después la aplicación. Mientras falta, el listado administrativo informa de la
migración pendiente. El rol migrador y servidor `prisma` es propietario de las
tablas; RLS bloquea a roles públicos de Supabase. El chat se activa con el módulo
**Chat público** en Configuración → Módulos de Production. Preview ignora el panel y
rechaza escrituras incluso si se configura erróneamente.

El workflow `Chat Retention` llama a `/api/cron/chat-cleanup` cada quince minutos
(GitHub no garantiza ese intervalo y puede retrasarlo horas) usando el secret existente `PROJECT_SYNC_CRON_SECRET`/`CRON_SECRET`; Vercel mantiene
una ejecución diaria de respaldo a las 06:15 UTC. No depende de Gemini ni de que el chat esté
habilitado, para conservar la retención durante una pausa del servicio. Las
comprobaciones y el contrato de cookie se describen en [chat.md](chat.md).

### Integración De Proyectos

`20260909220000_project_integration` crea la integración, la cola y el corpus
vectorial; `20261003100000_project_disclosure` añade las políticas de divulgación, los
repositorios privados y la evidencia interna (orden de entrega en
[project-disclosure-rollout.md](project-disclosure-rollout.md)). Las dos se aplicaron
antes del código dependiente. `extensions.vector` ya debe existir; las migraciones no
instalan extensiones. El contrato y la operación del módulo están en
[project-integration.md](project-integration.md).

Se activa en **Configuración → Módulos** de Production, con el secreto del webhook
(Configuración → GitHub), `CRON_SECRET` y un proveedor de IA. El token personal de
GitHub es opcional y de solo lectura. Preview ignora estos ajustes y ninguna
credencial se incorpora a builds.

#### GitHub App

La App es lo único que da acceso a repositorios privados o de organizaciones:

1. En GitHub → **Settings → Developer settings → GitHub Apps → New GitHub App**, usa el
   dominio del sitio como homepage.
2. **Permisos de repositorio** en *Read-only*: `Contents`, `Issues` y `Pull requests`
   (`Metadata` se añade sola). GitHub solo muestra un evento después de elegir el permiso
   que lo cubre: `Push` y `Release` dependen de `Contents`; `Issues` y `Milestone`, de
   `Issues`; `Repository`, de `Metadata`.
3. **Webhook:** `<SITE_URL>/api/webhooks/github-app` con un secreto aleatorio. Marca
   `Push`, `Repository`, `Issues`, `Milestone` y `Release`; los eventos de instalación
   llegan sin marcarlos.
4. Tras crearla, genera la **clave privada** (`.pem`). En **Configuración → GitHub** guarda
   el *App ID* numérico (no el Client ID), el slug (la última parte de
   `github.com/settings/apps/<slug>`), el secreto del webhook y el contenido del `.pem`.
5. **Install App** en tu cuenta con los repositorios que quieras. Para una organización,
   primero **Advanced → Make public** y después instálala en ella; hacerla pública solo
   permite instalarla en otras cuentas, nunca vincula repositorios ajenos.
6. Comprueba la entrega: en **Advanced → Recent Deliveries** el `ping` debe responder `200`
   (`403` es un secreto distinto; `503`, que falta el secreto o el módulo está apagado).

El webhook por repositorio (`/api/webhooks/github`, «Secreto del webhook de repositorio»)
es una alternativa sin App para repositorios públicos; cada endpoint valida solo su propio
secreto.
`20261228100000_project_sync_states` es expand-only: amplía dos restricciones para que la
base acepte los estados que el código ya escribe, `UNCHANGED` en `ProjectSyncJob` y
`RETIRED` en `ProjectKnowledge`. Mientras falta, una sincronización sin cambios agota sus
intentos (la ficha publicada no cambia) y no se puede retirar un proyecto cuyo repositorio
pasó a privado.

El cron de Vercel ejecuta `/api/cron/project-sync` diariamente a las 06:00 UTC.
El workflow `Project Sync Recovery` lo invoca cada quince minutos desde `main`, aunque GitHub puede retrasarlo horas;
su secret de repositorio `PROJECT_SYNC_CRON_SECRET` debe coincidir con `CRON_SECRET`
de Vercel. Este workflow y `Chat Retention` solo corren cuando el repositorio define las
variables de Actions `SCHEDULED_SYNC_ENABLED=true` y `SITE_URL` (por ejemplo
`https://davidaranda.dev`), así un fork no llama a un dominio ajeno. Sin ellas los dos
workflows aparecen como omitidos en Actions; se crean con
`gh variable set SITE_URL --body https://tu-dominio` y
`gh variable set SCHEDULED_SYNC_ENABLED --body true`, y un *Run workflow* manual de
**Project Sync Recovery** confirma que ya no se omite. No accede a la base ni ejecuta migraciones. El webhook inicia trabajo
con `after()` y debe escuchar `push`, `repository`, `milestone`, `issues` y `release`.
Vincular un repositorio inicia publicación automática; no hay paso manual de
publicación del corpus. Los hitos se generan por IA y se guardan con evidencia en
el snapshot JSONB existente, sin migración adicional ni manifiestos en el repo.
Las imágenes se descubren en enlaces Markdown, carpetas de capturas o carpetas
opcionales por propósito y se analizan sin guardar binarios en PostgreSQL.
El webhook acelera los cambios, pero la reconciliación diaria también sincroniza
repositorios sin webhook: el usuario solo necesita vincular `propietario/nombre`.

### Apariencia E IA Por Tarea

`20261210100000_site_settings_and_ai` es expand-only: crea `SiteSettings`,
`SiteSettingsTranslation` y `SiteMedia` (marca, textos de portada, metadatos, logo, foto y
portada) y `AiSettings` (proveedor, modelo y esfuerzo por tarea), todas con RLS y sin acceso
para `anon` ni `authenticated`. El código puede publicarse antes o después:

- Hasta que se aplique, el sitio público usa los valores que deriva del perfil, y
  **Apariencia** y la sección de IA de **Configuración** muestran los valores actuales, pero
  avisan de que guardar no está disponible.
- Cada tarea de IA usa el primer proveedor configurado, con Gemini primero, y su modelo
  predeterminado.

### Búsqueda De Empleo

`20261211100000_job_search` es expand-only: crea las tablas del módulo (oportunidades,
fuentes, eventos de postulación, enlaces privados, Gmail, asistente y tokens de acceso),
añade columnas con valores por defecto a `JobApplication` y convierte las solicitudes de
Documentos existentes en postulaciones "Preparando". El código captura la tabla inexistente
y muestra un aviso, así que puede publicarse antes o después de la migración. Todas las
tablas tienen RLS y solo las usa el rol de la aplicación.

Se activa y configura en **Admin → Configuración** (módulos, Resend, Google); en Preview
queda apagado igual que el CMS.

- **Correo de postulaciones:** remitente propio o, si falta, el del formulario de contacto,
  con la clave de Resend. El dominio debe estar verificado en Resend. Las respuestas van al
  correo del perfil.
- **Gmail:** crea un cliente OAuth "Aplicación web" con la URI de redirección
  `<SITE_URL>/api/integrations/google/callback` y guarda su ID y secreto en
  Configuración → Google. Publica la app en "Producción": en "Testing" Google caduca el token
  cada 7 días. Para uso propio no hace falta la verificación de Google; se muestra un aviso
  de app no verificada. El token de actualización se cifra con la clave de integraciones
  (abajo).
- **Asistentes:** `/api/mcp` se activa en Módulos; los tokens se crean y revocan en
  Configuración → Asistentes y se guardan solo como hash.

El cron de Vercel ejecuta `/api/cron/jobs` a las 13:30 UTC: lee las fuentes, puntúa
hasta 20 ofertas nuevas, revisa Gmail y borra los enlaces caducados o revocados hace más de 30 días.
Nunca envía nada: cada envío requiere revisar la vista previa y confirmar en el panel.

Al crear un token, **Configuración → Asistentes** muestra los pasos con tu dirección y
tu token para Claude (conector personalizado en web, escritorio y móvil, con Pro o Max),
Claude Code y Codex (con tu cuenta de ChatGPT); el detalle está en
[job-search.md](job-search.md#asistentes-con-tu-suscripción). Con el repositorio clonado,
las skills de `.claude/skills/` (`buscar-ofertas`, `evaluar-oferta`,
`preparar-postulacion`, `revisar-pipeline`) usan esas herramientas. El servidor no
ofrece herramientas de envío ni de cambio de estado: el asistente propone y el dueño
aplica desde el panel.

`20261213100000_agent_tasks` es expand-only: crea `AgentTask` y `AgentRunner` (RLS, sin
acceso para `anon` ni `authenticated`) para las tareas que el panel encarga al programa de
tareas en la computadora del dueño. Hasta que se aplique, el botón **Enviar a mi asistente**
avisa de que falta la migración y el resto del panel no cambia. El programa no necesita
nada del hosting: usa el mismo endpoint MCP y un token de **Configuración → Asistentes**
([job-search.md](job-search.md#tareas-desde-el-panel)).

### Avisos Por Correo

`20261214100000_email_alerts` es expand-only:
- crea `NotificationSettings` (preferencias del dueño, una sola fila) y `NotificationLog`
  (historial de avisos para no enviar dos veces), ambas con RLS y sin acceso para `anon` ni
  `authenticated`;
- añade el valor `email_delivery` a `JobEventKind`, para el historial de entregas que
  llega por el webhook.

Hasta que se aplique, la tarjeta **Avisos por correo** indica que falta la migración y no se
envía ningún aviso. El formulario de contacto sigue funcionando igual.

- Se activan con el módulo **Avisos por correo**. Necesitan la clave de Resend, el
  remitente de avisos y tu correo. Preview nunca los envía.
- Cada aviso se elige en Configuración: al momento, en el resumen diario o no recibir.
  Al momento solo existen los que ocurren durante una petición: CV abierto, tarea del
  asistente terminada y problema de entrega.
- El cron de Vercel ejecuta `/api/cron/notifications` a las 14:00 UTC (después del de
  empleo): envía el resumen solo si hay algo nuevo y borra el historial de más de 90 días.
- Los correos de Gmail aparecen en el resumen solo con su asunto y el resumen ya guardado;
  nunca con el cuerpo.

### Ajustes Desde El Panel

`20261212100000_platform_settings` es expand-only: crea `PlatformSetting` (RLS, sin acceso
para `anon` ni `authenticated`), donde Configuración guarda los interruptores de módulos y
las claves de servicios (IA, Resend, Turnstile, Google, GitHub y almacenamiento). Hasta que
se aplique, los módulos quedan apagados y el panel avisa de que guardar no está disponible.

- El panel es la única fuente: la aplicación no lee esas claves ni los interruptores desde
  variables de entorno.
- Cada clave se cifra con AES-256-GCM con una clave derivada por HKDF de `AUTH_SECRET`, que
  nunca se guarda en la base.
- **Actualizar un despliegue que aún tenía las claves como variables:** el primer arranque de
  Production (con escrituras habilitadas) copia una sola vez al panel las variables que
  sigan definidas, sin pisar lo ya guardado, y deja la marca `PLATFORM_ENV_IMPORTED`. Comprueba
  en Configuración que todo aparece como configurado y después borra esas variables de Vercel
  (no hace falta volver a desplegar para que el panel siga funcionando).
- Preview ignora la tabla y, al tener otro `AUTH_SECRET`, tampoco podría descifrarla.
- Rotar `AUTH_SECRET` invalida las claves guardadas y el token de Gmail: el panel lo indica y
  basta con volver a escribirlas y reconectar Gmail.

## 4. Flujo De Ramas Y Promoción

- `develop` es la rama de integración y `https://preview.davidaranda.dev` siempre apunta al último Preview de esa rama.
- Las ramas `feature/*` y `fix/*` parten de `develop` y vuelven a ella mediante pull request.
- Los pushes a `feature/*` crean un Preview efímero protegido. GitHub Actions valida los PRs hacia `develop`/`main` y los pushes a esas dos ramas; un push de feature sin PR no dispara ese workflow. `ignoreCommand` continúa evitando deployments de `fix/*` y otros prefijos; `develop` conserva el Preview estable y `main` es el único origen de Production.
- `main` está protegida contra pushes directos y solo recibe promociones revisadas desde `develop`.
- El check `verify` debe aprobar pruebas, lint y build antes de fusionar en `main`. CodeQL también analiza los cambios, pero no bloquea la fusión salvo que lo añadas a los checks requeridos: revisa sus alertas antes de promover.
- Antes de promover, se revisan `/es`, `/en`, `/admin/es`, `/admin/en`, navegación responsive, autenticación y lectura administrativa sin mutaciones, y los endpoints de salud en Preview.
- La promoción de `develop` a `main` requiere aprobación manual explícita después de revisar Preview.
- Los cambios de esquema siguen la estrategia expand-contract y se aplican con el workflow manual antes de publicar código que dependa de ellos.

Flujo habitual:

```bash
git switch develop
git pull --ff-only
git switch -c feature/nombre-breve
# implementar, verificar y abrir PR hacia develop
# cuando develop esté listo, abrir PR de develop hacia main
```

## 5. Calidad E Imagen Docker

El workflow **Quality and Container** ejecuta pruebas, lint y build en pull requests y pushes a `develop` y `main`. Un push verificado a `develop` valida el candidato sin publicar imagen. Únicamente después de un merge verificado en `main` publica:

- `ghcr.io/mazon64/portafolio:latest`
- `ghcr.io/mazon64/portafolio:sha-<commit>`

También se puede ejecutar manualmente para volver a publicar la imagen de un commit. Vercel no consume esta imagen.

Para probar la ruta portable localmente, crea `.env.docker` desde `.env.docker.example` y ejecuta:

```bash
docker compose --env-file .env.docker up --build
```

La imagen standalone conserva `/api/health/live` como health check y recibe `DATABASE_URL` solamente durante su ejecución.

## 6. Dominio Y Cloudflare

La configuración vigente es:

1. `davidaranda.dev` sirve Production desde `main`.
2. `www.davidaranda.dev` redirige al dominio apex.
3. `preview.davidaranda.dev` sirve el entorno Preview de `develop` y está protegido por Vercel Authentication.
4. Cloudflare mantiene los registros de estos hosts en modo **DNS only** para evitar un doble proxy delante del CDN de Vercel.
5. Una regla WAF de Vercel deniega hosts `*.vercel.app`; la operación usa exclusivamente dominios propios.

Cloudflare puede continuar administrando la zona y los demás subdominios. No es necesario cambiar sus nameservers a Vercel.

## 7. Verificación

Comprueba en Preview y después de cada promoción en Production:

- `/es`
- `/en`
- `/es/cv` y `/en/cv`
- `/admin`, que debe redirigir al locale detectado
- `/admin/es` y `/admin/en`, que deben exigir GitHub OAuth
- `/admin/es/documents` y `/admin/en/documents`, que deben ser legibles y rechazar generación en Preview
- `/api/health/live`, que debe devolver `204`
- `/api/health/ready`, que debe devolver `status: ready` y el SHA desplegado
- `/robots.txt` y `/sitemap.xml`, con la dirección pública del sitio
- Canonical, alternates, assets, tema y navegación móvil

En Preview confirma que el acceso y la lectura funcionen, y que una mutación responda como deshabilitada. En Production realiza primero una edición reversible, comprueba los dos idiomas y conserva `DIRECT_URL` únicamente dentro de su environment protegido.

### Incidentes De Safe Browsing

Si Chrome presenta una advertencia roja de sitio engañoso:

1. No continúes a través de la excepción del navegador durante el diagnóstico.
2. Consulta la propiedad de dominio en Google Search Console, sección **Seguridad y acciones manuales > Problemas de seguridad**, y Google Transparency Report.
3. Revisa las URLs de ejemplo si Google las proporciona, los deployments activos, DNS, dependencias, scripts externos y posibles redirecciones antes de asumir que es un falso positivo.
4. Despliega cualquier corrección mediante el flujo normal de Preview y Production. Confirma CSP, anti-framing, `nosniff`, `X-Robots-Tag` en `/api/auth/*` y el origen canónico del inicio de sesión.
5. Solicita una revisión en Search Console explicando que el acceso no recopila contraseñas, delega OAuth en GitHub y que se verificaron código, historial, DNS y deployments.
6. Repite el flujo desde otro navegador o dispositivo y monitoriza Transparency Report hasta que Google retire la clasificación.

Nunca incluyas `code`, `state` ni cookies al documentar un callback OAuth. Los códigos son temporales y de un solo uso, pero deben tratarse como secretos mientras permanecen vigentes.
