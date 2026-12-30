# Búsqueda De Empleo

Módulo privado del panel (`/admin/[lang]/jobs`) para encontrar ofertas, preparar cada
postulación y llevar su seguimiento. El principio rector es que **nada sale sin tu
confirmación**: el sistema automatiza lo repetitivo (leer ofertas, puntuarlas, redactar
borradores, detectar respuestas en el correo) y tú decides a quién se envía qué.

## Recorrido

1. **Búsqueda** — Define qué buscas: puestos, palabras clave, exclusiones, ubicaciones,
   modalidad, seniority, salario mínimo, idioma y días hasta el seguimiento. También qué
   datos compartes por defecto (correo, portafolio, redes) y la caducidad de los enlaces.
   Añade fuentes: tableros de Greenhouse, Lever o Ashby (pega la URL del tablero) o
   cualquier feed RSS, Atom o JSON Feed.
2. **Oportunidades** — Llegan de las fuentes, de las alertas de Gmail, de tu asistente
   conectado por MCP, del asistente del panel o de una URL o texto que importes. Un filtro determinista descarta lo que choca
   con tus exclusiones, modalidad o ubicación; la IA puntúa el resto (0–100) con fortalezas
   y brechas concretas. Guarda, descarta o pulsa **Preparar postulación**.
3. **Postulación** — Reúne la vacante, los documentos y la línea de tiempo:
   - CV ATS y carta adaptados (mismo flujo de revisión que Documentos).
   - Mensajes para LinkedIn, Instagram, WhatsApp o correo, con el límite de caracteres de
     cada canal, y documentos libres: respuestas de filtro, propuesta, carta de motivación,
     one-pager o disponibilidad.
   - Enlaces privados por documento, con caducidad, revocación y visitas únicas.
4. **Enviar o registrar**
   - **Por correo**: ves el correo exacto (destinatario, asunto, cuerpo, enlaces y firma),
     marcas "Revisé el destinatario y el contenido" y se envía con Resend. Las respuestas
     llegan al correo de tu perfil. Repetir el envío no duplica el correo. Si
     Resend no responde, el panel lo avisa: reintentar el mismo contenido en las 24 horas
     siguientes reutiliza los enlaces y tampoco lo duplica.
   - **Portal o mensaje directo**: lista guiada (abrir la oferta, descargar el PDF o crear
     un enlace, copiar el mensaje) y "Registrar como enviada".
   - En ambos casos se guarda una copia de lo que se compartió y se programa el seguimiento.
5. **Seguimiento** — El tablero agrupa por estado (preparando, enviada, en proceso, oferta,
   contratado, descartada, retirada). El inicio del panel avisa de seguimientos vencidos,
   correos por revisar y ofertas nuevas con buena afinidad.

## Ofertas poco convencionales: el asistente

Para una captura de un post, un mensaje directo o una recomendación. Escribe o pega el
texto y adjunta hasta cuatro imágenes (se reducen en el navegador y se normalizan a WebP).
El asistente responde y **propone** tarjetas: una oportunidad (y opcionalmente la
postulación), los requisitos que pide la oferta, borradores de mensajes o documentos y
cambios de estado. Nada se guarda hasta que pulsas el botón de la tarjeta; la acción lee la
propuesta desde la base de datos y la vuelve a validar. El texto y las imágenes de los
anuncios se tratan como datos, nunca como instrucciones.

Desde una postulación (**Pedir ayuda al asistente**) o una oportunidad (**Abrir en el asistente**) se abre la conversación
vinculada a ella.

## LinkedIn, Indeed y Computrabajo

El sistema no recorre esos portales ni automatiza envíos dentro de ellos (lo prohíben sus
condiciones y es frágil). Entran por tres vías legítimas:

- **Alertas por correo**: con Gmail conectado, las alertas de empleo se leen y sus ofertas
  se añaden como oportunidades.
- **URL o texto**: importa el enlace; si la página publica JSON-LD `JobPosting` se usa
  directamente, si no la IA extrae los datos, y si el portal bloquea la descarga se pide
  pegar el texto.
- **Confirmaciones**: los correos "recibimos tu postulación" se asocian a la postulación y
  proponen el estado correspondiente.

## Gmail (solo lectura)

Conecta desde **Novedades**. El permiso es `gmail.readonly` y solo se guardan remitente,
asunto, fecha y el extracto de Gmail, nunca el cuerpo. Se buscan correos de portales y ATS
conocidos, de las empresas y contactos de tus postulaciones activas y con asuntos de
postulación, desde la última sincronización. La IA los clasifica (confirmación, alerta,
reclutador, entrevista, rechazo, oferta u otro) y los asocia a una postulación:

