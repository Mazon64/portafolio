# Especificación de Requisitos de Software (SRS)
## Proyecto: Portafolio
**Versión:** 1.4.0
**Fecha:** 15 de diciembre de 2026

---

## 1. Introducción

### 1.1 Propósito
Este documento define las especificaciones y requisitos de mi portafolio, núcleo de mi ecosistema de software profesional.

### 1.2 Alcance del Sistema
Mi portafolio es una aplicación fullstack desarrollada en Next.js. Su alcance abarca:

1. **Identidad Profesional:** CV web interactivo e imprimible.
2. **Proyectos Desde GitHub:** Fichas, hitos y corpus RAG generados por IA a partir de los repositorios vinculados y actualizados por webhooks y sincronización periódica.
3. **Auditoría y Gestión:** Panel privado para administrar contenido y auditar conversaciones del chatbot.
4. **Continuidad de Experiencia:** Rastreo de sesiones para retomar conversaciones previas.
5. **Experiencia Bilingüe:** Contenido e interfaz disponibles en español e inglés mediante rutas localizadas.
6. **Plataforma Personalizable:** Marca, imágenes, textos públicos y motor de IA configurables desde el panel, de modo que cualquier persona pueda desplegar un fork con sus propias cuentas.
7. **Búsqueda De Empleo:** Descubrimiento y evaluación de ofertas, preparación y envío aprobado de postulaciones, y seguimiento con correo y con el asistente que el dueño conecte (Claude, Claude Code o Codex).
8. **Avisos Al Propietario:** Correos al dueño sobre lo que ocurre en el sitio, al momento o en un resumen diario, según sus preferencias.

---

## 2. Requisitos Funcionales (RF)

