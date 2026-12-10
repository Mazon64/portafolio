import type { PlatformKey } from "@/lib/platform/registry";

export type PlatformFormState = {
  status: "idle" | "success" | "invalid" | "disabled" | "no-key" | "unavailable" | "error";
  field?: PlatformKey;
};
