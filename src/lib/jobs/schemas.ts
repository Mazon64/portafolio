import { z } from "zod";

import { jobPortals, jobWorkModes } from "./vocabulary";

// Client-safe schemas shared by extraction, the assistant, MCP and the admin forms.

export const requirementKinds = ["document", "question", "portfolio", "format", "deadline", "other"] as const;
export const requirementSchema = z.object({
  kind: z.enum(requirementKinds),
  text: z.string().trim().min(1).max(400),
});
export const requirementsSchema = z.array(requirementSchema).max(20);
export type JobRequirement = z.infer<typeof requirementSchema>;

export const applicationChannels = ["email", "portal", "direct_message", "referral", "other"] as const;
export type ApplicationChannelName = (typeof applicationChannels)[number];

export const applicationStatuses = ["preparing", "applied", "in_process", "offer", "hired", "rejected", "withdrawn"] as const;
export type ApplicationStatusName = (typeof applicationStatuses)[number];
export const activeApplicationStatuses: ApplicationStatusName[] = ["preparing", "applied", "in_process", "offer"];

export const opportunityStatuses = ["new", "saved", "dismissed", "applied"] as const;
export type OpportunityStatusName = (typeof opportunityStatuses)[number];

// Providers return "" for absent values (response schemas avoid null types).
const nullableText = (max: number) => z.string().trim().max(max).nullable().transform((value) => value || null);

// A posting as extracted from a page, pasted text, a screenshot or a message.
export const extractedPostingSchema = z.object({
  company: z.string().trim().max(120),
  title: z.string().trim().max(200),
  location: nullableText(200),
  workMode: z.enum(jobWorkModes),
  salaryText: nullableText(120),
  description: z.string().trim().max(20_000),
  deadline: nullableText(40),
  portal: z.enum(jobPortals),
  channel: z.enum(applicationChannels),
  contactName: nullableText(120),
  contactEmail: nullableText(200),
  contactHandle: nullableText(200),
  requirements: requirementsSchema,
});
export type ExtractedPosting = z.infer<typeof extractedPostingSchema>;

export const extractedPostingResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["company", "title", "location", "workMode", "salaryText", "description", "deadline", "portal", "channel", "contactName", "contactEmail", "contactHandle", "requirements"],
  properties: {
    company: { type: "string" },
    title: { type: "string" },
    location: { type: "string" },
    workMode: { type: "string", enum: [...jobWorkModes] },
    salaryText: { type: "string" },
    description: { type: "string" },
    deadline: { type: "string", description: "ISO date (YYYY-MM-DD) when the posting states one, otherwise empty" },
    portal: { type: "string", enum: [...jobPortals] },
    channel: { type: "string", enum: [...applicationChannels] },
    contactName: { type: "string" },
    contactEmail: { type: "string" },
    contactHandle: { type: "string", description: "Profile or handle to message, for direct-message postings, otherwise empty" },
    requirements: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "text"],
        properties: { kind: { type: "string", enum: [...requirementKinds] }, text: { type: "string" } },
      },
    },
  },
} as const;

export const extractionInstruction = (locale: "es" | "en") =>
  `Extract the job opening described by the supplied data (a web page, pasted text, a direct message or screenshots of a social media post). Copy the description faithfully as plain text, in its original language, keeping responsibilities and requirements and dropping navigation, cookie banners and unrelated content. Classify the work mode, the portal where it was published and the channel to apply (email when an address is given, direct_message when the post asks to write to a profile, portal for an application form). List every requirement the posting asks the applicant to provide or answer (documents, questions, portfolio, formats, deadlines). Write requirement texts in ${locale === "es" ? "Spanish" : "English"}. Use an empty string for company or title only when the data does not state them.`;
