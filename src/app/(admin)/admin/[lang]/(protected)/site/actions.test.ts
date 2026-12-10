import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ tag: vi.fn(), admin: vi.fn(), save: vi.fn(), replace: vi.fn(), clear: vi.fn(), normalize: vi.fn() }));
vi.mock("next/cache", () => ({ updateTag: m.tag }));
vi.mock("@/lib/auth/authorization", () => ({ requireAdmin: m.admin }));
vi.mock("@/data/admin/site", () => ({
  saveSiteSettings: m.save,
  replaceSiteMedia: m.replace,
  clearSiteMedia: m.clear,
  SiteSettingsUnavailableError: class extends Error {},
}));
vi.mock("@/lib/site/media", () => ({
  normalizeSiteImage: m.normalize,
  SiteMediaError: class SiteMediaError extends Error {},
}));

import { SiteMediaError } from "@/lib/site/media";
import { removeSiteMediaAction, saveAppearanceAction, uploadSiteMediaAction } from "./actions";

const initial = { status: "idle" as const, updatedAt: null };

function appearance(overrides: Record<string, string> = {}) {
  const data = new FormData();
  const fields: Record<string, string> = {
    uiLocale: "es", updatedAt: "", brandName: "Ana López", initials: "al", showPhotoInHero: "on",
    esHeroEyebrow: "/INICIO", esHeroHeading: "Construyo productos", esMetaTitle: "Ana López", esMetaDescription: "Portafolio", esCvLanguages: "Español | Nativo\nInglés | B2",
    enHeroEyebrow: "/HOME", enHeroHeading: "I build products", enMetaTitle: "Ana López", enMetaDescription: "Portfolio", enCvLanguages: "",
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("appearance actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.admin.mockResolvedValue({});
    m.save.mockResolvedValue("2026-12-09T10:00:00.000Z");
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("saves normalized settings and refreshes the public site", async () => {
    await expect(saveAppearanceAction(initial, appearance())).resolves.toEqual({ status: "success", updatedAt: "2026-12-09T10:00:00.000Z" });
    expect(m.save).toHaveBeenCalledWith(expect.objectContaining({
      updatedAt: null, initials: "AL", showPhotoInHero: true, logoInvertDark: false,
      es: expect.objectContaining({ cvLanguages: [{ name: "Español", proficiency: "Nativo" }, { name: "Inglés", proficiency: "B2" }] }),
      en: expect.objectContaining({ cvLanguages: [] }),
    }));
    expect(m.tag).toHaveBeenCalledWith("portfolio");
  });

  it("keeps an empty site title so it follows the profile", async () => {
    expect((await saveAppearanceAction(initial, appearance({ esMetaTitle: "  ", enMetaTitle: "" }))).status).toBe("success");
    expect(m.save).toHaveBeenCalledWith(expect.objectContaining({
      es: expect.objectContaining({ metaTitle: "" }),
      en: expect.objectContaining({ metaTitle: "" }),
    }));
  });

  it("rejects invalid input, stale versions and disabled writes without side effects", async () => {
    const invalid = await saveAppearanceAction(initial, appearance({ initials: "ABCD", esHeroHeading: "" }));
    expect(invalid.status).toBe("invalid");
    expect(invalid.errors?.initials).toBeDefined();
    expect(invalid.errors?.esHeroHeading).toEqual(["Este campo es obligatorio."]);
    m.save.mockResolvedValue(null);
    expect((await saveAppearanceAction(initial, appearance({ updatedAt: "2026-12-01T00:00:00.000Z" }))).status).toBe("conflict");
    vi.stubEnv("CMS_WRITES_ENABLED", "false");
    expect((await saveAppearanceAction(initial, appearance())).status).toBe("disabled");
    expect(m.tag).not.toHaveBeenCalled();
  });

  it("requires an administrator before reading the form", async () => {
    m.admin.mockRejectedValue(new Error("Unauthorized"));
    expect((await saveAppearanceAction(initial, appearance())).status).toBe("error");
    expect((await uploadSiteMediaAction({ status: "idle" }, new FormData())).status).toBe("error");
    expect(m.save).not.toHaveBeenCalled();
  });

  it("uploads, validates and removes images by kind", async () => {
    const data = new FormData();
    data.set("kind", "hero");
    data.set("file", new Blob(["x"], { type: "image/png" }));
    m.normalize.mockResolvedValue({ mimeType: "image/webp" });
    expect(await uploadSiteMediaAction({ status: "idle" }, data)).toEqual({ status: "success" });
    expect(m.replace).toHaveBeenCalledWith("hero", { mimeType: "image/webp" });

    m.normalize.mockRejectedValue(new SiteMediaError("bad"));
    expect(await uploadSiteMediaAction({ status: "idle" }, data)).toEqual({ status: "invalid" });
    data.set("kind", "favicon");
    expect(await uploadSiteMediaAction({ status: "idle" }, data)).toEqual({ status: "invalid" });

    data.set("kind", "photo");
    expect(await removeSiteMediaAction({ status: "idle" }, data)).toEqual({ status: "removed" });
    expect(m.clear).toHaveBeenCalledWith("photo");
  });
});
