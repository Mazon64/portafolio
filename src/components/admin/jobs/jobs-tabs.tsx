"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { AdminCopy } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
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
  return (
    <nav aria-label={labels.opportunities} className="-mt-2 flex gap-1 overflow-x-auto border-b border-border">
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
              "-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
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
