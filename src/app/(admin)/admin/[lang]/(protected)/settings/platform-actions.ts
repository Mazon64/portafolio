"use server";

import { revalidatePath } from "next/cache";

import { integrationKey, isCmsWriteEnabled } from "@/config/env";
import { requireAdmin } from "@/lib/auth/authorization";
import {
  fieldsOf,
  isSecretField,
  platformFields,
  platformGroups,
  PlatformSettingsUnavailableError,
  PlatformValueError,
  savePlatformSettings,
  type PlatformGroup,
  type PlatformKey,
} from "@/lib/platform/settings";
import type { PlatformFormState } from "./platform-form-state";

// Saves one Settings group. Module switches are stored explicitly; an empty secret
// keeps the stored one; an empty plain field (or "remove") falls back to its variable.
export async function savePlatformSettingsAction(_state: PlatformFormState, formData: FormData): Promise<PlatformFormState> {
  try {
    await requireAdmin();
  } catch {
    return { status: "error" };
  }
  if (!isCmsWriteEnabled()) return { status: "disabled" };
  const group = String(formData.get("group") ?? "") as PlatformGroup;
  if (!platformGroups.includes(group)) return { status: "invalid" };

  const set: Partial<Record<PlatformKey, string>> = {};
  const remove: PlatformKey[] = [];
  for (const key of fieldsOf(group)) {
    if (platformFields[key].format === "flag") {
      set[key] = formData.get(key) === "on" ? "true" : "false";
      continue;
    }
    if (formData.get(`${key}:clear`) === "on") {
      remove.push(key);
      continue;
    }
    const value = String(formData.get(key) ?? "").trim();
    if (value) set[key] = value;
    else if (!isSecretField(key)) remove.push(key);
  }
  if (Object.keys(set).some((key) => isSecretField(key as PlatformKey)) && !integrationKey()) return { status: "no-key" };

  try {
    await savePlatformSettings({ set, remove });
  } catch (error) {
    if (error instanceof PlatformValueError) return { status: "invalid", field: error.key };
    if (error instanceof PlatformSettingsUnavailableError) return { status: "unavailable" };
    // Only the error type: database errors can echo submitted values.
    console.error("Failed to save platform settings", error instanceof Error ? error.name : "unknown");
    return { status: "error" };
  }
  // Module switches change what every admin page shows.
  revalidatePath("/admin/[lang]", "layout");
  return { status: "success" };
}
