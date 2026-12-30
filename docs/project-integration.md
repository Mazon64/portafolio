# Proyectos Automáticos

## Contrato

Vincular un repositorio público, o uno privado o de organización mediante la GitHub
App, basta para iniciar descubrimiento, generación ES/EN,
análisis de imágenes, indexación y publicación. No se rellenan fichas, tecnologías,
descripciones de imágenes o hitos en el CMS y no se aprueba cada actualización.
La IA genera y reevalúa los hitos; el servicio conserva su identidad, estado y
evidencia en PostgreSQL. No se exige un manifiesto ni un archivo de hitos en el repo.
El CMS administra la conexión, pausa, estado, reintentos y eliminación del proyecto.
Los documentos profesionales (CV, ATS y cartas) conservan su flujo independiente.

Los repositorios privados requieren una política explícita de publicación derivada;
véase [project-disclosure-rollout.md](project-disclosure-rollout.md#vinculación-unificada).

## Descubrimiento De Fuentes

- GitHub aporta ID estable, nombre, descripción, rama predeterminada, homepage,
  lenguajes y estado archivado. El slug se asigna una sola vez para conservar identidad.
- Se detectan Markdown de la raíz y de `docs/`, `doc/` o `documentation/`, con
  prioridad para README, roadmap, changelog, arquitectura y SRS. Son opcionales.
- Manifiestos como `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`,
  `requirements.txt`, `pom.xml` y `composer.json` aportan tecnologías declaradas.
  Dockerfile y vercel.json aportan sus plataformas. Nunca se ejecuta código del repo.
- Un árbol truncado o excesivo se rechaza. Se excluyen rutas ocultas, traversal,
  symlinks y árboles de dependencias. Los blobs se leen por SHA, no por una rama móvil.
- Se lee una muestra de hasta cinco archivos de implementación y tres de pruebas,
  incluyendo esquemas cuando caben. No se ejecuta ni se audita todo el código.
- GitHub Milestones, Issues y releases aportan contexto opcional: hasta cuatro
  milestones, cuatro issues recientes (se excluyen PRs) y dos releases. Sus cuerpos
  se acotan; cerrar un issue por sí solo no demuestra implementación ni aceptación.
- La selección está limitada a veinte Markdown, ocho manifiestos y 64 fragmentos.
  Los archivos aportan hasta 60 KB de fragmentos, con topes de 12 KB para código y
  manifiestos por separado; se reserva el resto para actividad, metadatos e imágenes
  dentro de 120 KB totales. Los Markdown largos se muestrean en hasta tres fragmentos
  literales (introducción, aceptación pendiente cuando se detecta y cierre), con sus
  ordinales originales; no se presentan como una lectura exhaustiva. Primero entra la
  introducción de cada documento (y su aceptación pendiente, si la hay); los demás
  fragmentos se añaden después si queda espacio. Así una guía larga no deja fuera a un
  módulo entero. Los archivos o muestras que no caben se omiten. Un fallo de
  lectura/proveedor no se interpreta como desaparición de los objetivos anteriores.

## Imágenes Por Propósito

Las imágenes son opcionales. Se descubren enlaces locales en los Markdown leídos,
carpetas `screenshots/` o `captures/` (también anidadas) y, como convención adicional,
las carpetas siguientes. No es necesario reorganizar un repositorio para vincularlo.
No se descargan imágenes desde URLs externas arbitrarias; se resuelven a blobs
regulares del mismo repositorio y commit. Logos, iconos y badges se excluyen.

```text
docs/portfolio/images/
├── interface/   # Pantallas, navegación y composición de la interfaz.
├── features/    # Uso y resultados de una funcionalidad; admite subcarpetas.
├── diagrams/    # Arquitectura, flujos y modelos de datos.
└── results/     # Informes, salidas y evidencia visual de resultados.
```

Se descubren hasta ocho PNG/JPEG/WebP de hasta 4 MB. `cover.*` o `portada.*` tienen
prioridad; después se priorizan interfaz, funcionalidades, resultados y diagramas.
La organización no depende del tamaño de pantalla. Los SVG de plantilla no se usan
como portadas; el antiguo diagrama local y su directorio se eliminaron.
Sin imágenes válidas, la card usa composición de texto y tecnologías, sin portada
inventada ni una foto de reemplazo. Diagramas SVG pueden exportarse a PNG/WebP.

Cada imagen nueva o modificada se describe en su propia llamada al modelo, con dos
llamadas a la vez como máximo; las que no cambiaron reutilizan su descripción. Si una
imagen no se puede describir, la ficha se publica sin ella y se reintenta en la
siguiente sincronización. La sincronización solo falla cuando no se pudo describir
ninguna de las imágenes nuevas. El código de error del panel indica la causa, por
ejemplo `IMAGE_ANALYSIS_FAILED:GENERATION_TIMEOUT` o `GENERATION_HTTP_429`.

Los resúmenes de fuentes se piden en lotes de hasta seis archivos con 16k tokens de
salida, y la ficha con hitos dispone de 32k. Gemini 3 cuenta su razonamiento dentro
de ese límite; con lotes de doce y 8k la respuesta se cortaba (`GENERATION_MAX_TOKENS`).
Una respuesta cortada no se repite con otra clave porque fallaría igual. En Gemini 3 y
posteriores, el trabajo de proyectos no usa el razonamiento `high` predeterminado
(`thinkingConfig.thinkingLevel`): los resúmenes piden `low` y la ficha con hitos `medium`,
que se necesita para juzgar si cada cita respalda su objetivo. Cada llamada tiene hasta
120 s y los resúmenes se procesan de dos lotes a la vez.

Las funciones que sincronizan disponen de 300 s, y cada trabajo tiene un presupuesto
de 240 s para registrar su resultado antes de que la plataforma corte la función. Un
trabajo cortado desde fuera no deja código de error y repetiría el mismo trabajo en
cada reintento. Ninguna llamada a la IA, ni el cambio a otra clave de Gemini, pasa de
ese plazo: al agotarse, el trabajo queda en reintento con
`AI_UNAVAILABLE:GENERATION_DEADLINE`. Los resúmenes dejan 110 s libres para la ficha;
los lotes que ya no caben se envían como fragmentos completos.

El prompt indica los límites de longitud que la gramática de respuesta no admite
(nombres, campos de la ficha, títulos y razones de hitos, citas). Una cita de menos
de 20 caracteres o un hito de más se descartan al verificar la respuesta, sin
rechazarla entera. Cuando una respuesta sí se rechaza, el código nombra la regla y el
campo, sin el texto generado; por ejemplo,
`GENERATION_INVALID_RESPONSE_TOO_BIG_NARRATIVE_ES_ADMINISTRATION`.

Sharp verifica formato y tamaño (20 megapíxeles como máximo), normaliza orientación,
quita metadatos y prepara WebP de hasta 1280px y 1 MB para el modelo de la tarea de
proyectos. Se envían los píxeles reales, junto con ruta, categoría y contexto del
repositorio. El modelo devuelve texto alternativo y descripción visual ES/EN para los
identificadores exactos.
La imagen no demuestra por sí sola tecnología interna, rendimiento o finalización.

Los archivos permanecen en el repositorio y se sirven por URL fijada al commit;
`next/image` aporta optimización/caché. PostgreSQL guarda únicamente referencias,
hashes, dimensiones y descripciones. El análisis se reutiliza si coinciden blob,
modelo y política visual. Los textos visuales se indexan para RAG indicando que son
observaciones visuales, no prueba de implementación técnica.

## Hitos Y Estado

La IA deriva entre cuatro y diez objetivos (veinte como máximo) de las fuentes
habituales: capacidades implementadas, requisitos, roadmap, trabajo pendiente y
aceptación. Un objetivo es una capacidad o etapa del producto que un visitante, el
dueño o quien lo opera puede observar (una función pública, un flujo de administración,
una integración, un módulo, el despliegue). Las pruebas, Dockerfiles, scripts, recursos
de marca, esquemas o refactors son evidencia de la capacidad a la que sirven, no
objetivos propios. Cada cita debe enunciar el objetivo mismo, no solo venir de un
documento relacionado.
Devuelve títulos y justificación ES/EN, estado y citas textuales. El servidor valida
que cada ID de fuente y cita existan en el material leído, asigna URLs, hashes e IDs
para objetivos nuevos y persiste el resultado en `ProjectKnowledge.narrative`.
`metadata.milestonePolicy = "ai-v2"` identifica esta política. Los objetivos guardados
con `ai-v1`, que admitía detalles de implementación, se derivan de nuevo una sola vez en
lugar de reevaluarse; después se conservan sus IDs como siempre. No se necesita DDL:
la columna JSONB existente ya almacena los hitos junto a su publicación atómica.

En cada sincronización se entrega el estado anterior como contexto, no como prueba.
Cada ID existente debe reaparecer exactamente una vez. Si falta evidencia actual,
queda `unverified`; si hay trabajo explícito pendiente, `pending`; solo se marca
`completed` cuando el contenido respalda el objetivo completo. La IA no puede borrar
objetivos para elevar el porcentaje. Lo que el servidor no puede verificar nunca se
publica, pero tampoco detiene la sincronización:

- Se descartan las citas que no aparecen textualmente en su fuente, los objetivos
  nuevos sin una cita verificada (o personales sin evidencia atribuida) y los títulos
  EN repetidos.
- Un objetivo existente que se queda sin evidencia verificada pasa a `unverified`, con
  una justificación del servicio.
- Un objetivo existente que la IA omite se conserva como `unverified`. Si vuelve sin
  su ID o con uno inventado, se reconoce por su título EN.
- El ámbito (`PROJECT` o `CONTRIBUTION`) de un objetivo existente no cambia.
- Si los objetivos existentes llenan el límite de veinte, los nuevos esperan.

Antes, una sola cita parafraseada rechazaba toda la ficha. Los objetivos de otro
repositorio no se reutilizan al cambiar la conexión por un ID de GitHub distinto.

Una captura, dependencia, nombre de archivo, conteo de commits o existencia de tests
no certifica una funcionalidad. La clasificación semántica es una inferencia de IA,
no una certificación externa: el CMS muestra la justificación y los extractos para
inspeccionarla. Los documentos de aceptación pendiente prevalecen sobre la mera
existencia del código. Una aceptación humana (por ejemplo, que el dueño revise un panel
con su sesión real) solo cuenta cuando la documentación la registra; publicar una
interfaz no basta.

Cada objetivo evaluado usa peso 1 y el porcentaje es
`round(objetivos completados / objetivos totales * 100)`. Los no verificados cuentan
en el denominador. Sin objetivos fundamentados se oculta el porcentaje. Representa
el alcance identificado, no esfuerzo ni terminación total. Archivado en GitHub implica
`ARCHIVED`; en otros casos se mantiene `IN_PROGRESS`, incluso con el 100% de hitos.

Los snapshots anteriores siguen siendo legibles. En su siguiente sincronización,
sus IDs se conservan y sus estados se reevalúan sin usar el antiguo archivo JSON;
los pesos se normalizan a 1. Por tanto el porcentaje puede cambiar legítimamente.
Los archivos del repo se citan por commit. Issues, milestones y releases tienen URLs
mutables: sus extractos y hashes se conservan como evidencia de la lectura publicada.

## Publicación Atómica

`ProjectIntegration` conserva conexión y habilitación. Sus antiguos campos de
imágenes/hitos/rutas no son entradas del nuevo flujo. El resultado generado se
almacena en `ProjectKnowledge.narrative` como snapshot validado: ES/EN, nombres,
metadatos, imágenes e hitos. Esta transición usa JSON existente y no requiere DDL.

El worker verifica rama, configuración, proyecto y lease antes de publicar. En una
transacción reemplaza el corpus anterior, inserta vectores, actualiza traducciones,
tecnologías, demo, progreso y estado, y hace visible la ficha. Solo después invalida
`portfolio`. No hay intervención de publicación manual ni historial numerado de
versiones. Si falla una etapa, se conserva la publicación anterior y se reintenta.
Un fallo de caché después del commit no convierte el guardado en fallo de persistencia.

## Cola Y Recuperación

El webhook verifica HMAC y deduplica entregas antes de responder `202`. Escucha
`push` de la rama predeterminada, `repository`, `milestone`, `release` e `issues`,
aunque no estén asociadas a hitos. Solo acepta repositorios vinculados; un privado
requiere la política de publicación derivada. El webhook de la GitHub App recibe los
mismos eventos y los pushes se agrupan por commit. No consume como instrucciones el
contenido del webhook. `after()` inicia el procesamiento,
pero la durabilidad está en PostgreSQL.

### Sincronización Incremental

Cada trabajo vuelve a leer GitHub (sin coste de IA) y calcula una huella del corpus a
partir de los hashes de contenido de cada fragmento, el modelo configurado y la
versión del prompt; no depende del commit. Si coincide con la del snapshot publicado,
el trabajo termina como `UNCHANGED`, sin embeddings ni generación, y solo actualiza
`lastTelemetryAt`. Un push que no altera las fuentes muestreadas, un evento duplicado
o la reconciliación diaria no consumen tokens. Cambiar el proveedor o el modelo de la
tarea de proyectos (con Gemini, `GEMINI_MODEL` si la tarea no fija uno) o la versión
del prompt regenera cada proyecto una vez. Los snapshots sin huella se regeneran en
su próxima sincronización.

### Generación En Dos Etapas

1. **Resúmenes por fuente.** Cada fragmento de más de 700 caracteres se resume una
   sola vez (resumen, hasta ocho hechos y hasta cinco citas literales) y se guarda en
   `narrative.digests` del snapshot, indexado por hash de contenido, modelo y versión.
   Las citas se verifican literalmente contra el fragmento antes de guardarse; las que
   no coinciden se descartan. Solo los fragmentos nuevos o modificados se envían, en
   lotes de hasta seis fragmentos o 24 000 caracteres. Con Gemini,
   `GEMINI_DIGEST_MODEL` permite un modelo más ligero para esta etapa.
2. **Síntesis.** La ficha ES/EN y los hitos se generan a partir de esos resúmenes,
   los fragmentos cortos tal cual y la lista determinista de tecnologías. Cada fuente
   aparece una sola vez (antes se enviaba dos veces, como documentación y como
   evidencia) y los manifiestos no se envían. Las citas de hitos se copian de los
   fragmentos o de sus citas verificadas y `resolveMilestones` las vuelve a validar
   contra el texto original.

Un resumen ausente no es un error: ese fragmento se envía completo. Tampoco lo es un
lote rechazado o uno que ya no cabe en el presupuesto. Los hechos y citas fuera de
límite se descartan uno a uno, y un resumen demasiado largo deja su fragmento
completo. Cambiar el modelo de resúmenes o su versión invalida la caché y la huella
del corpus.

Las contribuciones se consultan filtradas por autor: PRs e issues propios mediante
`issues?creator=`, priorizando PRs fusionados (hasta ocho), commits propios (hasta
cuatro, salvo forks) y revisiones en PRs ajenos recientes (hasta dos). El login solo
filtra la consulta; cada resultado se vuelve a comprobar por ID numérico.

Los leases duran diez minutos, con cinco intentos y backoff exponencial. Solo el
dueño vigente puede publicar; eventos de commits obsoletos se marcan `SUPERSEDED`.
El cron de Vercel conserva una ejecución diaria. El workflow **Project Sync Recovery**
invoca el endpoint protegido cada quince minutos desde `main`, utilizando el secret
de repositorio `PROJECT_SYNC_CRON_SECRET` con el mismo valor que `CRON_SECRET` en
Vercel. No tiene acceso a la base ni a Gemini, ni ejecuta migraciones. El scheduler
puede retrasarse horas; no es una garantía de tiempo real.

Cada recuperación reconcilia hasta veinte conexiones, priorizando las menos
sincronizadas, crea como máximo un trabajo periódico por proyecto/día y procesa
hasta tres trabajos elegibles: empieza otro solo si quedan al menos 150 s de los
240 s de la ejecución. La respuesta lista el estado de cada trabajo y, si falló, su
código, para que el log del workflow muestre la causa sin entrar al panel. Un error de
Prisma añade su código, como `PERSISTENCE_FAILED:OPERATION_FAILED_PRISMACLIENTKNOWNREQUESTERROR_P2039`.
La ruta responde 200 aunque un trabajo falle, así que el workflow lee ese resultado: un
reintento deja un aviso y un trabajo que agotó sus intentos marca la ejecución en rojo.
La rutina recupera también
conexiones cuyo primer encolado falló. Los trabajos terminados se conservan treinta
días para deduplicación; las cuotas caducadas se eliminan automáticamente.

## Modal Y RAG

La card abre un diálogo cuyo contenido integra las capturas con sus secciones:
interfaz en la introducción, funcionalidades con la solución, diagramas con
arquitectura y resultados con sus evidencias. Los hitos tienen iconos SVG, colores
y etiquetas de estado. Base UI gestiona foco y cierre; el contenido se desplaza
independientemente del encabezado. Las consultas están en la burbuja global,
accesible también con el modal abierto; su contexto no fuerza el tema de la pregunta.

Los embeddings siguen usando `gemini-embedding-001` a 768 dimensiones normalizadas.
El chat global consulta corpus publicados de proyectos visibles/habilitados y
datos públicos del perfil. Cita fuentes, revalida visibilidad y separa la navegación
del tema solicitado. Sus conversaciones se almacenan en tablas privadas con
retención de tres días y fijado; nunca se incorporan al índice público. Véase
[chat.md](chat.md). El antiguo endpoint de preguntas por proyecto fue retirado.

## Operación

### Verificación De La Publicación Automática

La actualización se promovió mediante PR #51, commit `e9d47c9`. El workflow
[Project Sync Recovery 34774545629](https://github.com/Mazon64/portafolio/actions/runs/34774545629)
ejecutó el worker de Production y publicó automáticamente un snapshot con nombres
ES/EN, tecnologías y demo detectadas, ocho hitos y dos imágenes analizadas desde
`interface/` y `features/`. No se invocó publicación editorial ni se escribieron
captions manuales. La primera comprobación registró 52 fragmentos indexados.

En navegador real, escritorio ES y móvil EN cargaron las dos imágenes, abrieron y
cerraron el modal correctamente y restauraron el foco, sin errores JavaScript.
Una pregunta sobre la pantalla de inicio obtuvo una respuesta visual con cita a
`docs/portfolio/images/interface/cover.webp`; una pregunta técnica EN citó la
documentación del repositorio. Tras estas comprobaciones se marcaron los dos hitos
que permanecían pendientes. Los secretos del scheduler y los cinco eventos del
webhook están configurados; la homepage de GitHub apunta al dominio público actual.

El esquema base se aplicó mediante PR #46 y workflow protegido
[34610613317](https://github.com/Mazon64/portafolio/actions/runs/34610613317).
La primera integración se activó por PR #47, con consultas ES/EN y deduplicación
real verificadas. La publicación automática reemplaza el modo de revisión de esa
primera entrega; el contrato actual es el descrito arriba.

Para activar en otra instalación: aplicar primero el esquema desde `main`; en
Configuración de Production, guardar un proveedor de IA y el secreto del webhook y
activar **Proyectos desde GitHub** (y **Preguntas sobre proyectos** para el chat);
registrar los eventos del webhook, configurar el secret del scheduler y vincular el
repositorio. Preview ignora el panel, así que allí no se sincroniza ni se llama a la IA.
Validar un push que cambie texto, una imagen y un hito, comprobar publicación sin
intervención, navegación del modal, captions visuales y citas al commit de origen.

## Revisión Visual En Preview

Preview muestra el modal y la burbuja de la versión candidata sin sincronizar ni
escribir en la base compartida. Todos los proyectos, incluido este portafolio,
muestran los hitos de la última publicación guardada por el servicio. Ya no existe
un override local para el piloto. La nueva generación ocurre solo en Production
después de promover el código y ejecutar una sincronización automática.

## Qué Debe Aportar Un Repositorio

- **Obligatorio:** un repositorio con rama predeterminada y un commit legible: público, o
  privado o de organización con la GitHub App instalada en su cuenta y acceso a él (en una
  organización, la App debe ser pública para poder instalarse). Solo se introduce
  `propietario/nombre` en el portafolio. Si GitHub no lo muestra, el panel explica la causa
  (no encontrado, credenciales de la App o GitHub sin responder) en lugar de un error genérico.
- **Recomendado, no obligatorio:** README y documentación normal que expliquen
  propósito, alcance, decisiones y pendientes. El código muestra implementación;
  no puede revelar por sí solo objetivos de producto o una aceptación humana.
- **Opcional:** manifiestos para identificar tecnologías, Issues/Milestones/releases
  para trabajo y entregas, homepage de GitHub para la demo, capturas para ilustrar
  la interfaz. Sin capturas la card funciona con texto; sin homepage no se inventa URL.
- **No requerido:** JSON de hitos, traducciones ES/EN, porcentajes, fichas del
  portafolio ni configuración propia en el repositorio.

Las capturas reales deben existir como archivos del repo si se quieren mostrar:
el servicio no ejecuta el proyecto ni navega una aplicación arbitraria para tomarlas.
La organización por `docs/portfolio/images/` es una alternativa opcional a los
enlaces Markdown y carpetas habituales, no una dependencia de la integración.

El webhook es una optimización opcional para recibir cambios pronto, no un requisito
por repositorio: el scheduler del servicio descubre y sincroniza conexiones también
sin webhook, con reconciliación diaria por proyecto. Los proveedores, secretos y
schedulers se configuran una vez en el servicio de portafolio.

## Estado De La Entrega De Hitos IA

El código se promovió a Production mediante el PR #65 (`8926b5b`), con readiness,
rutas ES/EN, CV y CI verificados. La primera comprobación del 22 de septiembre de 2026
no pudo certificar una generación real: Gemini devolvió `503 UNAVAILABLE` y después
`400 INVALID_ARGUMENT` por el esquema combinado de narrativa e hitos con todos sus
límites anidados. Desde entonces se envía al proveedor el esquema estructural compacto
y la validación Zod completa (longitudes, cardinalidades y estados) se hace en el
servidor. Las citas Markdown se comparan como texto legible, sin delimitadores de
código inline ni sintaxis de enlaces; no se aceptan paráfrasis ni coincidencias
aproximadas.

**Generación y reevaluación reales verificadas (diciembre de 2026).** Production publicó
snapshots generados por `gemini-3-flash-preview` el 9 y el 14 de diciembre. El del 14
reevaluó los hitos del anterior: con la validación de entonces, cualquier ID perdido,
inventado o repetido rechazaba la publicación, así que publicarlo prueba que se
conservaron. La ficha pública muestra las ocho capturas de `docs/portfolio/images/`
analizadas por el mismo modelo y su evidencia. Para llegar ahí se corrigieron los
cortes y tiempos agotados de Gemini 3 (análisis de una imagen por petición, presupuestos
de 16k y 32k, razonamiento acotado) y la validación dejó de rechazar toda la ficha por
una cita no verificable. Con la política `ai-v2` los hitos se derivan de nuevo una vez,
así que esa sincronización asigna IDs nuevos; las siguientes los conservan.

La aceptación administrativa del chat es independiente de esta entrega: el dueño
confirmó el 15 de diciembre de 2026 que el panel de conversaciones funciona con su
sesión GitHub real (véase [chat.md](chat.md#verificación-de-la-activación)).
