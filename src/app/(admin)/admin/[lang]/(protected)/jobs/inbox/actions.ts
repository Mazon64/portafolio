"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { isGmailSyncEnabled, isJobSearchEnabled } from "@/lib/platform/features";
import { hasLocale, type Locale } from "@/i18n/config";
import { requireAdmin } from "@/lib/auth/authorization";
import { disconnectMailbox, resolveInboxMessage, syncMailbox, type SyncResult } from "@/lib/jobs/mailbox";

async function allowed() {
  try {
    await requireAdmin();
    return isJobSearchEnabled();
  } catch {
    return false;
  }
}

function refresh(formData: FormData) {
  const value = formData.get("lang");
  const locale: Locale = typeof value === "string" && hasLocale(value) ? value : "es";
  revalidatePath(`/admin/${locale}/jobs`, "layout");
  revalidatePath(`/admin/${locale}`);
}

export type SyncState = { status: "idle" | "disabled" | SyncResult["status"]; fetched?: number };

export async function syncMailboxAction(_state: SyncState, formData: FormData): Promise<SyncState> {
  if (!(await allowed()) || !(await isGmailSyncEnabled())) return { status: "disabled" };
  const result = await syncMailbox();
  refresh(formData);
  return result;
}

export async function disconnectMailboxAction(formData: FormData) {
  if (!(await allowed())) return;
  await disconnectMailbox();
  refresh(formData);
}

export async function resolveInboxAction(formData: FormData) {
  if (!(await allowed())) return;
  const input = z.object({ id: z.uuid(), decision: z.enum(["accept", "ignore"]), applicationId: z.union([z.literal(""), z.uuid()]) }).safeParse({ id: formData.get("id"), decision: formData.get("decision"), applicationId: formData.get("applicationId") ?? "" });
  if (!input.success) return;
  await resolveInboxMessage(input.data.id, input.data.decision, input.data.applicationId || null);
  refresh(formData);
}
