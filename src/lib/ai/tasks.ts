// Client-safe constants for Settings → AI (no server imports).

// Tasks that can be routed to a provider. Embeddings for the project RAG stay on
// Gemini because the vector column is tied to its dimensions.
export const aiTasks = ["documents", "projects", "jobs", "assistant"] as const;
export type AiTask = (typeof aiTasks)[number];

// Single-call structured work. "jobs" covers posting extraction, fit scoring and
// email classification; "assistant" is the job assistant's conversation.
export type StructuredDomain = AiTask;

export const aiEfforts = ["low", "medium", "high", "xhigh", "max"] as const;
export type AiEffort = (typeof aiEfforts)[number];