### 2.1 Módulo de Identidad y CV Imprimible
* **RF-01: Renderizado de CV Optimizado.** El sistema debe proveer una vista dedicada del CV utilizando componentes de `shadcn/ui`.
* **RF-02: Exportación e Impresión.** El sistema debe permitir la impresión directa del CV, ocultar los elementos interactivos y adaptar el layout a dimensiones A4/Carta mediante `@media print`.
* **RF-03: Única Fuente de Verdad.** La información de perfil, experiencia, educación, habilidades, proyectos y el mensaje de contacto debe consumirse desde PostgreSQL. Solo la identidad estable del shell puede permanecer en código.
* **RF-04: Visibilidad CV vs Portafolio.** El sistema debe permitir definir qué registros se muestran en el portafolio web y cuáles se incluyen en el CV imprimible.
* **RF-04.1: CV Público Generado.** El CMS debe generar manualmente borradores independientes ES/EN del CV público mediante IA, redactarlos en primera persona, permitir editar su contenido narrativo antes de guardarlo y exigir publicación explícita. Un cambio posterior en las fuentes debe marcar el artefacto como desactualizado sin regenerarlo ni reemplazarlo automáticamente.
* **RF-04.2: Fundamentación.** La generación debe usar únicamente contenido profesional seleccionado y contexto privado; la respuesta de IA debe validarse como datos estructurados y conservar fechas, URLs, empresas y slugs desde las fuentes canónicas.
* **RF-04.3: CV ATS.** Cada solicitud debe poder generar, revisar y editar antes del guardado un CV ATS de una columna adaptado a una vacante. La vista y el documento impreso deben compartir la misma composición y permitir guardarlo como PDF desde el navegador.
* **RF-04.4: Carta Por Vacante.** La carta de presentación solo debe generarse dentro de una solicitud concreta, permitir edición previa al guardado y permanecer privada.
* **RF-04.5: Gestión De Documentos.** Los documentos generados deben poder filtrarse por texto, tipo, idioma y estado, presentarse paginados y eliminarse desde el CMS con confirmación explícita. La interfaz debe actualizarse después de cada mutación sin una recarga manual.
* **RF-04.6: Privacidad.** El contexto, las vacantes, los CV ATS y las cartas deben requerir autorización administrativa para lectura o descarga y nunca formar parte del DTO público.
* **RF-04.7: Contexto Actual Y Sin Contadores.** Los guardados de contexto deben actualizar el contenido actual sin crear revisiones; los artefactos no deben asignar contadores internos. La retirada física de los datos legacy debe seguir expand-contract sin perder el contexto actual ni los documentos.
* **RF-04.8: Continuidad Y Borrado Seguro.** Aplicar o limpiar filtros debe conservar borradores sin guardar. El borrado debe comprobar el estado y timestamp de publicación observados por el usuario dentro de la transacción, rechazando una pestaña obsoleta.
* **RF-05: Proyectos Expandibles.** Cada proyecto debe mostrar un resumen y permitir consultar información detallada combinada con el estado generado por telemetría.
* **RF-05.1: Repositorios Opcionales.** Un proyecto debe poder publicarse sin URL ni identificador de repositorio; la vinculación con GitHub solo aplica cuando exista un repositorio visible o autorizado para telemetría.
* **RF-05.2: Presentación de Habilidades.** Las habilidades deben organizarse en categorías ordenadas que se presenten como cuadrículas de iconos o colecciones de badges.
* **RF-05.3: Resumen Visual de Proyecto.** Cada card debe mostrar una portada tipográfica con nombre, resumen, tecnologías y áreas documentadas del sistema. Solo mostrará porcentaje cuando existan hitos medibles.
* **RF-05.4: Modal De Proyecto.** Al activar la card se abrirá un atlas con tecnologías y enlaces al inicio, experiencia pública, administración de datos y operación cuando existan fuentes autorizadas, arquitectura, hitos a todo el ancho, decisiones/resultados y galería secundaria de evidencias ampliables sin recorte. Los snapshots anteriores mantienen su relato sin inventar áreas ausentes. Las consultas pertenecen a la burbuja global, que conserva posición y tamaño respecto al viewport sobre la ficha. Debe controlar el foco, cerrar con Escape/botón y adaptarse a móvil y movimiento reducido.
* **RF-05.5: Publicación Automática.** Vincular un repositorio debe iniciar descubrimiento y generación de nombres y contenido ES/EN. Las actualizaciones válidas deben publicarse junto con sus fuentes e imágenes sin aprobación manual; ante fallos se conservará la publicación anterior. No se publicará HTML generado arbitrario.
* **RF-05.6: Imágenes E Hitos Automáticos.** Las imágenes se descubrirán mediante enlaces locales Markdown, carpetas habituales de capturas o carpetas por propósito opcionales, con captions ES/EN derivados de análisis visual directo; los binarios permanecen en GitHub. La IA generará y reevaluará hitos a partir de documentación, una muestra acotada de código/pruebas y actividad de GitHub. Los hitos serán entre cuatro y diez capacidades o etapas del producto observables, no detalles de implementación como pruebas, scripts o archivos de despliegue. El servicio guardará IDs estables, estado, justificación y citas validadas en PostgreSQL. No se exigirá un archivo de hitos ni edición manual. La falta de evidencia se distinguirá como no verificado; el porcentaje contará objetivos completados con pesos iguales y no certificará la terminación global del proyecto.
* **RF-05.7: Sincronización Recuperable.** La recepción debe persistir y deduplicar entregas antes de responder. El procesamiento debe usar leases, reintentos limitados, rechazo de fuentes/configuraciones obsoletas y controles administrativos de estado y recuperación.
* **RF-05.8: Fuentes De Proyectos En El Chat.** La burbuja global puede consultar los corpus publicados de proyectos visibles y habilitados, citar fuentes fijadas al commit y abstenerse cuando no hay evidencia. El historial se persiste aparte del corpus público, con límites de consumo y retención definidos en RF-20.