- Los correos asociados siempre aparecen en la línea de tiempo.
- Los cambios de estado esperan tu clic en **Aceptar**, salvo que actives "Aplicar
  automáticamente los cambios de estado detectados en el correo" en Búsqueda.
- **Desconectar** revoca el permiso en Google y borra el token.

El token de actualización se guarda cifrado con AES-256-GCM, con la misma clave que las
credenciales del panel (derivada de `AUTH_SECRET`).

## Asistentes con tu suscripción

Las claves de API se facturan por uso, aparte de los planes de claude.ai y ChatGPT. Para
trabajar con tu suscripción, el panel expone un servidor MCP en `/api/mcp` al que se
conecta tu asistente:

1. Activa **Asistentes con tu suscripción** en **Configuración → Módulos** y crea un token en
   **Configuración → Asistentes**. Se muestra una sola vez, se guarda como hash y puedes
   revocarlo. El panel muestra los pasos ya completados con tu dirección y tu token:
   - **Claude** (web, escritorio y móvil; Pro o Max): Personalizar → Conectores → Añadir
     conector personalizado, con la dirección `https://<tu-dominio>/api/mcp` y el token como
     clave de API (`Authorization: Bearer`).
   - **Claude Code**:

     ```bash
     claude mcp add --transport http portafolio https://<tu-dominio>/api/mcp --header "Authorization: Bearer <token>"
     ```

   - **Codex** (con tu cuenta de ChatGPT), en `~/.codex/config.toml`:

     ```toml
     [mcp_servers.portafolio]
     url = "https://<tu-dominio>/api/mcp"
     http_headers = { "Authorization" = "Bearer <token>" }
     ```

   La app web de ChatGPT exige OAuth para conectores propios, que este servidor todavía no
   ofrece; Codex sí funciona con tu plan de ChatGPT.
2. Con el repositorio clonado, Claude Code también tiene las skills `buscar-ofertas`,
   `evaluar-oferta`, `preparar-postulacion` y `revisar-pipeline` (en `.claude/skills/`).

Herramientas disponibles: leer el perfil y el CV canónico, buscar y leer oportunidades y
postulaciones, crear oportunidades, guardar puntuaciones, preparar postulaciones, guardar
CV ATS y carta, mensajes y documentos libres, y añadir notas con un estado propuesto. **No
hay herramientas para enviar ni para cambiar estados**: un estado propuesto aparece en la
línea de tiempo con un botón **Aplicar**. Una puntuación guardada desde un asistente se
conserva hasta que pidas volver a puntuar.

## Tareas desde el panel

Con **Enviar a mi asistente**, en una oportunidad o en una postulación, el panel le encarga
el trabajo pesado a Claude Code o a Codex en tu computadora, con tu plan de Claude o
ChatGPT:

- **Evaluar a fondo**: investiga la empresa, compara la oferta con tu perfil y guarda la
  puntuación con fortalezas, brechas y una recomendación.
- **Preparar postulación**: investiga la empresa y deja como borradores el CV ATS, la carta
  y, si la oferta lo pide, el mensaje directo y las respuestas.

Cada tarea aparece en **Empleo → Tareas** con su estado (en cola, trabajando, lista para
revisar, no terminó) y los pasos que el agente va reportando. La página se actualiza sola
mientras hay tareas en curso. Puedes añadir indicaciones, cancelar, reintentar o quitar una
tarea. Lo urgente y lo breve (reescribir un párrafo, el chat público) sigue con la API en el
momento.

### El programa de tareas

`scripts/agent-runner.mjs` corre en tu computadora, sin dependencias. Necesita Node.js y
Claude Code o Codex instalados y con tu sesión iniciada:

```bash
npm install -g @anthropic-ai/claude-code   # y luego: claude (inicia sesión)
npm install -g @openai/codex               # y luego: codex login
```

