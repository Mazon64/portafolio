---
name: preparar-postulacion
description: Prepara una postulación completa (CV ATS adaptado, carta y, si aplica, mensaje directo o respuestas) para una oportunidad guardada en el portafolio, como borradores que el dueño revisa y envía desde su panel. Usa el servidor MCP "portafolio".
---

# Preparar una postulación

Nada se envía desde aquí: todo queda como borrador en el panel y el dueño decide qué compartir.

1. Lee la oportunidad con `get_opportunity` y el perfil con `get_candidate_profile` (en el idioma de la oferta: `es` o `en`).
2. Crea o recupera la postulación con `prepare_application` y anota su id.
3. Redacta el CV ATS y la carta y guárdalos con `save_application_documents`:
   - En el CV usa los `slug` de `get_candidate_profile`: cada experiencia y cada proyecto exactamente una vez (los menos relevantes al final, con menos viñetas) y solo habilidades existentes.
   - Reescribe resumen y viñetas con las palabras clave de la oferta, siempre basadas en hechos del perfil. No inventes métricas, puestos ni tecnologías.
   - La carta: tres o cuatro párrafos concretos sobre por qué esta empresa y este puesto, sin frases genéricas.
4. Si la oferta llegó por LinkedIn, Instagram, WhatsApp o un contacto directo, guarda también un mensaje con `save_document_draft` (`message`), respetando el límite del canal.
5. Si la oferta pide respuestas, una propuesta o una carta de motivación, guárdalas con `save_document_draft` (`custom`).
6. Si hay algo que el dueño debe saber (un requisito que no cumple, una fecha límite), déjalo con `add_application_note`.
7. Responde con un resumen de lo guardado y recuerda revisar y enviar desde Admin → Empleo → Postulaciones.
