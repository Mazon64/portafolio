"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

import type { AdminCopy } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { useSlidingMarker } from "@/lib/use-sliding-marker";
import { cn } from "@/lib/utils";

type TabKey = keyof AdminCopy["jobs"]["tabs"];
const tabs: Array<{ key: TabKey; path: string }> = [
  { key: "opportunities", path: "" },
  { key: "applications", path: "/applications" },
  { key: "tasks", path: "/tasks" },
  { key: "assistant", path: "/assistant" },
  { key: "inbox", path: "/inbox" },
  { key: "search", path: "/search" },
];

export function JobsTabs({ locale, labels, counts }: { locale: Locale; labels: AdminCopy["jobs"]["tabs"]; counts: Partial<Record<TabKey, number>> }) {
  const pathname = usePathname();
  const base = `/admin/${locale}/jobs`;
  const { containerRef, markerRef } = useSlidingMarker<HTMLElement>(pathname);

  // Narrow screens show part of the tabs: bring the current one into view.
  useEffect(() => {
    const nav = containerRef.current;
    const tab = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && tab) nav.scrollTo({ left: tab.offsetLeft - 32 });
  }, [containerRef, pathname]);

  return (
    <nav ref={containerRef} aria-label={labels.opportunities} className="relative -mx-5 flex gap-1 overflow-x-auto border-b border-border px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <span ref={markerRef} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 border-b-2 border-foreground opacity-0 transition-[transform,width,opacity] duration-300 ease-(--ease-swift)" />
      {tabs.map((tab) => {
        const href = `${base}${tab.path}`;
        const active = tab.path === "" ? pathname === base || pathname.startsWith(`${base}/opportunities`) : pathname.startsWith(href);
        const count = counts[tab.key];
        return (
          <Link
            key={tab.key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-coarse:min-h-11",
              active ? "border-foreground text-foreground in-data-marker:border-transparent" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {labels[tab.key]}
            {count ? <span className="rounded-full bg-foreground px-1.5 font-mono text-[0.65rem] text-background">{count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
