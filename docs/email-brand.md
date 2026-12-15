# Identidad de correo

Los correos que el sitio escribe al dueño (la notificación de contacto y los avisos)
comparten el marco `src/emails/email-frame.tsx`: cabecera con la marca de
**Apariencia**, nombre como texto, textos ES/EN y versión de texto plano. El logo se
pide en PNG (`/api/site-media/<id>?format=png`), porque los clientes de correo no
muestran SVG de forma fiable; sin logo, la cabecera usa las iniciales. La imagen usa la
dirección absoluta del sitio para que cargue desde el cliente de correo. Los datos del
visitante se escapan y **Responder** apunta a su dirección. El correo de postulación
(`src/emails/application-email.tsx`) no lleva imágenes: solo el texto revisado, los
enlaces y la firma.

Las firmas personales se prepararon para `contacto@davidaranda.dev` y
`david@davidaranda.dev`: normal para nuevos mensajes, compacta para respuestas.
Incluyen nombre, cargo, correo y web; la normal añade LinkedIn y GitHub.
El HTML usa tablas, estilos inline y PNG remoto (no SVG ni fuentes web).
Los recursos entregados se mantienen fuera del repositorio como paquete local.

Google Workspace distingue dos recursos:
- Logo de organización: imagotipo PNG 320 × 132 px, desde Cuenta → Configuración
  de la cuenta → Personalización. Visible dentro de la organización.
- Foto de cuenta: isotipo cuadrado PNG 512 × 512 px.

Fuente: https://knowledge.workspace.google.com/admin/getting-started/add-your-logo-to-google-workspace

Las firmas se pegan renderizadas en Gmail y se asignan a cada dirección de envío.
No se modificaron las cuentas ni los parámetros de entrega de correo.
