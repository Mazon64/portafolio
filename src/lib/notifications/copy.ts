import type { Locale } from "@/i18n/config";

// Text of the alert emails, in the language chosen in Settings → Alerts.

export const deliveryStatuses = ["delivered", "delayed", "bounced", "complained", "failed", "suppressed"] as const;
export type DeliveryStatus = (typeof deliveryStatuses)[number];
export const deliveryProblems: readonly DeliveryStatus[] = ["bounced", "complained", "failed", "suppressed"];

const es = {
  instantMarker: "/AVISO",
  digestMarker: "/RESUMEN",
  cvViewed: {
    subject: (who: string) => `Abrieron tu CV: ${who}`,
    title: "Abrieron tu CV",
    intro: (who: string) => `Alguien abrió el enlace privado que compartiste en tu postulación a ${who}.`,
    section: "Documento",
    visitor: (count: number) => (count <= 1 ? "Primera visita" : `Visitante número ${count}`),
    action: "Ver la postulación",
  },
  agentTask: {
    subject: { done: (what: string) => `Tu asistente terminó: ${what}`, failed: (what: string) => `Tu asistente no pudo terminar: ${what}` },
    title: { done: "Tarea terminada", failed: "Tarea sin terminar" },
    intro: {
      done: "Revisa lo que dejó tu asistente: los borradores esperan tu revisión y nada se envió.",
      failed: "Tu asistente se detuvo antes de terminar. Puedes reintentarla desde Tareas.",
    },
    kinds: { evaluate_opportunity: "Evaluar oferta", prepare_application: "Preparar postulación" },
    section: "Resultado",
    action: "Ver tareas",
  },
  delivery: {
    subject: (to: string) => `Tu correo a ${to} no se entregó`,
    title: "Correo sin entregar",
    intro: "Uno de tus correos de postulación tuvo un problema de entrega. Revisa la dirección o usa otro canal.",
    section: "Postulación",
    action: "Ver la postulación",
  },
  statuses: {
    delivered: "Entregado",
    delayed: "Entrega retrasada",
    bounced: "Rebotó: la dirección no existe o no acepta correo",
    complained: "El destinatario lo marcó como spam",
    failed: "No se pudo enviar",
    suppressed: "Resend no lo envió porque esa dirección rebotó antes",
  } satisfies Record<DeliveryStatus, string>,
  digest: {
    subject: (date: string) => `Tu resumen del portafolio · ${date}`,
    title: "Tu resumen",
    intro: (count: number) => (count === 1 ? "Hay 1 cosa para revisar desde el último resumen." : `Hay ${count} cosas para revisar desde el último resumen.`),
    manualIntro: (count: number) => (count === 1 ? "Hay 1 cosa de las últimas 24 horas." : `Hay ${count} cosas de las últimas 24 horas.`),
    sections: {
      new_matches: "Ofertas nuevas para ti",
      follow_ups: "Seguimientos para hoy",
      mailbox: "Correo importante",
      cv_viewed: "CV abiertos",
      agent_task: "Tareas del asistente",
      delivery_problem: "Problemas de entrega",
      system: "Necesita tu atención",
    },
    links: {
      new_matches: "Ver ofertas",
      follow_ups: "Ver postulaciones",
      mailbox: "Abrir Novedades",
      cv_viewed: "Ver postulaciones",
      agent_task: "Ver tareas",
      delivery_problem: "Ver postulaciones",
      system: "Abrir el panel",
    },
    score: (score: number) => `${score}/100`,
    dueSince: (date: string) => `Toca desde el ${date}`,
    taskDone: "Terminada",
    taskFailed: "Sin terminar",
    pending: "Por revisar",
    categories: {
      confirmation: "Confirmación",
      alert: "Alerta de empleo",
      recruiter: "Reclutador",
      interview: "Entrevista",
      rejection: "Respuesta negativa",
      offer: "Oferta",
      other: "Otro",
    } as Record<string, string>,
    system: {
      gmail: "Gmail pide volver a conectar tu cuenta.",
      sources: (count: number) => (count === 1 ? "1 fuente de ofertas falló en la última lectura." : `${count} fuentes de ofertas fallaron en la última lectura.`),
      sync: (count: number) => (count === 1 ? "1 proyecto no se pudo sincronizar con GitHub." : `${count} proyectos no se pudieron sincronizar con GitHub.`),
      tokens: (count: number) => (count === 1 ? "1 token de asistente caduca en los próximos 7 días." : `${count} tokens de asistente caducan en los próximos 7 días.`),
      runner: (count: number) => (count === 1 ? "1 tarea espera y el programa de tareas no está abierto en tu computadora." : `${count} tareas esperan y el programa de tareas no está abierto en tu computadora.`),
      ai: "No hay ningún proveedor de IA configurado: los documentos y los análisis no pueden generarse.",
    },
  },
  test: {
    alerts: {
      subject: "Prueba de tus avisos",
      title: "Avisos listos",
      intro: "Este es un correo de prueba. Si lo lees, tus avisos llegarán a esta bandeja desde este remitente.",
    },
    applications: {
      subject: "Prueba del remitente de postulaciones",
      title: "Remitente listo",
      intro: "Así ven los reclutadores el remitente de tus postulaciones. Esta prueba solo te llegó a ti.",
    },
    section: "Envío",
    from: "Remitente",
    to: "Destinatario",
  },
};

