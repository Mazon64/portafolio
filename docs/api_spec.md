# Especificación De APIs
## Proyecto: Portafolio
**Versión:** 1.4.0

---

## 1. Contacto

### 1.1 `GET /api/contact`

Entrega al navegador únicamente la configuración pública necesaria para presentar Turnstile.

```json
{
  "turnstileSiteKey": "site-key-o-null"
}
```

La respuesta usa `Cache-Control: no-store`. Cuando el módulo de contacto está apagado en Configuración o falta cualquier credencial requerida, devuelve `null` y no expone información parcial.

### 1.2 `POST /api/contact`

Recibe un mensaje público, valida origen, tamaño, honeypot, formato, límite básico por IP y Turnstile, y entrega una notificación mediante Resend. No persiste el mensaje en PostgreSQL.

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "message": "Me gustaría conversar sobre un proyecto.",
  "website": "",
  "turnstileToken": "token",
  "locale": "es"
}
```

| Código | Estado | Significado |
| --- | --- | --- |
| `202` | `accepted` | Mensaje aceptado o honeypot descartado silenciosamente. |
| `400` | `invalid` / `verification_failed` | Payload o desafío inválido. |
| `403` | `forbidden` | El origen no coincide. |
| `413` | `invalid` | El cuerpo excede el límite. |
| `429` | `rate_limited` | La IP envió otro mensaje dentro de la ventana básica. |
| `502` | `delivery_failed` | Resend no confirmó la entrega. |
| `503` | `unavailable` | La entrega está deshabilitada o incompleta. |

## 2. Autenticación Administrativa

### 2.1 `/api/auth/[...nextauth]`

NextAuth.js administra los endpoints internos de OAuth, callback, CSRF, sesión y cierre de sesión. El único proveedor permitido es GitHub. No se define un contrato público adicional sobre las respuestas internas de la librería.

La admisión exige que el `profile.id` numérico coincida con `ADMIN_GITHUB_ID`. La sesión JWT conserva ese ID y el DAL vuelve a compararlo con la configuración vigente en cada acceso. El CMS no acepta tokens bearer propios ni autenticación por correo o login de GitHub.

Los callbacks registrados en GitHub son:

```text
http://localhost:3000/api/auth/callback/github
https://preview.davidaranda.dev/api/auth/callback/github
https://davidaranda.dev/api/auth/callback/github
```

Cada origen utiliza una aplicación OAuth independiente.

## 3. Mutaciones Del CMS

Las mutaciones administrativas se implementan como Server Actions y no como una API pública versionada. Deben tratarse como endpoints expuestos: vuelven a autorizar la sesión, verifican que las escrituras estén habilitadas, rechazan siempre `VERCEL_ENV=preview`, validan con Zod y escriben mediante transacciones Prisma.

El CMS ofrece CRUD de perfil, experiencia, educación, categorías de habilidades, habilidades y proyectos. Cada escritura localizable de estas entidades conserva `ES` y `EN` dentro de la misma transacción. Sus formularios envían `updatedAt` como versión optimista y reciben `conflict` si el registro cambió desde su lectura; las categorías también cambian de versión cuando se crea, mueve, edita o elimina una habilidad hija. Las URLs públicas de proyectos solo aceptan los protocolos HTTP y HTTPS.

### 3.1 Documentos Profesionales

Los documentos no ofrecen CRUD de contenido persistido. La generación crea un borrador efímero que el administrador puede editar o descartar antes del guardado explícito. La acción de guardado valida su firma y las fuentes vigentes, conserva el UUID idempotente y persiste un CV público en estado `DRAFT`, o una solicitud con CV ATS y carta privados. No existe una acción para editar el contenido de un artefacto ya guardado; para cambiarlo se prepara y guarda otro borrador. La generación y el guardado de esos borradores requieren además `DOCUMENT_GENERATION_ENABLED`.

El CMS permite consultar, filtrar, imprimir y eliminar los artefactos guardados. Publicar es una acción separada, exclusiva de un CV público en estado `DRAFT`, que archiva el CV publicado anterior del mismo idioma. El borrado exige confirmación y los valores observados `expectedStatus` y `expectedPublishedAt`; los comprueba dentro de una transacción serializable con reintentos acotados y devuelve `conflict` si cambiaron. Al eliminar el último artefacto de una solicitud también elimina la solicitud huérfana. Eliminar un CV publicado activa el fallback canónico del idioma.

El contexto privado se actualiza en su fila actual, sin crear nuevas revisiones, y los artefactos no asignan contadores internos. La migración contract final conserva únicamente el contexto actual, impone una sola fila y elimina la columna de contador. La migración expand precede al cambio de aplicación, y el contract se ejecuta después mediante el workflow protegido; el orden y las garantías de conservación están en [document-schema-transition.md](document-schema-transition.md).

### 3.2 Refresco, Caché Y Errores

El refresco administrativo mediante App Router conserva el estado cliente y consulta de nuevo los datos; `router.refresh()` no invalida por sí mismo la caché pública del servidor. Los alcances son distintos:

| Operación | Refresco administrativo | Etiqueta pública `portfolio` |
| --- | --- | --- |
| Mutación de fuentes públicas del CMS | Conserva la nueva versión optimista del registro. | Se invalida después del commit. |
| Guardado de contexto privado | Revalida ambos workspaces documentales y refresca la vista, incluidos los indicadores de fuentes desactualizadas. | No se invalida; no reemplaza automáticamente el CV publicado. |
| Generación y edición efímera | Actualiza el borrador cliente sin persistirlo. | No se invalida. |
| Guardado de borradores documentales | Vuelve al listado y lo refresca mediante App Router. | No se invalida; el guardado no publica. |
| Publicación de CV | Revalida ambas rutas documentales y sus detalles; refresca la vista actual. | Se invalida después del commit. |
| Borrado de artefacto | Revalida el workspace del idioma de interfaz y refresca la vista. | Solo se invalida si el artefacto eliminado era un CV público `PUBLISHED`. |

Un rechazo por validación, autorización, concurrencia o persistencia no invalida la caché. Si falla la revalidación administrativa o la invalidación pública después del commit, las acciones que las ejecutan devuelven `cache-error`: la escritura ya ocurrió y no debe presentarse como un fallo de persistencia ni repetirse para corregir la caché. Los formularios de fuentes conservan la nueva versión optimista. Contexto y publicación intentan refrescar también ante `cache-error`; el detalle mantiene montado el estado de publicación al pasar a publicado o archivado para conservar el mensaje, sin mostrar un botón de publicación inaplicable. Los borrados devuelven estados explícitos `deleted`, `disabled`, `conflict`, `cache-error` o `error`.

## 4. Integración De Proyectos

### 4.1 `POST /api/webhooks/github`

Recibe `push` de la rama predeterminada, cambios de repositorio, milestones, releases e issues, aunque no tengan milestone, de repositorios públicos vinculados por ID estable. Verifica HMAC sobre el cuerpo original (máximo 1 MB), deduplica y persiste antes de responder. `after()` inicia descubrimiento y publicación automática; el trabajo y su lease permiten recuperación independiente del request.

Headers:

```text
Content-Type: application/json
X-GitHub-Event: push
X-GitHub-Delivery: <uuid>
X-Hub-Signature-256: sha256=<hash_hmac>
```

El payload común usa `repository.id`, `repository.private` y `repository.default_branch`; `push` exige además `ref` y `after` y contempla `deleted`. Los eventos sin commit solicitan sincronizar el HEAD actual. Un `ping` firmado devuelve `200`; un evento aceptado, duplicado o ignorado devuelve `202`. Firma inválida: `403`; payload inválido: `400`; cuerpo excesivo: `413`; integración deshabilitada, cola llena o persistencia no disponible: `503`. No espera a Gemini para responder; el objetivo de recepción es menos de dos segundos, sujeto a la latencia de la base.

### 4.2 `POST /api/webhooks/github-app`

Webhook de la GitHub App, con su propio secreto (`GITHUB_APP_WEBHOOK_SECRET`). Valida la
firma igual que el webhook de repositorio y acepta los mismos eventos (`push`,
`repository`, `milestone`, `issues` y `release`) de los repositorios instalados, también
privados; los pushes se agrupan por commit con los del webhook de repositorio.
`installation` (borrada o suspendida) e `installation_repositories` (repositorios
retirados) desactivan esas fuentes, pasan sus fichas a `INTERNAL`, archivan los
documentos generados y cortan las respuestas del chat pendientes. Respuestas: `ping` →
`200`; aceptado o ignorado → `202`; firma inválida → `403`; cuerpo mayor de 1 MB →
`413`; payload inválido → `400`; sin secreto o con el módulo apagado → `503`.

### 4.3 `GET /api/cron/project-sync`

Exige `Authorization: Bearer <CRON_SECRET>` y escrituras habilitadas. Limpia contadores/trabajos caducados, reconcilia conexiones y procesa hasta tres trabajos elegibles dentro de un presupuesto de 240 s. Responde `401` sin autorización, `503` si está deshabilitado o no disponible, o `200` con `{ status: "processed", processed: <n>, results: [{ status, error? }], private: {…} }` (`disabled` si faltan credenciales de IA). Cada resultado es `succeeded`, `unchanged`, `superseded`, `withdrawn`, `retrying` o `failed`; los dos últimos incluyen el código de fallo (por ejemplo `AI_UNAVAILABLE:GENERATION_DEADLINE`), nunca contenido del repositorio ni del proveedor. El cron diario y el workflow de recuperación de quince minutos usan este endpoint; el CMS conserva controles operativos opcionales.

### 4.4 `POST /api/projects/[slug]/ask`

Retirado. Las consultas pertenecen a la burbuja global y se procesan mediante
`/api/chat/messages`, con continuidad y persistencia de conversaciones.

### 4.5 Acciones Administrativas

`projectIntegrationAction` autoriza y verifica flags para vincular un repositorio (`connect`), guardar conexión/habilitación (`save`), encolar (`sync`), procesar o reintentar. No acepta imágenes, captions, hitos, textos generados ni operaciones manuales `publish`/`discard`. La conexión inicial genera una ficha oculta hasta su primera publicación válida. Guardar usa `updatedAt` observado; cambios concurrentes producen `conflict`.

El worker publica automáticamente nombres ES/EN, narrativa, imágenes analizadas, tecnologías, enlaces, estado, progreso y fuentes en una transacción protegida por lease y timestamps. Un fallo conserva la publicación anterior. Los fallos de encolado/refresco posteriores a un guardado ya confirmado se diferencian con `cache-error`; la reconciliación recupera el trabajo pendiente.

Los hitos generados se guardan en `ProjectKnowledge.narrative.milestones`: ID estable
asignado por el servicio, título ES/EN, peso 1, `completed`, enlace de evidencia y
`assessment` con estado `completed`/`pending`/`unverified`, razón ES/EN y citas
(`path`, `url`, `sourceHash`, `quote`). El modelo elige únicamente IDs de fuentes y
extractos que el servidor valida. Los snapshots legacy sin `assessment` siguen
siendo legibles y se reevalúan automáticamente en la siguiente sincronización.

El contrato operativo, límites, modelo de embeddings y activación del piloto se describen en [project-integration.md](project-integration.md).

### 4.6 `GET /api/project-media/[id]`

Sirve una imagen de proyecto guardada en el bucket privado de Supabase Storage (logos y
capturas subidos desde el CMS). Comprueba en cada petición la política, el proyecto, el
embargo y la autorización del recurso, y repite la revisión después de leer Storage.
Responde WebP con `Cache-Control: private, no-store`, `404` si el recurso no es público y
`503` si Storage no responde. Detalle en
[project-disclosure-rollout.md](project-disclosure-rollout.md#imágenes-y-logos).

## 5. Chat Contextual

### 5.1 `/api/chat/session`

- `GET`: consulta disponibilidad e historial propio mediante la cookie funcional.
  No crea conversación ni cookie. `before=<turn-uuid>` pagina mensajes anteriores
  dentro de la misma conversación; el UUID no concede acceso por sí mismo.
- `POST`: recibe `{ accepted: true, locale: "es", restart?: true }`, exige mismo
  origen y crea/reanuda una conversación. Solo aquí se inicia el identificador,
  con aceptación explícita. Un reinicio retira la asociación anterior sin borrar
  anticipadamente los mensajes que siguen dentro de su retención.
- Respuesta: `{ enabled, conversation, turns, nextCursor }`. No incluye el token
  ni su hash. Cookie host-only/HttpOnly/Secure/SameSite=Lax en Production.

### 5.2 `POST /api/chat/messages`

Recibe `{ conversationId, requestId, message, locale, context: { path, section, projectSlug } }`.
La conversación siempre se obtiene de la cookie; el ID del cuerpo solo detecta una
pestaña obsoleta y nunca autoriza acceso. El mensaje
admite 1–1200 caracteres y el cuerpo hasta 8 KB. Contexto: rutas públicas localizadas,
secciones conocidas y slug validado contra proyectos visibles al resolver intención.

Guarda la pregunta antes de generar, utiliza historial propio acotado y un lease
para respuestas concurrentes. Repetir `requestId` devuelve el resultado existente
o `pending`; usarlo con otro contenido devuelve conflicto. La respuesta actualiza
el historial y la cookie de continuidad, sin exponer errores internos ni secretos.

Estados: `200` completado; `202` pendiente; `400` inválido; `401` conversación
ausente/caducada; `403` origen inválido; `409` ocupada/conflicto; `429` cuota;
`503` no disponible. `saved` distingue errores posteriores al guardado de la
pregunta. Todas las respuestas del chat usan `Cache-Control: private, no-store`.

### 5.3 `GET /api/cron/chat-cleanup`

Requiere Bearer `CRON_SECRET` y escrituras habilitadas en Production/local autorizado.
No depende del flag de chat ni de Gemini. Elimina mensajes sin fijar de 72 horas
o más, turnos vacíos y conversaciones vacías vencidas. Conserva mensajes fijados y
conversaciones fijadas. Usa locks compatibles con el fijado administrativo.

### 5.4 Administración

Las páginas `/admin/[lang]/conversations` y `/admin/[lang]/conversations/[id]`
permiten búsqueda, paginación, lectura de contexto/tema/fuentes, fijado por mensaje
o conversación y borrado. Cada mutación reautoriza y verifica timestamps. Los
roles públicos de Supabase no pueden leer directamente las tablas del chat.
El contrato completo de consentimiento, retención y aislamiento está en [chat.md](chat.md).

## 6. Búsqueda De Empleo

Las páginas y Server Actions de `/admin/[lang]/jobs` siguen las reglas de la sección 3.
La guía de uso está en [job-search.md](job-search.md).

### 6.1 `GET /api/cron/jobs`

Requiere el módulo **Búsqueda de empleo** activo (si no, `503` con `status: disabled`) y
`Authorization: Bearer <CRON_SECRET>` (si no, `401`). Lee las fuentes, puntúa hasta 20
ofertas nuevas, sincroniza Gmail si su módulo está activo y borra los enlaces privados
caducados o revocados hace más de 30 días. Devuelve
`{ sources: [{ label, inserted, failed }], scored, mail, prunedLinks }` con
`Cache-Control: no-store`, o `503` con `status: unavailable` si falla. Nunca envía nada.

### 6.2 `POST /api/mcp`

Servidor MCP JSON-RPC 2.0 sin estado para Claude, Claude Code y Codex. Requiere el módulo
**Asistentes con tu suscripción** (si no, `404`) y `Authorization: Bearer <token>` con un
token de Configuración → Asistentes vigente y sin revocar (si no, `401` con
`WWW-Authenticate`). Rechaza un `Origin` distinto del sitio con `403`. Métodos:
`initialize`, `ping`, `tools/list` y `tools/call`; las notificaciones sin `id` reciben
`202`. JSON inválido: `400` (`-32700`); petición inválida: `400` (`-32600`); método
desconocido: `-32601`. `GET` y `DELETE` responden `405`.

Herramientas: `get_candidate_profile`, `search_opportunities`, `get_opportunity`,
`create_opportunity`, `save_opportunity_score`, `list_applications`, `get_application`,
`prepare_application`, `save_application_documents`, `save_document_draft`,
`add_application_note`, `report_task_progress`, `complete_agent_task` y
`fail_agent_task`. `next_agent_task` no aparece en la lista: la usa el programa de tareas
para reclamar trabajo. Ninguna envía correo ni cambia el estado de una postulación.

### 6.3 `GET /api/integrations/google/start` y `GET /api/integrations/google/callback`

Conexión de Gmail con permiso `gmail.readonly`. Ambas exigen la sesión del administrador
(`401`) y el módulo **Gmail (solo lectura)** (`404`). `start` redirige a Google con un
`state` aleatorio que también guarda en una cookie HttpOnly de diez minutos; `callback`
lo compara, guarda el token de actualización cifrado y vuelve a
`/admin/[lang]/jobs/inbox` con el resultado en `?gmail=`.

### 6.4 `GET /api/admin/jobs/attachments/[id]`

Devuelve una imagen adjunta en el asistente de empleo. Exige la sesión del administrador
(`401`); un ID inválido o inexistente responde `404`.

### 6.5 Enlaces Privados

`/[lang]/cv/s/[token]` es una página, no una API: muestra un solo documento, caduca, puede
revocarse, declara `noindex` y `no-referrer` y cuenta visitas únicas sin bots ni al
administrador. La primera visita de cada visitante puede generar el aviso «Abrieron tu CV».

## 7. Avisos Por Correo

### 7.1 `GET /api/cron/notifications`

Requiere `Authorization: Bearer <CRON_SECRET>` (si no, `401`). Envía el resumen diario
solo si hay algo nuevo y borra el historial de avisos de más de 90 días. Devuelve
`{ digest: { status, items }, pruned }` con `Cache-Control: no-store`; `status` es
`disabled` (módulo apagado o configuración incompleta), `unavailable` (falta la
migración), `empty` (nada nuevo) o el resultado del envío. Un fallo responde `503`.

### 7.2 `POST /api/webhooks/resend`

Recibe los eventos de entrega de Resend. Sin secreto configurado (o en Preview) responde
`503` sin procesar nada. Verifica la firma Standard Webhooks (cabeceras `svix-*` o
`webhook-*`) sobre el cuerpo sin modificar, de hasta 128 KB: firma ausente o inválida →
`401`; cuerpo mayor → `413`. Un evento de una postulación añade `EMAIL_DELIVERY` a su línea
de tiempo, sin duplicar entregas reintentadas, y un rebote, queja, fallo o supresión genera
un aviso; si el correo era un aviso o del formulario, marca su registro como rebotado.
Responde `200` con `status: recorded` o `ignored`.

## 8. Medios Del Sitio

### 8.1 `GET /api/site-media/[id]`

Sirve el logo, la foto o la portada de **Apariencia** desde PostgreSQL con
`Cache-Control: public, max-age=31536000, immutable`, porque cada subida crea un ID nuevo.
`?format=png` entrega una versión PNG para los correos, que no muestran SVG ni WebP de
forma fiable. Un ID inexistente o un formato distinto responde `404`; sin base, `503`.

## 9. Salud

- `GET /api/health/live`: `204` sin consultar dependencias. Es el health check de la
  imagen Docker.
- `GET /api/health/ready`: comprueba PostgreSQL, el perfil y sus traducciones públicas.
  Devuelve `{ status: "ready", version }` con el SHA desplegado, o `503`. Ambas usan
  `Cache-Control: no-store`.