npm 12 no ejecuta los scripts de instalación, y Claude Code queda sin su programa ("native
binary not installed"). Complétalo con `node "$(npm root -g)/@anthropic-ai/claude-code/install.cjs"`.
Al arrancar, el programa de tareas revisa cada motor y dice qué falta (instalarlo,
completarlo o iniciar sesión); solo atiende tareas con los motores listos.

Desde la carpeta del proyecto, guarda la conexión una vez (el panel te da el comando con tu
dirección y tu token al crear un token) y deja el programa abierto:

```bash
node scripts/agent-runner.mjs setup --site https://<tu-dominio> --token <token>
node scripts/agent-runner.mjs
```

- Guarda la conexión en `~/.portafolio-agent.json`. `PORTAFOLIO_SITE` y `PORTAFOLIO_TOKEN`
  la reemplazan; `--engine claude|codex` limita el motor y `--once` atiende una tarea y
  termina.
- Pregunta por tareas cada 20 segundos. La tarjeta **Tu equipo** en Tareas muestra si está
  conectado. Una tarea sin señales durante 20 minutos se marca como interrumpida.
- Las instrucciones de cada tarea las arma el sitio (`src/lib/agents/prompt.ts`), así que
  mejorarlas no requiere actualizar el programa.
- **Claude Code** corre con `claude -p`, solo con las herramientas del portafolio y la
  búsqueda web (`--tools WebSearch,WebFetch`, `--strict-mcp-config`,
  `--permission-mode dontAsk`): sin terminal ni edición de archivos.
- **Codex** corre con `codex exec` en sandbox de solo lectura y el servidor MCP configurado
  por `-c`. Su aprobación automática de herramientas MCP en modo no interactivo todavía es
  inestable según la documentación de OpenAI; si una tarea con Codex falla al llamar a las
  herramientas, usa Claude Code.

Tus credenciales de Claude o ChatGPT nunca salen de tu computadora: el sitio solo recibe los
borradores que el agente guarda por MCP, y como el resto de herramientas MCP, no puede
enviar nada.

## Automatización diaria

`/api/cron/jobs` (13:30 UTC en Vercel, autenticado con `CRON_SECRET`) lee las fuentes,
puntúa hasta 20 ofertas nuevas, sincroniza Gmail y borra enlaces caducados o revocados hace
más de 30 días. Nunca envía nada a terceros. **Buscar ahora** en Oportunidades hace lo mismo
bajo demanda.

Con el módulo **Avisos por correo**, el sitio te escribe solo a ti:
- **Al momento:** cuando abren tu CV, cuando el asistente termina o no termina una tarea y
  cuando el correo de una postulación rebota o se marca como spam.
- **En un resumen diario a las 14:00 UTC:** las ofertas nuevas sobre tu puntuación mínima,
  los seguimientos, el correo importante de Gmail (solo asunto y resumen) y los problemas
  del sistema, como Gmail desconectado o una fuente con error.
Eliges cada uno en **Configuración → Avisos por correo**
([deployment.md](deployment.md#avisos-por-correo)).

## Privacidad Y Seguridad

- Todo el módulo exige la sesión del administrador; las tablas tienen RLS.
- Las descargas de ofertas solo aceptan HTTPS hacia hosts públicos, con un límite de
  redirecciones, tiempo y tamaño (protección SSRF).
- Los enlaces privados muestran un solo documento, llevan `noindex` y `no-referrer`, caducan
  y se pueden revocar. Un documento archivado deja de abrirse y no se puede volver a
  compartir; ocurre al publicar otro CV público o al guardar la privacidad de un proyecto. El token solo existe en la URL; la base guarda su hash. Las visitas
  únicas se cuentan con un hash de token, IP y navegador, sin contar bots, vistas previas de
  enlaces ni al propio administrador.
- Los tokens MCP se guardan como hash y registran su último uso.
- El programa de tareas solo usa las herramientas MCP y la búsqueda web; el texto de las
  ofertas y de las páginas que lee se trata como datos, nunca como instrucciones.

## Activación

Todo se hace en **Configuración**, sin tocar el hosting:

| Dónde | Qué |
| --- | --- |
| **Módulos → Búsqueda de empleo** | Activa el módulo. Sin proveedor de IA se puede registrar e importar JSON-LD, pero no extraer, puntuar ni generar. |
| **Proveedores de IA** | La clave de al menos un proveedor. |
| **Correo** | Clave de Resend y remitente de postulaciones (dominio verificado en Resend). Sin ellos queda el envío por portal. El webhook de Resend, opcional, muestra en cada postulación si el correo se entregó o rebotó. |
| **Google** y **Módulos → Gmail** | Tu cliente OAuth de Google. Cómo crearlo en [deployment.md](deployment.md#búsqueda-de-empleo). |
| **Módulos → Asistentes con tu suscripción** y **Asistentes** | El servidor MCP y sus tokens. |

Cada módulo indica qué le falta y enlaza al campo correspondiente.
