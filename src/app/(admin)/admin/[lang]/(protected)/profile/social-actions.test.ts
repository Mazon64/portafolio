import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ tag: vi.fn(), admin: vi.fn(), save: vi.fn(), remove: vi.fn() }));
vi.mock("next/cache", () => ({ updateTag: m.tag }));
vi.mock("@/lib/auth/authorization", () => ({ requireAdmin: m.admin }));
vi.mock("@/data/admin/social-links", () => ({ saveAdminSocialLink: m.save, deleteAdminSocialLink: m.remove }));

import { deleteSocialLinkAction, saveSocialLinkAction } from "./social-actions";

const id = "0d8f3a52-8d63-4c1e-9a2b-1f0c9a7e5b44";
const version = "2026-12-09T10:00:00.000Z";

function link(overrides: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ id: "", updatedAt: "", label: "GitHub", url: "https://github.com/ana", detail: "", iconKey: "", order: "2", showOnPortfolio: "on", ...overrides })) data.set(key, value);
  return data;
}

describe("social link actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.admin.mockResolvedValue({});
    m.save.mockResolvedValue({ id, updatedAt: version });
    m.remove.mockResolvedValue(true);
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("creates a link with an inferred icon and keeps the new version", async () => {
    await expect(saveSocialLinkAction({ status: "idle" }, link())).resolves.toEqual({ status: "success", id, updatedAt: version });
    expect(m.save).toHaveBeenCalledWith({ id: undefined, updatedAt: undefined, label: "GitHub", url: "https://github.com/ana", detail: null, iconKey: "github", order: 2, showOnPortfolio: true });
    expect(m.tag).toHaveBeenCalledWith("portfolio");
  });

  it.each<Record<string, string>>([
    { url: "javascript:alert(1)" },
    { url: "ftp://example.com" },
    { label: "" },
    { iconKey: "myspace" },
    { order: "-1" },
  ])("rejects unsafe or invalid input %o", async (overrides) => {
    expect((await saveSocialLinkAction({ status: "idle" }, link(overrides))).status).toBe("invalid");
    expect(m.save).not.toHaveBeenCalled();
  });

  it("reports conflicts and keeps the previous identity", async () => {
    m.save.mockResolvedValue(null);
    const state = await saveSocialLinkAction({ status: "idle", id, updatedAt: version }, link({ id, updatedAt: version, iconKey: "x", showOnPortfolio: "" }));
    expect(state).toEqual({ status: "conflict", id, updatedAt: version });
    expect(m.save).toHaveBeenCalledWith(expect.objectContaining({ iconKey: "x", showOnPortfolio: false }));
  });

  it("deletes only with a valid id and version, and never when writes are disabled", async () => {
    const data = new FormData();
    data.set("id", id);
    data.set("updatedAt", version);
    expect(await deleteSocialLinkAction({ status: "idle" }, data)).toEqual({ status: "deleted" });
    m.remove.mockResolvedValue(false);
    expect(await deleteSocialLinkAction({ status: "idle" }, data)).toEqual({ status: "conflict" });
    data.set("id", "nope");
    expect(await deleteSocialLinkAction({ status: "idle" }, data)).toEqual({ status: "error" });
    vi.stubEnv("CMS_WRITES_ENABLED", "false");
    expect(await deleteSocialLinkAction({ status: "idle" }, data)).toEqual({ status: "disabled" });
  });
});