### 2.2 Módulo de Internacionalización
* **RF-06: Idiomas Soportados.** Las rutas públicas deben ofrecer versiones en español (`/es`) e inglés (`/en`).
* **RF-07: Detección Automática.** La ruta `/` debe usar español cuando sea el idioma principal aceptado por el navegador e inglés para cualquier otro idioma o cuando la preferencia no esté disponible.
* **RF-08: Rutas Localizadas.** Toda ruta pública distinta de `/` debe incluir `/es` o `/en`. Las rutas sin prefijo y los idiomas no soportados deben devolver 404.
* **RF-09: Traducciones de Interfaz.** Los textos estáticos no administrables deben residir en diccionarios versionados fuera de la base de datos.
* **RF-10: Contenido Bilingüe.** Los campos administrables localizables deben tener traducciones completas en español e inglés, sin duplicar fechas, URLs, visibilidad ni telemetría.

### 2.3 Módulo de Telemetría por Webhooks
* **RF-11: Recepción de Eventos.** Debe existir un endpoint `/api/webhooks/github` para recibir eventos de GitHub.
* **RF-12: Procesamiento Semántico.** El sistema debe generar resúmenes con el proveedor de IA configurado para proyectos y embeddings con Google Gemini.
* **RF-13: Persistencia Vectorial.** El sistema debe persistir embeddings de fuentes públicas y observaciones visuales en Supabase con pgvector. Estado y progreso se derivan de metadatos e hitos documentados, no de cantidad de commits. El corpus usa `gemini-embedding-001` a 768 dimensiones; cambios de modelo/dimensión requieren reindexación.

### 2.4 Módulo de Autenticación y Panel de Administración
* **RF-14: Autenticación OAuth.** El sistema debe integrar el inicio de sesión exclusivamente mediante GitHub y usar sesiones JWT cifradas sin almacenar contraseñas.
* **RF-15: Autorización Estricta.** El acceso a `/admin` debe restringirse a mi cuenta mediante el ID numérico estable de GitHub. La autorización debe repetirse en el DAL y en cada mutación, sin depender únicamente de layouts o controles de cliente.
* **RF-16: Gestión de Contenido.** El CMS debe permitir crear, consultar, actualizar y eliminar perfil, experiencias, educación, categorías de habilidades, habilidades, proyectos y sus traducciones. Las mutaciones deben conservar completas las versiones en español e inglés.
* **RF-16.1: Interfaz Administrativa Bilingüe.** El CMS debe ofrecer interfaz en español e inglés mediante `/admin/es` y `/admin/en`, sin duplicar los datos editables.
* **RF-16.2: Aislamiento De Escrituras.** Las mutaciones deben requerir una habilitación explícita del servidor. Preview puede compartir la base de Production únicamente con escrituras, migraciones y seeds deshabilitados; `VERCEL_ENV=preview` debe bloquear escrituras incluso si el flag se configura erróneamente.
* **RF-16.3: Consistencia De Edición.** El CMS debe rechazar formularios basados en una versión obsoleta, invalidar la caché pública solo después del commit y distinguir un fallo de invalidación de un fallo de persistencia.
* **RF-16.4: Periodos Por Mes.** Experiencia y educación deben capturar y mostrar periodos por mes y año. Cada registro debe declarar explícitamente si continúa vigente; si no está vigente, debe incluir un mes final, sin presuponer que exista empleo o formación actual.
* **RF-16.5: Ayuda Contextual Y Errores Accionables.** Cada sección del CMS debe describirse en una línea y ofrecer, bajo demanda, su explicación o los pasos de configuración de su servicio. Un error con causa conocida debe nombrarla y, cuando exista, ofrecer la acción que lo resuelve (por ejemplo, instalar la GitHub App para un repositorio privado).
* **RF-17: Gestión de Chats.** El CMS debe permitir buscar y visualizar conversaciones con sus mensajes, fuentes y contexto; eliminarlas y fijar conversaciones completas o mensajes individuales.
* **RF-17.1: Chat Global Contextual.** Una burbuja independiente de los proyectos debe responder sobre el perfil público y los proyectos visibles. La sección/proyecto observado es solo una pista: la pregunta explícita y el historial prevalecen; ante ambigüedad se pide aclaración.
* **RF-17.2: Funciones Automáticas.** La IA debe inferir el tema del mensaje y ejecutar funciones públicas permitidas para consultar información específica, buscar proyectos y devolver acciones al CV, repositorios, demos y redes sociales. Las peticiones combinadas se resuelven sin un selector de tema ni preguntas adicionales cuando la intención es clara. Los enlaces se validan y resuelven en el servidor.

