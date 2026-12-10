import { z } from "zod";

import { socialIconKeys } from "@/lib/site/social";

export const socialLinkSchema = z.object({
  id: z.union([z.uuid(), z.literal("")]),
  updatedAt: z.union([z.iso.datetime(), z.literal("")]),
  label: z.string().trim().min(1).max(60),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((value) => {
      try {
        return ["https:", "http:", "mailto:"].includes(new URL(value).protocol);
      } catch {
        return false;
      }
    }),
  detail: z.string().trim().max(120),
  iconKey: z.union([z.enum(socialIconKeys), z.literal("")]),
  order: z.coerce.number().int().min(0).max(999),
  showOnPortfolio: z.boolean(),
});
