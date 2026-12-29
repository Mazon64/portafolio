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

// Fit score as a ring: the length reads before the number does.
export function ScoreRing({ score, label }: { score: number | null | undefined; label: string }) {
  const scored = score !== null && score !== undefined;
  const color = !scored ? "" : score >= 75 ? "text-emerald-600 dark:text-emerald-400" : score >= 50 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground";
  return (
    <span className="relative grid size-12 shrink-0 place-items-center" title={scored ? undefined : label}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="24" cy="24" r="21" fill="none" strokeWidth="3" className="stroke-muted" />
        {scored ? <circle cx="24" cy="24" r="21" fill="none" strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray={`${score} 100`} stroke="currentColor" className={color} /> : null}
      </svg>
      <span className="font-mono text-sm font-semibold tabular-nums" aria-hidden={!scored}>{scored ? score : "–"}</span>
      {scored ? null : <span className="sr-only">{label}</span>}
    </span>
  );
}

export function ScoreBadge({ score, label }: { score: number | null | undefined; label: string }) {
  if (score === null || score === undefined) return <Badge>{label}</Badge>;
  return <Badge tone={scoreTone(score)}>{score}</Badge>;
}

export function Meta({ items }: { items: Array<ReactNode | null | false | undefined> }) {
  const visible = items.filter(Boolean);
  if (!visible.length) return null;
  return (
    <p className="overflow-hidden text-sm text-muted-foreground">
      {/* The dot goes before each item and the first of every line stays outside the box. */}
      <span className="-ml-4 flex flex-wrap gap-y-1">
        {visible.map((item, index) => (
          <span key={index} className="before:inline-block before:w-4 before:text-center before:content-['·']">{item}</span>
        ))}
      </span>
    </p>
  );
}

// The time of the current request, for overdue badges in server components.
export function requestTime() {
  return Date.now();
}
