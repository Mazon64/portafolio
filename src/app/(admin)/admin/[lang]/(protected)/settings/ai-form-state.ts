export type AiSettingsState = {
  status: "idle" | "success" | "invalid" | "disabled" | "conflict" | "cache-error" | "unavailable" | "error";
  updatedAt: string | null;
};
