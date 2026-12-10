---
name: revisar-pipeline
description: Revisa el estado de todas las postulaciones del dueño del portafolio (seguimientos pendientes, procesos estancados, próximos pasos) usando el servidor MCP "portafolio", y propone acciones sin enviar nada.
---

# Revisar el pipeline

1. Llama a `list_applications` y separa las activas (preparando, enviadas, en proceso, oferta) de las cerradas.
2. Para cada activa revisa con `get_application`:
   - Si `nextFollowUpAt` ya pasó: propone un mensaje de seguimiento breve y guárdalo con `save_document_draft` (`message`, canal según cómo se postuló).
   - Si lleva semanas sin respuesta: sugiere cerrarla o un último seguimiento.
   - Si la línea de tiempo muestra una entrevista, una oferta o un rechazo y el estado no coincide: propone el cambio con `add_application_note` y `proposedStatus`. El dueño lo aplica con un clic.
   - Si está en preparación y le faltan documentos, sugiere `preparar-postulacion`.
3. Revisa `search_opportunities` con `minScore` 70 para ver oportunidades fuertes sin postular.
4. Responde con una lista priorizada: qué hacer hoy, qué esta semana y qué puede cerrarse. No envíes ni cambies estados por tu cuenta.
