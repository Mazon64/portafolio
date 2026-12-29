# David Aranda — identidad visual

Marca monocromática coherente con el portafolio: carbón `#171717`, blanco
`#fafafa` y nombre en Geist de peso medio, sin dominio ni descriptor. La firma abreviada
«David Aranda.» conserva el nombre completo en la etiqueta accesible.

El isotipo combina la curva de la D con una A de vértice elevado. Los cortes
en la curva superior y el travesaño dejan respirar los cruces: las letras
se entrelazan sin formar una mancha sólida. La cuadrícula es de 64 unidades
y el trazo de 4,5 unidades. El imagotipo reúne este símbolo con el nombre.

Los remates junto a las diagonales se recortan en paralelo a la A: el corte
superior de la D sigue la pierna izquierda (19/40,25), y los de la curva y el
travesaño siguen la derecha (20/40,25). Estos dos últimos cortes comparten
la misma recta, con un espacio entre sus extremos para que no se toquen.
La parte superior de ambas letras coincide en `y=9,75` dentro del SVG.
Las esquinas y extremos se suavizan con
curvas pequeñas; los cortes son contornos rellenos, no extremos de trazo
perpendiculares que alteren el ángulo. El maestro conserva transparencia real.

## Aplicaciones

- Logotipo: cabecera de escritorio, menú móvil y pie de página.
- Isotipo: cabecera administrativa, pestaña del navegador y acceso directo iOS.
- Avatar reutilizable: `public/brand/avatar.png` (512×512).
- Logotipos transparentes: `public/brand/logotype-light.svg` para fondo claro y
  `logotype-dark.svg` para fondo oscuro. Usan Geist cuando está instalada y Arial
  como alternativa; el sitio utiliza su propia fuente Geist.

Mantener al menos un cuarto del ancho del isotipo como espacio libre. No estirar
ni agregar sombras, degradados o colores. El icono tiene fondo carbón permanente
para funcionar en pestañas claras y oscuras. El logotipo web sigue el tema del sitio.

Fuente maestra editable: `public/brand/isotype.svg`. Ejecutar
`node scripts/generate-brand.mjs` desde la raíz para regenerar SVG, PNG e ICO
(16, 32 y 48 px). No depende de IA ni de la sincronización de proyectos.

## Tarjeta al compartir

La imagen que muestran LinkedIn, WhatsApp y otras aplicaciones usa siempre el fondo carbón
con la cuadrícula de la portada. El nombre se ajusta para ocupar dos líneas como máximo; el
CV cambia el antetítulo. Sale de Perfil y Apariencia, sin archivos que mantener.

## Composición y movimiento

La riqueza visual sale de la composición, la luz y el movimiento, no de colores
nuevos. El único acento es el verde del avance de hitos.

- **Cuadrícula:** todas las secciones comparten ancho y márgenes, con el título a la
  izquierda. En pantallas anchas, las secciones de texto ponen el título en una
  columna fija y el contenido en la otra.
- **Cabecera:** es la misma barra en todos los tamaños. Su línea inferior indica el
  avance de la lectura y una marca se desliza hasta la sección visible.
- **Carrusel:** los controles nunca desaparecen. La flecha que no lleva a ningún
  sitio se atenúa, el borde se difumina solo hacia donde queda contenido y los puntos
  llevan el nombre de su categoría. Si todo cabe, no hay controles.
- **Entradas y salidas:** lo que se abre también se cierra con animación. Al abrir el
  menú lateral, la burbuja del chat se encoge en vez de cortarse.
- **Duración:** hasta 550 ms para responder a una acción y 700 ms para la entrada de la
  portada, con las curvas `--ease-swift` y `--ease-drawer`.
  El movimiento explica un cambio de estado o de lugar; no se repite en bucle como
  adorno.

Reglas que protegen el uso:

- Con `prefers-reduced-motion` no hay desplazamientos ni transiciones; solo siguen
  girando los indicadores de carga.
- Los efectos ligados al desplazamiento (`.reveal`, `.grow-y`) son una mejora: sin
  soporte del navegador, el contenido se ve completo desde el inicio.
- Un elemento con foco nunca queda a medio transparentar.
- Los controles táctiles principales miden al menos 44 px.
- Al imprimir no se aplica ninguna animación.
- Un contenedor con `overflow: hidden` captura los efectos de desplazamiento de sus
  hijos; usar `overflow-clip`.

## Panel de administración

El panel comparte tipografía, colores y curvas con el sitio, pero es una herramienta:
ahí la claridad pesa más que el espectáculo y el movimiento solo explica qué cambió.

- **Prioridad:** Inicio abre con lo que requiere atención. La configuración inicial
  desaparece cuando se completa.
- **Orientación:** la misma marca deslizante señala la sección en el menú, las pestañas
  de Empleo y el índice de las páginas largas, que se queda fijo arriba.
- **Guardar:** los formularios largos llevan una barra fija con el botón, el aviso de
  cambios sin guardar y el resultado. Si el guardado se rechaza, lo escrito se conserva.
- **Respuesta:** cada botón que envía algo muestra que está trabajando y no se puede
  pulsar dos veces.
- **Listas:** los registros se abren en su sitio y el formulario para crear uno nuevo
  empieza cerrado.
- **Tacto:** en pantallas táctiles, los botones miden al menos 44 px.
