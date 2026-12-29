"use client";

import {
  ArrowUpRightIcon,
  BracesIcon,
  BriefcaseBusinessIcon,
  FilesIcon,
  FolderKanbanIcon,
  GraduationCapIcon,
  LayoutDashboardIcon,
  MenuIcon,
  MessagesSquareIcon,
  PaletteIcon,
  Settings2Icon,
  TargetIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { AuthButton } from "@/components/admin/auth-button";
import { KeepFormValues } from "@/components/admin/keep-form-values";
import { AdminLocaleLinks } from "@/components/admin/locale-links";
import { BrandMark, type BrandIdentity } from "@/components/brand";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { AdminCopy } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { useSlidingMarker } from "@/lib/use-sliding-marker";
import { cn } from "@/lib/utils";

type ShellLabels = Pick<AdminCopy, "brand" | "navigation" | "preferences">;
type NavigationKey = Exclude<keyof AdminCopy["navigation"], "groups" | "menu" | "menuDescription" | "close" | "skipToContent" | "viewSite" | "newTab" | "signOut">;
type NavigationItem = { key: NavigationKey; path: string; icon: LucideIcon };
type NavigationGroup = { key: keyof AdminCopy["navigation"]["groups"] | "home"; items: NavigationItem[] };

export const adminNavigation: NavigationGroup[] = [
  { key: "home", items: [{ key: "dashboard", path: "", icon: LayoutDashboardIcon }] },
  {
    key: "content",
    items: [
      { key: "profile", path: "/profile", icon: UserRoundIcon },
      { key: "experience", path: "/experience", icon: BriefcaseBusinessIcon },
      { key: "education", path: "/education", icon: GraduationCapIcon },
      { key: "skills", path: "/skills", icon: BracesIcon },
      { key: "projects", path: "/projects", icon: FolderKanbanIcon },
    ],
  },
  { key: "site", items: [{ key: "appearance", path: "/site", icon: PaletteIcon }] },
  {
    key: "career",
    items: [
      { key: "jobs", path: "/jobs", icon: TargetIcon },
      { key: "documents", path: "/documents", icon: FilesIcon },
    ],
  },
  { key: "visitors", items: [{ key: "conversations", path: "/conversations", icon: MessagesSquareIcon }] },
  { key: "system", items: [{ key: "settings", path: "/settings", icon: Settings2Icon }] },
];

export function AdminShell({
  locale,
  labels,
  brand,
  children,
}: {
  locale: Locale;
  labels: ShellLabels;
  brand: BrandIdentity;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const home = `/admin/${locale}`;

  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <a
        href="#admin-main"
        className="fixed top-3 left-3 z-50 -translate-y-20 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow-lg transition-transform focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {labels.navigation.skipToContent}
      </a>

      <KeepFormValues />

      <aside data-print-hidden className="sticky top-0 hidden h-svh flex-col border-r border-border/70 bg-muted/25 lg:flex">
        <SidebarBrand href={home} brand={brand} caption={labels.brand} />
        <SidebarNavigation locale={locale} labels={labels} />
        <SidebarFooter locale={locale} labels={labels} />
      </aside>

      <div className="min-w-0">
        <header data-print-hidden className="sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b border-border/70 bg-background/85 px-5 backdrop-blur-xl sm:px-8 lg:hidden">
          <Link href={home} className="flex min-w-0 items-center gap-3">
            <BrandMark brand={brand} className="size-8" />
            <span className="truncate text-sm font-semibold tracking-tight">{brand.brandName}</span>
          </Link>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger render={<Button variant="outline" size="icon" aria-label={labels.navigation.menu} className="-mr-1 size-11 rounded-full [&_svg]:size-5" />}>
              <MenuIcon />
            </SheetTrigger>
            <SheetContent className="w-[min(88vw,20rem)] gap-0 overflow-hidden p-0" closeLabel={labels.navigation.close}>
              <SheetHeader className="shrink-0 border-b border-border px-5 py-4">
                <SheetTitle>{labels.navigation.menu}</SheetTitle>
                <SheetDescription>{labels.navigation.menuDescription}</SheetDescription>
              </SheetHeader>
              <SidebarNavigation locale={locale} labels={labels} onNavigate={() => setMenuOpen(false)} />
              <SidebarFooter locale={locale} labels={labels} />
            </SheetContent>
          </Sheet>
        </header>

        <main id="admin-main" tabIndex={-1} className="mx-auto w-full max-w-7xl px-5 py-8 outline-none sm:px-8 lg:px-12 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}

function SidebarBrand({ href, brand, caption }: { href: string; brand: BrandIdentity; caption: string }) {
  return (
    <Link href={href} className="flex h-16 shrink-0 items-center gap-3 border-b border-border/70 px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <BrandMark brand={brand} className="size-8" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold tracking-tight">{brand.brandName}</span>
        <span className="block font-mono text-[0.65rem] tracking-[0.18em] text-muted-foreground uppercase">{caption}</span>
      </span>
    </Link>
  );
}

function SidebarNavigation({ locale, labels, onNavigate }: { locale: Locale; labels: ShellLabels; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { containerRef, markerRef } = useSlidingMarker<HTMLElement>(pathname);
  const home = `/admin/${locale}`;
  const isCurrent = (href: string) => pathname === href || (href !== home && pathname.startsWith(`${href}/`));

  return (
    <nav ref={containerRef} aria-label={labels.navigation.menu} className="relative min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-3 py-5">
      <span ref={markerRef} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 rounded-lg bg-foreground opacity-0 transition-[transform,height,opacity] duration-300 ease-(--ease-swift)" />
      {adminNavigation.map((group) => (
        <div key={group.key}>
          {group.key !== "home" && (
            <p className="px-3 pb-1.5 font-mono text-[0.65rem] tracking-[0.18em] text-muted-foreground uppercase">
              {labels.navigation.groups[group.key]}
            </p>
          )}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const href = `${home}${item.path}`;
              const current = isCurrent(href);
              const Icon = item.icon;
              return (
                <li key={item.key}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11",
                      current ? "bg-foreground font-medium text-background in-data-marker:bg-transparent" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {labels.navigation[item.key]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SidebarFooter({ locale, labels }: { locale: Locale; labels: ShellLabels }) {
  return (
    <div className="shrink-0 space-y-2 border-t border-border/70 p-3">
      <a
        href={`/${locale}`}
        target="_blank"
        rel="noreferrer"
        aria-label={`${labels.navigation.viewSite}. ${labels.navigation.newTab}`}
        className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        {labels.navigation.viewSite}
        <ArrowUpRightIcon className="size-4" aria-hidden="true" />
      </a>
      <div className="flex items-center justify-between gap-2 px-1">
        <AdminLocaleLinks locale={locale} labels={labels.preferences} />
        <div className="flex items-center gap-1">
          <ThemeSwitcher labels={labels.preferences} />
          <AuthButton mode="sign-out" callbackUrl={`/admin/${locale}/login`} label={labels.navigation.signOut} compact />
        </div>
      </div>
    </div>
  );
}
