"use server";

import { updateTag } from "next/cache";
import { z } from "zod";

import type { DeleteActionState } from "@/components/admin/delete-form";
import { isCmsWriteEnabled } from "@/config/env";
import { deleteAdminSocialLink, saveAdminSocialLink } from "@/data/admin/social-links";
import { requireAdmin } from "@/lib/auth/authorization";
import { inferSocialIcon } from "@/lib/site/social";
import { socialLinkSchema } from "./social-schema";

export type SocialLinkActionState = {
  status: "idle" | "success" | "invalid" | "disabled" | "conflict" | "cache-error" | "error";
  id?: string;
  updatedAt?: string;
};

function invalidate(): boolean {
  try {
    updateTag("portfolio");
    return true;
  } catch (error) {
    console.error("Social link saved, but cache invalidation failed", error);
    return false;
  }
}

export async function saveSocialLinkAction(state: SocialLinkActionState, formData: FormData): Promise<SocialLinkActionState> {
  const keep = { id: state.id, updatedAt: state.updatedAt };
  try {
    await requireAdmin();
  } catch {
    return { status: "error", ...keep };
  }
  if (!isCmsWriteEnabled()) return { status: "disabled", ...keep };
  const result = socialLinkSchema.safeParse({
    id: formData.get("id") ?? "",
    updatedAt: formData.get("updatedAt") ?? "",
    label: formData.get("label"),
    url: formData.get("url"),
    detail: formData.get("detail") ?? "",
    iconKey: formData.get("iconKey") ?? "",
    order: formData.get("order") ?? 0,
    showOnPortfolio: formData.get("showOnPortfolio") === "on",
  });
  if (!result.success) return { status: "invalid", ...keep };
  const value = result.data;
  try {
    const saved = await saveAdminSocialLink({
      id: value.id || undefined,
      updatedAt: value.updatedAt || undefined,
      label: value.label,
      url: value.url,
      detail: value.detail || null,
      iconKey: value.iconKey || inferSocialIcon(value.url),
      order: value.order,
      showOnPortfolio: value.showOnPortfolio,
    });
    if (!saved) return { status: "conflict", ...keep };
    return { status: invalidate() ? "success" : "cache-error", ...saved };
  } catch (error) {
    console.error("Failed to save a social link", error);
    return { status: "error", ...keep };
  }
}

export async function deleteSocialLinkAction(_state: DeleteActionState, formData: FormData): Promise<DeleteActionState> {
  try {
    await requireAdmin();
  } catch {
    return { status: "error" };
  }
  if (!isCmsWriteEnabled()) return { status: "disabled" };
  const id = String(formData.get("id") ?? "");
  const updatedAt = String(formData.get("updatedAt") ?? "");
  if (!z.uuid().safeParse(id).success || !z.iso.datetime().safeParse(updatedAt).success) return { status: "error" };
  try {
    if (!(await deleteAdminSocialLink(id, updatedAt))) return { status: "conflict" };
  } catch (error) {
    console.error("Failed to delete a social link", error);
    return { status: "error" };
  }
  return { status: invalidate() ? "deleted" : "cache-error" };
}