### 2.5 Módulo de Retención y Continuidad de Sesión
* **RF-18: Identificación de Invitados.** Al iniciar expresamente el chat, tras un aviso comprensible, el sistema debe asignar un identificador opaco impredecible en una cookie funcional HttpOnly/Secure. Solo su hash se guarda en la base; abrir la burbuja no crea cookies ni conversaciones.
* **RF-19: Recuperación de Contexto.** Una cookie válida debe permitir recuperar el historial previo del visitante.
* **RF-20: Política de Retención.** Los mensajes sin fijar vencen a las 72 horas desde su creación y se eliminan por mantenimiento periódico. Los fijados o pertenecientes a una conversación fijada se conservan. No se reviven mensajes vencidos al fijar después su conversación.
* **RF-20.1: Continuidad Y Fallos.** Una cookie válida permite retomar el historial propio. El guardado precede a la generación de IA, las peticiones son idempotentes y una respuesta fallida puede reintentarse sin duplicar mensajes.

### 2.6 Módulo de Personalización y Plataforma
* **RF-21: Apariencia Sin Código.** El panel debe permitir configurar nombre de marca, iniciales, logo (con opción de invertirlo en tema oscuro), foto de perfil, imagen de portada, textos de la portada, metadatos públicos e idiomas del CV en ambos idiomas, con versión optimista como el resto del CMS.
* **RF-21.1: Imágenes Propias.** Las imágenes se normalizan en el servidor (WebP; SVG saneado para el logo), se guardan en PostgreSQL y se sirven con un identificador nuevo por subida y caché inmutable, sin requerir almacenamiento externo.
* **RF-21.2: Redes Administrables.** El perfil debe permitir crear, ordenar, ocultar y eliminar redes y enlaces.
* **RF-21.3: Valores Neutros.** Sin base de datos disponible, el sitio debe usar valores neutros de los diccionarios y `SITE_URL`; el código no debe contener datos personales del propietario.
* **RF-21.4: Presencia al Compartir y en Buscadores.** El inicio y el CV deben ofrecer título, descripción e imagen propios al compartirse, y el inicio debe describir a su propietario con datos estructurados basados únicamente en contenido público.
* **RF-22: Estado Del Sistema.** Configuración debe mostrar el estado de cada función y lo que le falta (un ajuste del panel, enlazado a su campo), nunca sus valores.
* **RF-22.1: Módulos Y Credenciales Desde El Panel.** Configuración debe permitir activar cada módulo y guardar las credenciales de los servicios (proveedores de IA, Resend, Turnstile, Google, GitHub y almacenamiento) sin volver a desplegar. Las credenciales se cifran en reposo, nunca vuelven al navegador y se pueden reemplazar o quitar. El panel es la única fuente de esos ajustes: en el hosting solo quedan las variables necesarias para arrancar y entrar al panel. Un despliegue que aún tenga esas claves como variables las copia una sola vez al panel.
* **RF-23: Proveedor De IA Por Tarea.** Documentos, fichas de proyectos, análisis de ofertas y asistente de empleo deben poder usar Gemini, Claude, OpenAI o un endpoint compatible con OpenAI. Solo se ofrecen proveedores con credenciales; si una desaparece, la tarea vuelve al primer proveedor disponible. Todas las salidas estructuradas se validan con el mismo esquema sin importar el proveedor.
* **RF-24: Inicio Orientado A Tareas.** El inicio del panel debe mostrar la configuración pendiente, los avisos que requieren atención y el embudo de postulaciones.

