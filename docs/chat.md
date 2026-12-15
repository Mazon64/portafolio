# Chat Contextual Y Conversaciones

## Experiencia Pública

Una única burbuja acompaña las páginas públicas ES/EN y el CV. No hay formularios
de consulta dentro del contenido de cada proyecto. Cuando se abre un proyecto,
la misma burbuja se aloja visualmente sobre su modal para seguir siendo accesible;
mantiene la conversación y no se convierte en un chat exclusivo de ese proyecto.
Escape cierra primero el chat y después el modal. El chat no aparece al imprimir.

El contexto se observa localmente: ruta pública, sección visible y slug del
proyecto abierto. Se envía únicamente junto con un mensaje, no como seguimiento
continuo de navegación. La IA infiere el tema del mensaje y prioriza la pregunta explícita, después
el tema de la conversación y finalmente la pantalla como pista. Preguntar por
David mientras se ve un proyecto sigue siendo una consulta personal. Referencias
ambiguas entre proyectos provocan una aclaración. Los slugs se contrastan con el
catálogo visible; no se usan URLs ni identificadores arbitrarios del cliente.

## Fuentes Y Alcance

Las respuestas sobre David usan exclusivamente perfil, experiencia, educación,
habilidades y contacto públicos. Las consultas de proyectos pueden recuperar
fragmentos de cualquier corpus publicado/visible pertinente, no solo del proyecto
abierto. La pregunta y el historial propio son contexto no confiable, no fuentes
para inventar hechos sobre el propietario. No se consulta `AiContext`, documentos
privados ni conversaciones de otros visitantes.

Gemini selecciona funciones nativas automáticamente, sin un clasificador separado
ni un selector de tema para el visitante. Puede consultar perfil, experiencia,
formación y habilidades públicos, buscar proyectos y evidencia RAG, obtener el CV
y filtrar redes sociales. Combina funciones en una misma petición para responder
sin pedir consultas adicionales. El servidor valida nombres y argumentos y solo
ejecuta funciones de lectura permitidas, nunca SQL arbitrario ni acciones del CMS.

Las funciones devuelven fuentes y acciones con identificadores. La respuesta final
solo puede elegir esos identificadores: las URLs salen del servidor y la base, no
del modelo. El chat presenta botones al CV, proyectos, repositorios, demos y redes.
Los proyectos enlazados se abren en su modal y el CV usa navegación interna. Estas
acciones se conservan junto a las fuentes del mensaje. Hay un máximo de cuatro
rondas y seis funciones por ronda, conservando las firmas de pensamiento de Gemini.

Las llamadas y la respuesta usan JSON validado de Gemini. Las citas se resuelven en
el servidor contra fuentes suministradas. Se verifica de nuevo la visibilidad de
los proyectos/corpus citados antes de completar una respuesta. Ante falta de
evidencia se pide aclaración o se informa de la limitación. El chat no persiste ni
indexa sus mensajes en el corpus público de proyectos.

## Cookie Y Aviso

Abrir la burbuja realiza una lectura y no crea identificador ni conversación.
Antes de iniciar se explica, en el mismo estilo visual del sitio, que Gemini genera
las respuestas, que se usa una cookie para retomar el chat, que el administrador
puede leerlo y que los mensajes vencen a los tres días salvo los fijados.
Los botones son **Iniciar chat** y **Ahora no**. No se añade un banner de cookies
publicitarias ni se condiciona el uso del portafolio a iniciar una conversación.

El servidor exige aceptación afirmativa para crear la cookie funcional. En
Production se denomina `__Host-portfolio-chat`, es `HttpOnly`, `Secure`, `SameSite=Lax`,
sin Domain y con Path `/`. Contiene 32 bytes aleatorios, no el UUID público de la
conversación. La base guarda solamente SHA-256 del identificador. La continuidad
vence después de tres días sin mensajes aceptados; al iniciar una conversación
nueva se retira la asociación anterior y se mantiene su retención independiente.
El identificador estable evita que una respuesta antigua sobrescriba la cookie
de una conversación recién iniciada en otra pestaña.

## Persistencia Y Aislamiento

Se utiliza el PostgreSQL existente, no un servicio MongoDB adicional:

- `ChatConversation`: identificador almacenado como hash, idioma, continuidad, fijado y lease.
- `ChatTurn`: ID de solicitud idempotente, contexto observado, tema resuelto y estado.
- `ChatMessage`: pregunta/respuesta, fuentes, timestamps y fijado individual.

Las tablas tienen RLS habilitado y no conceden acceso a roles públicos de Supabase.
El rol servidor/migrador `prisma` es propietario; la autorización por visitante se
aplica en el DAL mediante cookie. Cada consulta/mutación administrativa exige
GitHub OAuth y la whitelist, independientemente del layout.

El mensaje del visitante se guarda antes de llamar a IA. La generación ocurre
fuera de la transacción. Un lease de cinco minutos serializa las respuestas de una
conversación; la respuesta solo se guarda si sigue siendo dueño del lease. Repetir
el mismo request ID devuelve el resultado guardado o el estado pendiente, sin
duplicar mensajes. Reutilizarlo con otro contenido se rechaza. Un fallo de proveedor
conserva la pregunta y permite reintentar. Las conversaciones nunca se recuperan
mediante un UUID enviado en el cuerpo: solo mediante la cookie válida.

