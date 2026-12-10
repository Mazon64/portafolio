import type { Locale } from "./config";
import { fillTemplates } from "@/lib/site/identity";
export const chatCopy = {
  es: {
    closeContact: "Cerrar formulario de contacto",
    contactForm: { name: "Nombre", email: "Correo electrónico", message: "Mensaje", send: "Enviar mensaje", sending: "Enviando…", success: "Mensaje enviado correctamente.", error: "No se pudo enviar el mensaje. Inténtalo de nuevo." },
    turnStates: { PENDING: "En curso", COMPLETE: "Respondida", FAILED: "Sin respuesta" }, newer: "Más recientes",
    open: "Abrir chat", close: "Cerrar chat", title: "Asistente del portafolio", subtitle: "Sobre {name} y sus proyectos",
    welcome: "Hola, soy el asistente virtual de {name}. Puedo ayudarte con su experiencia y sus proyectos.",
    preview: "Vista previa: puedes revisar el chat y su aviso. El envío estará disponible tras activar el servicio en producción. Aquí no se crean cookies ni se guardan mensajes.",
    notice: "Google Gemini genera las respuestas. Usaremos una cookie para que puedas seguir esta conversación cuando vuelvas. En este sitio guardamos los mensajes durante 3 días. El responsable puede leerlos y fijar mensajes o conversaciones para conservarlos. Esta cookie no se usa para publicidad.",
    start: "Iniciar chat", later: "Ahora no", message: "Tu mensaje", placeholder: "¿Qué te gustaría saber?", send: "Enviar", sending: "Preparando respuesta…",
    retry: "Reintentar respuesta", older: "Ver mensajes anteriores", newChat: "Nueva conversación", newChatHint: "La conversación anterior seguirá su plazo de conservación.",
    unavailable: "El chat no está disponible en este momento. Inténtalo más tarde.", savedError: "Tu mensaje está guardado, pero no pude responder ahora. Puedes reintentarlo.",
    connectionError: "No pudimos confirmar la respuesta. Puedes reintentar sin duplicar tu mensaje.",
    changed: "La conversación cambió en otra pestaña. Revisa el mensaje antes de volver a enviarlo.",
    rateLimit: "Se alcanzó el límite de mensajes por ahora. Inténtalo más tarde.", busy: "Hay otra respuesta en curso. Espera un momento.", expired: "Esta conversación ha caducado. Puedes iniciar una nueva.",
    loading: "Cargando conversación…", context: "Estás viendo", contextHint: "Puedes preguntar sobre esto o cambiar de tema.", sources: "Fuentes", saved: "Guardado", assistant: "Asistente", visitor: "Tú",
    sections: { hero: "Inicio", about: "Sobre {name}", skills: "Habilidades", projects: "Proyectos", experience: "Experiencia", education: "Formación", contact: "Contacto", cv: "Currículum" },
    adminEyebrow: "/VISITANTES", adminTitle: "Conversaciones", adminDescription: "Consulta los mensajes del chat, su contexto y las respuestas. Fija lo que quieras conservar más de tres días.",
    search: "Buscar mensajes", all: "Todas", pinnedOnly: "Fijadas", filter: "Filtrar", empty: "Todavía no hay conversaciones que coincidan.", anonymous: "Visitante", pin: "Fijar conversación", unpin: "Desfijar conversación", pinMessage: "Fijar mensaje", unpinMessage: "Desfijar mensaje", pinned: "Fijado", remove: "Eliminar conversación", confirmRemove: "¿Eliminar definitivamente esta conversación y sus mensajes?", back: "Volver a conversaciones", previous: "Anterior", next: "Siguiente", page: "Página", observed: "Contexto de navegación", resolved: "Tema consultado", retention: "Los mensajes sin fijar vencen a las 72 horas. Una conversación fijada conserva todos sus mensajes.",
    adminStatus: { idle: "", success: "Cambios guardados.", disabled: "No se pueden modificar conversaciones en este entorno.", invalid: "Revisa la solicitud.", conflict: "La conversación cambió o caducó. Actualiza la página.", error: "No se pudo completar la operación.", "cache-error": "Se guardó, pero la vista puede tardar en actualizarse." },
    scope: { person: "Perfil de {name}", projects: "Proyectos", site: "Sitio", clarify: "Aclaración", out_of_scope: "Fuera del alcance" }, schemaPending: "La migración del chat todavía no está aplicada.",
  },
  en: {
    closeContact: "Close contact form",
    contactForm: { name: "Name", email: "Email", message: "Message", send: "Send message", sending: "Sending…", success: "Message sent successfully.", error: "Unable to send the message. Please try again." },
    turnStates: { PENDING: "In progress", COMPLETE: "Answered", FAILED: "Unanswered" }, newer: "More recent",
    open: "Open chat", close: "Close chat", title: "Portfolio assistant", subtitle: "About {name}'s work and projects",
    welcome: "Hi, I'm {name}'s virtual assistant. I can help with their background and projects.",
    preview: "Preview: you can review the chat and its notice. Sending will be available after activation in production. No cookies are created or messages stored here.",
    notice: "Google Gemini generates the answers. We'll use a cookie so you can continue this conversation when you return. This site stores messages for 3 days. The owner can read them and pin messages or conversations to keep them longer. This cookie is not used for advertising.",
    start: "Start chat", later: "Not now", message: "Your message", placeholder: "What would you like to know?", send: "Send", sending: "Preparing a response…",
    retry: "Retry response", older: "Show earlier messages", newChat: "New conversation", newChatHint: "The previous conversation will keep its retention period.",
    unavailable: "Chat is unavailable right now. Please try again later.", savedError: "Your message is saved, but I couldn't answer right now. You can retry it.",
    connectionError: "We couldn't confirm the response. You can retry without duplicating your message.",
    changed: "The conversation changed in another tab. Review your message before sending it again.",
    rateLimit: "The message limit has been reached for now. Please try again later.", busy: "Another response is in progress. Please wait a moment.", expired: "This conversation has expired. You can start a new one.",
    loading: "Loading conversation…", context: "You are viewing", contextHint: "You can ask about this or change the subject.", sources: "Sources", saved: "Saved", assistant: "Assistant", visitor: "You",
    sections: { hero: "Home", about: "About {name}", skills: "Skills", projects: "Projects", experience: "Experience", education: "Education", contact: "Contact", cv: "CV" },
    adminEyebrow: "/VISITORS", adminTitle: "Conversations", adminDescription: "Read chat messages, their context and answers. Pin anything you want to keep for more than three days.",
    search: "Search messages", all: "All", pinnedOnly: "Pinned", filter: "Filter", empty: "No matching conversations yet.", anonymous: "Visitor", pin: "Pin conversation", unpin: "Unpin conversation", pinMessage: "Pin message", unpinMessage: "Unpin message", pinned: "Pinned", remove: "Delete conversation", confirmRemove: "Permanently delete this conversation and its messages?", back: "Back to conversations", previous: "Previous", next: "Next", page: "Page", observed: "Browsing context", resolved: "Question topic", retention: "Unpinned messages expire after 72 hours. A pinned conversation retains all its messages.",
    adminStatus: { idle: "", success: "Changes saved.", disabled: "Conversations cannot be modified in this environment.", invalid: "Review the request.", conflict: "The conversation changed or expired. Refresh the page.", error: "Unable to complete the operation.", "cache-error": "Saved, but the view may take a moment to update." },
    scope: { person: "{name}'s background", projects: "Projects", site: "Site", clarify: "Clarification", out_of_scope: "Out of scope" }, schemaPending: "The chat migration has not been applied yet.",
  },
} as const satisfies Record<Locale, object>;
export type ChatCopy = (typeof chatCopy)[Locale];

// Copy with the owner's name filled in ({name} placeholders).
export function chatCopyFor<L extends Locale>(locale: L, name: string): (typeof chatCopy)[L] {
  return fillTemplates(chatCopy[locale], { name });
}
