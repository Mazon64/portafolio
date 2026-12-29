"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRightIcon, FileTextIcon, MenuIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { BrandLogo, type BrandIdentity } from "@/components/brand";
import type { Locale } from "@/i18n/config";

// Static markup has no layout to measure.
const useMeasureEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type SiteHeaderProps = {
  locale: Locale;
  brand: BrandIdentity;
  navigation: Array<{ href: string; label: string }>;
  labels: {
    menu: string;
    menuDescription: string;
    close: string;
    language: string;
    spanish: string;
    english: string;
    theme: string;
    system: string;
    light: string;
    dark: string;
  };
};

export function SiteHeader({
  locale,
  brand,
  navigation,
  labels,
}: SiteHeaderProps) {
  const pathname = usePathname();
  const portfolioPath = `/${locale}`;
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const cvItem = navigation.find((item) => item.href.endsWith("/cv"));
  const sectionNavigation = navigation.filter((item) => item !== cvItem);
  const preferenceLabels = {
    language: labels.language,
    spanish: labels.spanish,
    english: labels.english,
  };
  const themeLabels = {
    theme: labels.theme,
    system: labels.system,
    light: labels.light,
    dark: labels.dark,
  };

  useEffect(() => {
    const updateActiveSection = () => {
      const activationLine = 80;
      let activeSection: string | null = null;

      for (const item of navigation) {
        if (!item.href.startsWith("#")) continue;
        const section = document.getElementById(item.href.slice(1));
        if (!section) continue;

        const bounds = section.getBoundingClientRect();
        if (bounds.top <= activationLine && bounds.bottom > activationLine) {
          activeSection = item.href;
          break;
        }
      }

      setActiveHref(activeSection);
      setScrolled(window.scrollY > 8);
    };

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);

    return () => {
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
    };
  }, [navigation]);

  // One marker slides between links, so the change of section reads as movement.
  useMeasureEffect(() => {
    const nav = navRef.current;
    const marker = markerRef.current;
    if (!nav || !marker) return;
    const place = () => {
      const link = nav.querySelector<HTMLElement>('[data-section-link][aria-current]');
      marker.style.opacity = link ? "1" : "0";
      if (!link) return;
      marker.style.width = `${link.offsetWidth}px`;
      marker.style.transform = `translateX(${link.offsetLeft}px)`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [activeHref, pathname]);

  function resolvedHref(href: string) {
    return href.startsWith("#") && pathname !== portfolioPath
      ? `${portfolioPath}${href}`
      : href;
  }

  function isCurrent(href: string) {
    return href.startsWith("#") ? activeHref === href : pathname === href;
  }

  return (
    <header
      data-print-hidden
      data-scrolled={scrolled || undefined}
      className="sticky top-0 z-40 border-b border-transparent bg-background transition-[background-color,border-color] duration-300 data-scrolled:border-border/70 data-scrolled:bg-background/90 data-scrolled:backdrop-blur-xl"
    >
      <span aria-hidden="true" className="scroll-progress absolute inset-x-0 -bottom-px h-px origin-left bg-foreground/70" />
      <div className="mx-auto flex h-16 w-full max-w-[96rem] items-center gap-6 px-5 sm:px-8 lg:px-12">
        <a
          href={pathname === portfolioPath ? "#hero" : `${portfolioPath}#hero`}
          aria-label={brand.brandName}
          className="flex shrink-0 items-center gap-3 rounded-lg font-mono transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
        >
          <BrandLogo brand={brand} />
        </a>

        <nav ref={navRef} aria-label={labels.menu} className="relative ml-auto hidden items-center gap-1 xl:flex">
          <span
            ref={markerRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-0 -z-10 -mt-[1.125rem] h-9 rounded-full bg-muted opacity-0 transition-[transform,width,opacity] duration-400 ease-swift"
          />
          {sectionNavigation.map((item) => (
            <a
              key={item.href}
              data-section-link
              href={resolvedHref(item.href)}
              aria-current={
                isCurrent(item.href)
                  ? item.href.startsWith("#")
                    ? "location"
                    : "page"
                  : undefined
              }
              className={`inline-flex h-9 items-center rounded-full px-3.5 text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isCurrent(item.href) ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {item.label}
            </a>
          ))}
          {cvItem && (
            <a
              href={resolvedHref(cvItem.href)}
              aria-current={isCurrent(cvItem.href) ? "page" : undefined}
              className="group ml-2 inline-flex items-center gap-2 rounded-full border border-foreground/25 bg-background px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-foreground shadow-[0_1px_0_color-mix(in_oklch,var(--foreground)_18%,transparent)] transition-all hover:-translate-y-0.5 hover:border-foreground/50 hover:shadow-[0_4px_14px_color-mix(in_oklch,var(--foreground)_12%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid size-6 place-items-center rounded-full bg-foreground text-background">
                <FileTextIcon className="size-3.5" aria-hidden="true" />
              </span>
              {cvItem.label}
              <ArrowUpRightIcon
                className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </a>
          )}
        </nav>

        <div className="hidden items-center gap-1 border-l border-border pl-3 xl:flex">
          <LocaleSwitcher locale={locale} labels={preferenceLabels} />
          <ThemeSwitcher labels={themeLabels} />
        </div>

        <div className="ml-auto xl:hidden">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={labels.menu}
                  className="-mr-1 size-11 rounded-full [&_svg]:size-5"
                />
              }
            >
              <MenuIcon />
            </SheetTrigger>
            <SheetContent
              className="w-[min(88vw,24rem)] overflow-hidden"
              closeLabel={labels.close}
            >
              <SheetHeader className="shrink-0 border-b border-border px-6 py-5">
                <a href={`${portfolioPath}#hero`} onClick={() => setMenuOpen(false)} className="mb-4 w-fit" aria-label={brand.brandName}><BrandLogo brand={brand} /></a>
                <SheetTitle>{labels.menu}</SheetTitle>
                <SheetDescription>{labels.menuDescription}</SheetDescription>
              </SheetHeader>

              <nav aria-label={labels.menu} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
                {sectionNavigation.map((item, index) => (
                  <a
                    key={item.href}
                    href={resolvedHref(item.href)}
                    aria-current={
                      isCurrent(item.href)
                        ? item.href.startsWith("#")
                          ? "location"
                          : "page"
                        : undefined
                    }
                    onClick={() => setMenuOpen(false)}
                    style={{ "--i": index + 1 } as React.CSSProperties}
                    className={`enter group flex min-h-14 items-center gap-4 rounded-xl px-3 text-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${isCurrent(item.href) ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"}`}
                  >
                    <span
                      className={`font-mono text-xs ${isCurrent(item.href) ? "text-foreground" : "text-muted-foreground"}`}
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="transition-transform duration-300 ease-swift group-hover:translate-x-1">{item.label}</span>
                  </a>
                ))}
                {cvItem && (
                  <a
                    href={resolvedHref(cvItem.href)}
                    aria-current={isCurrent(cvItem.href) ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    style={{ "--i": sectionNavigation.length + 1 } as React.CSSProperties}
                    className="enter group my-5 flex items-center gap-3 rounded-2xl border border-foreground/20 bg-muted/35 p-3 text-sm font-semibold text-foreground transition-colors hover:border-foreground/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="grid size-10 place-items-center rounded-full bg-foreground text-background">
                      <FileTextIcon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="flex-1">{cvItem.label}</span>
                    <ArrowUpRightIcon
                      className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </a>
                )}
              </nav>

              <div className="flex shrink-0 items-center justify-between border-t border-border p-6">
                <LocaleSwitcher locale={locale} labels={preferenceLabels} />
                <ThemeSwitcher labels={themeLabels} />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
