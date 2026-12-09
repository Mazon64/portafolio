import type { AppearanceField } from "./site-schema";

export type SiteActionStatus = "idle" | "success" | "invalid" | "disabled" | "conflict" | "cache-error" | "unavailable" | "error";

export type AppearanceFormState = {
  status: SiteActionStatus;
  errors?: Partial<Record<AppearanceField, string[]>>;
  updatedAt?: string | null;
};

export const initialAppearanceState: AppearanceFormState = { status: "idle" };

export type MediaActionState = {
  status: "idle" | "success" | "removed" | "invalid" | "disabled" | "unavailable" | "cache-error" | "error";
};

export const initialMediaState: MediaActionState = { status: "idle" };