type AlertCopy = typeof es;

const en: AlertCopy = {
  instantMarker: "/ALERT",
  digestMarker: "/SUMMARY",
  cvViewed: {
    subject: (who) => `Your CV was opened: ${who}`,
    title: "Your CV was opened",
    intro: (who) => `Someone opened the private link you shared in your application to ${who}.`,
    section: "Document",
    visitor: (count) => (count <= 1 ? "First visit" : `Visitor number ${count}`),
    action: "Open the application",
  },
  agentTask: {
    subject: { done: (what) => `Your assistant finished: ${what}`, failed: (what) => `Your assistant could not finish: ${what}` },
    title: { done: "Task finished", failed: "Task not finished" },
    intro: {
      done: "Review what your assistant left: drafts wait for your review and nothing was sent.",
      failed: "Your assistant stopped before finishing. You can retry it from Tasks.",
    },
    kinds: { evaluate_opportunity: "Evaluate opening", prepare_application: "Prepare application" },
    section: "Result",
    action: "Open tasks",
  },
  delivery: {
    subject: (to) => `Your email to ${to} was not delivered`,
    title: "Email not delivered",
    intro: "One of your application emails had a delivery problem. Check the address or use another channel.",
    section: "Application",
    action: "Open the application",
  },
  statuses: {
    delivered: "Delivered",
    delayed: "Delivery delayed",
    bounced: "Bounced: the address does not exist or does not accept email",
    complained: "The recipient marked it as spam",
    failed: "Could not be sent",
    suppressed: "Resend did not send it because that address bounced before",
  },
  digest: {
    subject: (date) => `Your portfolio summary · ${date}`,
    title: "Your summary",
    intro: (count) => (count === 1 ? "There is 1 thing to review since the last summary." : `There are ${count} things to review since the last summary.`),
    manualIntro: (count) => (count === 1 ? "There is 1 thing from the last 24 hours." : `There are ${count} things from the last 24 hours.`),
    sections: {
      new_matches: "New openings for you",
      follow_ups: "Follow-ups for today",
      mailbox: "Important email",
      cv_viewed: "CVs opened",
      agent_task: "Assistant tasks",
      delivery_problem: "Delivery problems",
      system: "Needs your attention",
    },
    links: {
      new_matches: "See openings",
      follow_ups: "See applications",
      mailbox: "Open Inbox",
      cv_viewed: "See applications",
      agent_task: "Open tasks",
      delivery_problem: "See applications",
      system: "Open the panel",
    },
    score: (score) => `${score}/100`,
    dueSince: (date) => `Due since ${date}`,
    taskDone: "Finished",
    taskFailed: "Not finished",
    pending: "To review",
    categories: {
      confirmation: "Confirmation",
      alert: "Job alert",
      recruiter: "Recruiter",
      interview: "Interview",
      rejection: "Rejection",
      offer: "Offer",
      other: "Other",
    },
    system: {
      gmail: "Gmail asks you to connect your account again.",
      sources: (count) => (count === 1 ? "1 job source failed on its last read." : `${count} job sources failed on their last read.`),
      sync: (count) => (count === 1 ? "1 project could not sync with GitHub." : `${count} projects could not sync with GitHub.`),
      tokens: (count) => (count === 1 ? "1 assistant token expires in the next 7 days." : `${count} assistant tokens expire in the next 7 days.`),
      runner: (count) => (count === 1 ? "1 task is waiting and the task runner is not open on your computer." : `${count} tasks are waiting and the task runner is not open on your computer.`),
      ai: "No AI provider is configured: documents and analysis cannot be generated.",
    },
  },
  test: {
    alerts: {
      subject: "Testing your alerts",
      title: "Alerts ready",
      intro: "This is a test email. If you can read it, your alerts will reach this inbox from this sender.",
    },
    applications: {
      subject: "Testing your applications sender",
      title: "Sender ready",
      intro: "This is how recruiters see the sender of your applications. Only you received this test.",
    },
    section: "Delivery",
    from: "Sender",
    to: "Recipient",
  },
};

export const alertCopy: Record<Locale, AlertCopy> = { es, en };

export function formatAlertDate(value: Date, locale: Locale, timeZone: string) {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone }).format(value);
}
