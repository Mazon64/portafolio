import "server-only";

import { getSiteUrl } from "@/config/env";

export const stateCookie = "gmail_oauth_state";

export function redirectUri(request: Request) {
  const base = getSiteUrl() ?? new URL(request.url);
  return new URL("/api/integrations/google/callback", base).href;
}
