import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/en/profile" }));
vi.mock("@/components/admin/locale-links", () => ({ AdminLocaleLinks: () => <span>locale-selector</span> }));
vi.mock("@/components/admin/auth-button", () => ({ AuthButton: () => <button>sign-out</button> }));
vi.mock("@/components/theme-switcher", () => ({ ThemeSwitcher: () => <span>theme-selector</span> }));
vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SheetContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SheetDescription: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SheetHeader: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SheetTitle: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SheetTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { adminCopy } from "@/i18n/admin";
import { AdminShell, adminNavigation } from "./admin-shell";

const brand = { brandName: "Ada Lovelace", initials: "AL", logo: null };

describe("AdminShell", () => {
  it("groups every module and identifies the current destination", () => {
    const copy = adminCopy.en;
    const html = renderToStaticMarkup(
      <AdminShell locale="en" brand={brand} labels={{ brand: copy.brand, navigation: copy.navigation, preferences: copy.preferences }}>
        <p>content</p>
      </AdminShell>,
    );

    for (const group of ["Content", "Site", "Career", "Visitors", "System"]) expect(html).toContain(group);
    for (const path of ["/admin/en/site", "/admin/en/documents", "/admin/en/settings", "/admin/en/conversations"]) expect(html).toContain(`href="${path}"`);
    const currentLinks = [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>/g)].map(([tag]) => tag.match(/href="([^"]+)"/)?.[1]);
    expect(new Set(currentLinks)).toEqual(new Set(["/admin/en/profile"]));
    expect(html).toContain('id="admin-main"');
    expect(html).toContain("Skip to content");
    expect(html).toContain("View site. Opens in a new tab");
    expect(html).toContain("Ada Lovelace");
    expect(html).toContain(">AL<");
    expect(html).toContain("locale-selector");
    expect(html).toContain("theme-selector");
    expect(html).toContain("<p>content</p>");
  });

  it("labels every navigation entry in both languages", () => {
    for (const locale of ["es", "en"] as const) {
      for (const group of adminNavigation) {
        if (group.key !== "home") expect(adminCopy[locale].navigation.groups[group.key]).toBeTruthy();
        for (const item of group.items) expect(adminCopy[locale].navigation[item.key]).toBeTruthy();
      }
    }
  });
});
