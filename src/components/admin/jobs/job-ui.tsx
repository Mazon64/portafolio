import type { ReactNode } from "react";

import { Badge, type StatusTone } from "@/components/admin/ui";
import type { Locale } from "@/i18n/config";

export function formatDate(value: string | null | undefined, locale: Locale, withTime = false) {
  if (!value) return null;
  return new Intl.DateTimeFormat(locale, withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(new Date(value));
}

export function scoreTone(score: number): StatusTone {
  if (score >= 75) return "success";
  if (score >= 50) return "warning";
  return "info";
}

export function ScoreBadge({ score, label }: { score: number | null | undefined; label: string }) {
  if (score === null || score === undefined) return <Badge>{label}</Badge>;
  return <Badge tone={scoreTone(score)}>{score}</Badge>;
}

export function Meta({ items }: { items: Array<ReactNode | null | false | undefined> }) {
  const visible = items.filter(Boolean);
  if (!visible.length) return null;
  return (
    <p className="flex flex-wrap gap-x-2 gap-y-1 text-sm text-muted-foreground">
      {visible.map((item, index) => (
        <span key={index} className="after:ml-2 after:content-['·'] last:after:content-none">{item}</span>
      ))}
    </p>
  );
}

// The time of the current request, for overdue badges in server components.
export function requestTime() {
  return Date.now();
}
