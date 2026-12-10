// Shared vocabulary of the job search module, independent of Prisma so it can be
// used by parsers, tests and client components alike.
export const jobPortals = ["linkedin", "indeed", "computrabajo", "greenhouse", "lever", "ashby", "instagram", "social", "referral", "company", "other"] as const;
export type JobPortalName = (typeof jobPortals)[number];

export const jobWorkModes = ["any", "remote", "hybrid", "onsite"] as const;
export type JobWorkModeName = (typeof jobWorkModes)[number];
