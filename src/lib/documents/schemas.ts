import { z } from "zod";

const nullableHttpsUrl = z.union([z.null(), z.url().startsWith("https://")]);

const portfolioSchema = z.object({
  profile: z.object({
    fullName: z.string().min(1),
    email: z.string().nullable(),
    title: z.string().min(1),
    longBio: z.string().min(1),
    contactText: z.string(),
    socialLinks: z.array(
      z.object({
        slug: z.string().min(1),
        label: z.string().min(1),
        detail: z.string().nullable(),
        url: z.url().startsWith("https://"),
        iconKey: z.string().nullable(),
      }),
    ),
  }),
  experience: z.array(
    z.object({
      slug: z.string().min(1),
      company: z.string().min(1),
      startDate: z.iso.date(),
      endDate: z.iso.date().nullable(),
      role: z.string().min(1),
      description: z.string().min(1),
    }),
  ),
  education: z.array(
    z.object({
      slug: z.string().min(1),
      institution: z.string().min(1),
      startDate: z.iso.date(),
      endDate: z.iso.date().nullable(),
      degree: z.string().min(1),
    }),
  ),
  projects: z.array(
    z.object({
      slug: z.string().min(1),
      demoUrl: nullableHttpsUrl,
      repositoryUrl: nullableHttpsUrl,
      techStack: z.array(z.string().min(1)),
      status: z.enum(["planned", "inProgress", "paused", "completed", "archived"]),
      progressPct: z.number().int().min(0).max(100),
      lastTelemetryAt: z.iso.datetime().nullable(),
      name: z.string().min(1),
      summary: z.string().min(1),
      detailedInfo: z.string(),
    }),
  ),
  skillCategories: z.array(
    z.object({
      slug: z.string().min(1),
      presentation: z.enum(["iconTiles", "badges"]),
      title: z.string().min(1),
      description: z.string(),
      skills: z.array(
        z.object({
          slug: z.string().min(1),
          iconKey: z.string().nullable(),
          name: z.string().min(1),
        }),
      ),
    }),
  ),
});

export const publicCvArtifactSchema = z.object({
  type: z.literal("public_cv"),
  portfolio: portfolioSchema,
});

export const publicCvGenerationSchema = z.object({
  summary: z.string().min(80).max(2_500),
  experience: z.array(
    z.object({ slug: z.string().min(1), description: z.string().min(40).max(3_000) }),
  ),
  projects: z.array(
    z.object({ slug: z.string().min(1), summary: z.string().min(30).max(1_500) }),
  ),
});

const atsEntrySchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().min(1),
  period: z.string().min(1),
  bullets: z.array(z.string().min(1)).min(1).max(8),
});

export const atsArtifactSchema = z.object({
  type: z.literal("ats_cv"),
  locale: z.enum(["es", "en"]),
  name: z.string().min(1),
  headline: z.string().min(1),
  contact: z.array(z.string().min(1)),
  summary: z.string().min(50),
  skills: z.array(z.string().min(1)).min(1),
  experience: z.array(atsEntrySchema),
  education: z.array(atsEntrySchema.omit({ bullets: true }).extend({ bullets: z.array(z.string()) })),
  projects: z.array(atsEntrySchema),
});

export const atsGenerationSchema = z.object({
  headline: z.string().min(1).max(200),
  summary: z.string().min(50).max(2_500),
  skills: z.array(z.string().min(1).max(100)).min(1).max(30),
  experience: z.array(
    z.object({
      slug: z.string().min(1),
      bullets: z.array(z.string().min(20).max(500)).min(1).max(8),
    }),
  ),
  projects: z.array(
    z.object({
      slug: z.string().min(1),
      bullets: z.array(z.string().min(20).max(500)).min(1).max(6),
    }),
  ),
});

export const coverLetterArtifactSchema = z.object({
  type: z.literal("cover_letter"),
  locale: z.enum(["es", "en"]),
  subject: z.string().min(1),
  salutation: z.string().min(1),
  paragraphs: z.array(z.string().min(40)).min(3).max(6),
  closing: z.string().min(1),
  name: z.string().min(1),
});

export const coverLetterGenerationSchema = coverLetterArtifactSchema.omit({
  type: true,
  locale: true,
  name: true,
});

export type PublicCvArtifact = z.infer<typeof publicCvArtifactSchema>;
export type PublicCvGeneration = z.infer<typeof publicCvGenerationSchema>;
export type AtsArtifact = z.infer<typeof atsArtifactSchema>;
export type AtsGeneration = z.infer<typeof atsGenerationSchema>;
export type CoverLetterArtifact = z.infer<typeof coverLetterArtifactSchema>;
export type CoverLetterGeneration = z.infer<typeof coverLetterGenerationSchema>;

// Short message for a specific channel (LinkedIn or Instagram DM, WhatsApp,
// email body) and free-form documents for anything a posting asks for beyond a
// CV and a cover letter.
export const messageChannels = ["linkedin_dm", "instagram_dm", "whatsapp", "email", "other"] as const;
export type MessageChannel = (typeof messageChannels)[number];
export const messageLimits: Record<MessageChannel, number> = {
  linkedin_dm: 1_900,
  instagram_dm: 1_000,
  whatsapp: 1_500,
  email: 4_000,
  other: 3_000,
};

export const messageGenerationSchema = z.object({
  subject: z.string().trim().max(200),
  greeting: z.string().trim().max(200),
  body: z.string().trim().min(20).max(4_000),
  closing: z.string().trim().max(200),
});

export const messageArtifactSchema = messageGenerationSchema.extend({
  type: z.literal("message"),
  locale: z.enum(["es", "en"]),
  channel: z.enum(messageChannels),
  recipient: z.string().trim().max(200).nullable(),
  name: z.string().min(1),
});

export const customPurposes = ["motivation_letter", "screening_answers", "proposal", "one_pager", "availability", "other"] as const;
export type CustomPurpose = (typeof customPurposes)[number];

const customSectionSchema = z.object({
  heading: z.string().trim().max(200),
  paragraphs: z.array(z.string().trim().min(1).max(3_000)).max(8),
  bullets: z.array(z.string().trim().min(1).max(500)).max(12),
}).refine((section) => section.paragraphs.length + section.bullets.length > 0);

export const customGenerationSchema = z.object({
  title: z.string().trim().min(1).max(200),
  recipient: z.string().trim().max(200),
  sections: z.array(customSectionSchema).min(1).max(12),
});

export const customArtifactSchema = customGenerationSchema.extend({
  type: z.literal("custom"),
  locale: z.enum(["es", "en"]),
  purpose: z.enum(customPurposes),
  name: z.string().min(1),
});

export type MessageGeneration = z.infer<typeof messageGenerationSchema>;
export type MessageArtifact = z.infer<typeof messageArtifactSchema>;
export type CustomGeneration = z.infer<typeof customGenerationSchema>;
export type CustomArtifact = z.infer<typeof customArtifactSchema>;

// Plain text of a message, ready to paste into the channel.
export function messagePlainText(value: Pick<MessageArtifact, "greeting" | "body" | "closing" | "name">) {
  return [value.greeting, value.body, [value.closing, value.name].filter(Boolean).join("\n")].filter(Boolean).join("\n\n");
}
