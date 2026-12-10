import "server-only";
import { isCmsWriteEnabled } from "@/config/env";
import { geminiConfigured } from "@/lib/ai/providers";
import { platformFlag } from "@/lib/platform/settings";

export async function chatEnabled(): Promise<boolean> {
  return isCmsWriteEnabled() && (await platformFlag("CHAT_ENABLED")) && (await geminiConfigured());
}