### 2.7 Módulo de Búsqueda de Empleo
* **RF-25: Perfil De Búsqueda.** El propietario define puestos, palabras clave, exclusiones, ubicaciones, modalidad, seniority, salario, idioma, días de seguimiento y datos compartidos por defecto.
* **RF-26: Descubrimiento.** El sistema debe leer tableros públicos de Greenhouse, Lever y Ashby y feeds RSS, Atom o JSON Feed, e importar ofertas por URL (JSON-LD `JobPosting` primero, extracción con IA después) o texto pegado. No debe recorrer ni automatizar portales que lo prohíban; LinkedIn, Indeed y Computrabajo entran por URL, texto o correo.
* **RF-26.1: Deduplicación.** Una oferta se identifica por su URL normalizada (sin parámetros de seguimiento) o, sin URL, por empresa, puesto y ubicación.
* **RF-27: Puntuación.** Un filtro determinista descarta ofertas incompatibles antes de cualquier llamada de IA; la IA puntúa el resto contra el CV canónico con fortalezas y brechas, en caché por hash de oferta, perfil y modelo, con un tope por ejecución.
* **RF-28: Postulaciones.** Cada postulación reúne vacante, estado, canal, contacto, documentos, enlaces privados, copia de lo enviado y línea de tiempo. Las solicitudes previas de Documentos se conservan como postulaciones.
* **RF-28.1: Documentos Nuevos.** Además del CV ATS y la carta, el sistema debe generar y editar mensajes por canal (con límite de caracteres) y documentos libres por propósito, con las mismas garantías de fuentes, esquema cerrado y revisión previa.
* **RF-29: Envío Aprobado.** El envío por correo debe mostrar el contenido exacto, exigir confirmación explícita, ser idempotente y registrar lo compartido. El envío por portal o mensaje directo se registra manualmente con una lista guiada. Ningún proceso automático, asistente ni herramienta MCP puede enviar.
* **RF-30: Enlaces Privados.** Cada enlace muestra un solo documento, caduca, puede revocarse, deja de abrir si el documento se archiva, no se indexa y cuenta visitas únicas sin bots ni al administrador.
* **RF-31: Asistente.** Una conversación con texto e imágenes debe proponer oportunidades, requisitos, borradores y cambios de estado que solo se aplican con una acción del propietario que revalida la propuesta.
* **RF-32: Gmail.** Con autorización de solo lectura, el sistema guarda metadatos y extracto de correos de empleo, los clasifica, los asocia a postulaciones y propone cambios de estado; aplicarlos automáticamente es opcional. Desconectar revoca y borra el token.
* **RF-33: Asistentes Conectados.** Un servidor MCP autenticado con tokens personales revocables debe ofrecer lectura del perfil y del pipeline, creación de oportunidades, puntuaciones, borradores y notas con estado propuesto, sin herramientas de envío ni de cambio de estado.
* **RF-33.1: Tareas Para Tu Asistente.** Desde una oportunidad o una postulación, el propietario debe poder encargar una evaluación a fondo o la preparación de una postulación a Claude Code o Codex en su computadora. Un programa local reclama la tarea por MCP y el agente guarda solo borradores, puntuaciones y notas. El panel debe mostrar el estado, el progreso, el resumen y si el equipo está conectado, y permitir cancelar, reintentar y quitar tareas. Las credenciales de la suscripción nunca llegan al servidor.
* **RF-34: Automatización Diaria.** Una tarea programada lee fuentes, puntúa ofertas nuevas, sincroniza Gmail y depura enlaces vencidos.
* **RF-35: Avisos Por Correo.** Con su módulo activo, el sistema debe avisar por correo solo al propietario de lo que ocurre en el sitio. Configuración permite elegir, por cada aviso, recibirlo al momento, en un resumen diario o no recibirlo, además de la puntuación mínima de las ofertas y el idioma.
  * **Al momento:** CV abierto, tarea del asistente terminada o fallida, y correo de postulación rebotado o marcado como spam.
  * **Solo en el resumen:** ofertas nuevas, seguimientos pendientes, correo importante de Gmail (solo asunto y resumen) y problemas del sistema.
  * **Garantías:**
    * cada aviso se envía una sola vez aunque se repita el evento;
    * el resumen no se envía si no hay nada nuevo;
    * el panel muestra los últimos avisos y su estado, y permite enviar pruebas y el resumen bajo demanda;
    * los mensajes del formulario de contacto siguen llegando siempre al momento;
    * los avisos nunca escriben a terceros.
