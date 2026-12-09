// Client-safe constants for Settings → AI (no server imports).

// Tasks that can be routed to a provider. Embeddings for the project RAG stay on
// Gemini because the vector column is tied to its dimensions.
export const aiTasks = ["documents", "projects"] as const;
export type AiTask = (typeof aiTasks)[number];

export const aiEfforts = ["low", "medium", "high", "xhigh", "max"] as const;
export type AiEffort = (typeof aiEfforts)[number];
