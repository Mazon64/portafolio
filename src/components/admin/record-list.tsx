import { ChevronDownIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Badge, EmptyState } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

// Shared layout for the content collections (experience, education, skills):
// a "new" panel, an empty state and one collapsible card per record.

export function CreatePanel({ label, open, children }: { label: string; open: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group/create rounded-2xl border border-dashed border-border bg-card/40 transition-colors hover:border-foreground/30 open:border-solid open:bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-2xl px-5 py-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring font-medium [&::-webkit-details-marker]:hidden">
        <PlusIcon className="size-4 transition-transform duration-300 group-open/create:rotate-45" aria-hidden="true" />
        {label}
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  );
}

export function RecordEmpty({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return <EmptyState icon={icon} title={title} description={description} />;
}

export function RecordCard({ title, meta, flags, children, className }: { title: string; meta?: ReactNode; flags?: string[]; children: ReactNode; className?: string }) {
  return (
    <details className={cn("group/record rounded-2xl border border-border bg-card transition-colors hover:border-foreground/30 open:border-foreground/20", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-4 rounded-2xl px-5 py-4 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{title}</p>
          {meta ? <p className="mt-0.5 truncate text-sm text-muted-foreground">{meta}</p> : null}
        </div>
        {flags?.length ? <div className="flex flex-wrap justify-end gap-1.5">{flags.map((flag) => <Badge key={flag} tone="info">{flag}</Badge>)}</div> : null}
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform duration-300 group-open/record:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t border-border p-5">{children}</div>
    </details>
  );
}

export function monthLabel(value: string, locale: string) {
  if (!value) return "";
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year!, (month ?? 1) - 1, 1)));
}