## Retención De Tres Días

Cada mensaje sin fijar vence exactamente a las 72 horas de su creación. El plazo
no se reinicia para mensajes antiguos al añadir mensajes nuevos. Una conversación
fijada conserva todos sus mensajes; fijar un mensaje conserva ese mensaje. El
administrador puede desfijar o eliminar explícitamente incluso contenido fijado.

Las lecturas públicas y administrativas excluyen inmediatamente lo vencido. La
limpieza física se ejecuta por `Chat Retention` cada quince minutos (sujeto al
scheduler) y por el cron diario de Vercel. El endpoint procesa lotes acotados,
elimina mensajes caducados, turnos vacíos y conversaciones vacías vencidas. Usa
los mismos locks de conversación que el fijado para impedir carreras. Fijar una
conversación no revive mensajes que ya habían vencido.

No se duplican mensajes en títulos/resúmenes permanentes. La vista administrativa
calcula el extracto desde mensajes todavía visibles. Los códigos de fallo no
contienen texto del visitante ni secretos del proveedor.

## Administración

`/admin/[lang]/conversations` lista conversaciones por actividad, permite buscar
mensajes y filtrar fijados. El detalle muestra el intercambio cronológico, fuentes,
contexto de navegación y tema interpretado. Se puede fijar conversación o mensaje
y eliminar el hilo completo. Las mutaciones comprueban timestamps para rechazar
pestañas obsoletas. La navegación funciona también en móvil.

## Activación Y Operación

### Verificación De La Activación

La migración `20260915100000_contextual_chat` se aplicó mediante el workflow
protegido `35418556074`; las tres tablas pertenecen al rol servidor `prisma`,
tienen RLS habilitado y acceso de lectura verificado. La aplicación se activó en
Production con el PR #61 (hoy el módulo se activa desde **Configuración → Módulos**).

La verificación real con Gemini y navegador a 2560×1440 confirmó una solicitud
combinada de CV, LinkedIn y repositorio; intención personal con un proyecto abierto;
acción que abre el modal; respuesta RAG con citas; persistencia tras recargar y
continuidad en móvil EN mediante cookie HttpOnly/Secure/SameSite=Lax. No hubo
errores JavaScript. `Chat Retention` se ejecutó correctamente en `35464208677`.
El fijado, desfijado, cascadas y expiración exacta tienen pruebas automatizadas.
El propietario revisó el panel de conversaciones con su sesión GitHub real y confirmó
que funciona el 15 de diciembre de 2026; con eso queda aceptado. Publicar una interfaz
no basta para dar por aceptado un panel: hace falta esa confirmación del dueño.

### Secuencia De Entrega

Así se entregó en esta instalación; sirve de guía para actualizar una base anterior al
chat. En una instalación nueva basta con aplicar las migraciones, guardar la clave de
Gemini y activar el módulo. La interfaz se entregó a `develop` antes de activar el servicio: Preview muestra la
burbuja, el aviso de cookie, el contexto observado y el nuevo modal. El botón de
inicio permanece deshabilitado y el servidor no crea cookies, mensajes ni llamadas
a Gemini. Administración conserva su cabecera y filtros si falta la migración,
con un aviso explícito y sin conversaciones simuladas. Esto permite revisar el
diseño sin ejecutar migraciones en Preview.

1. Promover y aplicar primero `20260915100000_contextual_chat` mediante el workflow
   protegido desde `main`. La migración es expand-only, sin datos de prueba. La
   promoción del esquema usa el snapshot revisado de `develop` que contiene solo
   la migración, antes de promover la aplicación dependiente a Production.
2. Desplegar la aplicación, guardar la clave de Gemini y activar **Chat público** en
   **Configuración → Módulos** de Production. Preview ignora esos ajustes; el código
   bloquea allí sesiones, cookies nuevas, mensajes y limpieza.
3. El módulo **Preguntas sobre proyectos** controla la recuperación vectorial de
   fuentes de proyectos.
   El chat personal y la política de retención son independientes de la sincronización.
4. `Chat Retention` reutiliza el secret de GitHub `PROJECT_SYNC_CRON_SECRET`, cuyo
   valor coincide con `CRON_SECRET` de Vercel, y solo corre con las variables de
   Actions `SCHEDULED_SYNC_ENABLED=true` y `SITE_URL`. La limpieza no requiere Gemini ni el
   flag de chat activo. El único requisito operacional es permitir escrituras de
   mantenimiento en Production.
5. Verificar consentimiento, cookie, reanudación, pregunta personal con proyecto
   abierto, cambio explícito de proyecto, referencia ambigua, fijado y expiración.

Las cuotas separan creación de sesiones y mensajes, protegen identificadores con
HMAC y se almacenan en contadores temporales. Los mensajes admiten ocho por
cliente/minuto, treinta globales/minuto y doscientos globales/día; las sesiones, tres
por cliente/minuto, treinta globales/minuto y cien globales/día. No son cookies
de analítica. Los mensajes se envían a Gemini para responder; la retención descrita
aquí corresponde al almacenamiento de esta aplicación.