* **RF-35.1: Entrega De Postulaciones.** Con un webhook firmado de Resend, la línea de tiempo de cada postulación debe registrar si el correo se entregó, se retrasó, rebotó, se marcó como spam o fue suprimido, sin duplicar eventos reintentados.

---

## 3. Requisitos No Funcionales (RNF)

### 3.1 Seguridad
* **RNF-01:** El webhook de GitHub debe validar la firma `X-Hub-Signature-256`.
* **RNF-01.1:** El webhook de Resend debe validar la firma Standard Webhooks (`svix-*`) sobre el cuerpo sin modificar y acotar su tamaño; sin secreto configurado no procesa nada.
* **RNF-02:** Las credenciales de Supabase y de los proveedores de IA deben permanecer exclusivamente en el servidor.
* **RNF-02.1:** Las claves de Gemini deben operar como un pool con distribución round-robin y failover acotado entre credenciales, sin exponer valores ni multiplicar errores de solicitud no recuperables.
* **RNF-03:** Las cookies de sesión deben utilizar `HttpOnly`, `Secure` y `SameSite=Lax`.
* **RNF-03.1:** Las descargas de URLs externas deben limitarse a HTTPS hacia direcciones públicas, con resolución DNS verificada, redirecciones, tiempo y tamaño acotados.
* **RNF-03.2:** Los tokens de enlaces privados y de acceso MCP se guardan solo como hash; los tokens de integraciones (Gmail) y las credenciales de servicios guardadas en el panel se cifran con AES-256-GCM.
* **RNF-03.3:** El contenido de ofertas, correos e imágenes se trata como datos no confiables en todas las instrucciones de IA.
* **RNF-03.4:** Las credenciales guardadas desde el panel se cifran con una clave que nunca se almacena en la base y que difiere por entorno; Preview no lee ni descifra esos ajustes.

### 3.2 Rendimiento
* **RNF-04:** Los webhooks deben responder en menos de 2000 ms y delegar el procesamiento semántico prolongado.

### 3.3 Diseño y Usabilidad
* **RNF-05:** El CV impreso debe mantener contraste AAA y evitar elementos huérfanos.
* **RNF-06:** La interfaz debe adoptar inicialmente el tema del sistema y permitir que una preferencia manual lo sobrescriba de forma persistente.

### 3.4 Arquitectura y Datos
* **RNF-07:** La limpieza de sesiones debe implementarse mediante TTL o un trabajo programado equivalente.
* **RNF-08:** Cada entidad publicada debe tener exactamente una traducción por idioma soportado.
* **RNF-09:** Vercel debe servir la aplicación principal y una imagen OCI equivalente debe conservar la ejecución local y la portabilidad.
* **RNF-10:** GitHub Actions debe verificar el código y publicar la imagen en GHCR solo desde `main`; Vercel debe desplegar Preview efímeros desde `feature/*`, el Preview estable desde `develop` y Production desde `main`.
* **RNF-11:** La primera migración debe verificar que pgvector esté habilitado sin fijar tablas ni dimensiones de embeddings antes de seleccionar el modelo utilizado por el módulo RAG.
