import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { aiCredentials, aiProviders, providerReady } from "@/lib/ai/providers";
import { aiTaskSettingsSchema, defaultEffort, defaultModelFrom, readAiTaskSettings, type AiProvider, type AiTaskSettings } from "@/lib/ai/settings";
import { requireAdmin } from "@/lib/auth/authorization";
import { getPrisma } from "@/lib/prisma";

export type AdminAiSettings = {
  available: boolean;
  updatedAt: string | null;
  tasks: AiTaskSettings;
  providers: Array<{ provider: AiProvider; defaultModel: string }>;
  defaultEffort: string;
};

export class AiSettingsUnavailableError extends Error {}

const missingTable = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2021" || error.code === "P2022");

export async function getAdminAiSettings(): Promise<AdminAiSettings> {
  await requireAdmin();
  const credentials = await aiCredentials();
  const providers = aiProviders.filter((provider) => providerReady(provider, credentials)).map((provider) => ({ provider, defaultModel: defaultModelFrom(provider, credentials) }));
  try {
    const row = await getPrisma().aiSettings.findUnique({ where: { key: "main" }, select: { updatedAt: true } });
    return { available: true, updatedAt: row?.updatedAt.toISOString() ?? null, tasks: await readAiTaskSettings(), providers, defaultEffort };
  } catch (error) {
    if (missingTable(error)) return { available: false, updatedAt: null, tasks: {}, providers, defaultEffort };
    throw error;
  }
}

export async function saveAiSettings(tasks: AiTaskSettings, updatedAt: string | null): Promise<string | null> {
  await requireAdmin();
  const value = aiTaskSettingsSchema.parse(tasks) as Prisma.InputJsonValue;
  try {
    return await getPrisma().$transaction(async (tx) => {
      if (updatedAt) {
        const result = await tx.aiSettings.updateMany({ where: { key: "main", updatedAt: new Date(updatedAt) }, data: { tasks: value } });
        if (result.count !== 1) return null;
      } else {
        const existing = await tx.aiSettings.findUnique({ where: { key: "main" }, select: { key: true } });
        if (existing) return null;
        await tx.aiSettings.create({ data: { key: "main", tasks: value } });
      }
      const row = await tx.aiSettings.findUniqueOrThrow({ where: { key: "main" }, select: { updatedAt: true } });
      return row.updatedAt.toISOString();
    });
  } catch (error) {
    if (missingTable(error)) throw new AiSettingsUnavailableError();
    throw error;
  }
}
