"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { isMcpEnabled } from "@/lib/platform/features";
import { createAccessToken, revokeAccessToken } from "@/data/access-tokens";
import { requireAdmin } from "@/lib/auth/authorization";

export type TokenState = { status: "idle" | "created" | "invalid" | "disabled" | "error"; token?: string };

async function allowed() {
  try {
    await requireAdmin();
    return isMcpEnabled();
  } catch {
    return false;
  }
}

export async function createTokenAction(_state: TokenState, formData: FormData): Promise<TokenState> {
  if (!(await allowed())) return { status: "disabled" };
  const input = z.object({ name: z.string().trim().min(1).max(80), expiry: z.enum(["30", "90", "365", "never"]) }).safeParse({ name: formData.get("name"), expiry: formData.get("expiry") });
  if (!input.success) return { status: "invalid" };
  try {
    const token = await createAccessToken(input.data.name, input.data.expiry === "never" ? null : Number(input.data.expiry));
    revalidatePath("/admin/[lang]/settings", "page");
    return { status: "created", token };
  } catch (error) {
    console.error("Failed to create access token", error);
    return { status: "error" };
  }
}

export async function revokeTokenAction(formData: FormData) {
  try {
    await requireAdmin();
  } catch {
    return;
  }
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  await revokeAccessToken(id.data);
  revalidatePath("/admin/[lang]/settings", "page");
}
