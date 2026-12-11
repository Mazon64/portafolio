import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { HelpTip } from "./help-tip";

// Shared building blocks so every admin module reads the same way.

export const fieldClassName =
  "mt-2 w-full rounded-xl border border-input bg-background px-4 py-3 text-base shadow-sm outline-none transition focus:border-ring focus:ring-3 focus:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-destructive/10 disabled:cursor-not-allowed disabled:opacity-60";

export function PageHeader({
  eyebrow,
  title,
  description,
  help,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  // Longer explanation, shown on demand behind a "?" next to the title.
  help?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-6 border-b border-border pb-8">
      <div className="max-w-3xl">
        <p className="font-mono text-xs tracking-[0.2em] text-muted-foreground">{eyebrow}</p>
        {/* The help button sits beside the heading, not inside it, so the heading's name stays the title. */}
        <div className="mt-3 flex items-start gap-2">
          <h1 className="text-4xl leading-[1.02] font-semibold tracking-[-0.045em] text-balance sm:text-5xl">{title}</h1>
          {help ? <HelpTip topic={title} className="mt-1.5 sm:mt-3">{help}</HelpTip> : null}
        </div>
        {description ? <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function SectionCard({
  id,
  title,
  description,
  help,
  actions,
  children,
  className,
}: {
  id?: string;
  title: string;
  description?: ReactNode;
  help?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cn("scroll-mt-24 rounded-2xl border border-border bg-card p-6 text-card-foreground sm:p-8", className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1">
            <h2 id={headingId} className="text-lg font-semibold tracking-[-0.02em]">{title}</h2>
            {help ? <HelpTip topic={title}>{help}</HelpTip> : null}
          </div>
          {description ? <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-12 text-center">
      {icon ? <div className="mb-4 text-muted-foreground [&_svg]:size-7">{icon}</div> : null}
      <p className="font-medium">{title}</p>
      {description ? <p className="mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

const toneClassName = {
  success: "border-emerald-700/20 bg-emerald-700/10 text-emerald-900 dark:text-emerald-200",
  warning: "border-amber-700/20 bg-amber-700/10 text-amber-900 dark:text-amber-200",
  error: "border-red-700/20 bg-red-700/10 text-red-900 dark:text-red-200",
  info: "border-border bg-muted/50 text-foreground",
} as const;

export type StatusTone = keyof typeof toneClassName;

// Status after an action. Success and partial success are polite; failures interrupt.
export function FormStatus({ tone, children, className }: { tone: StatusTone; children: ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border px-4 py-3 text-sm leading-6", toneClassName[tone], className)}>
      {children}
    </p>
  );
}

export function statusTone(status: string): StatusTone {
  if (status === "success" || status === "removed" || status === "deleted") return "success";
  if (status === "cache-error") return "warning";
  return "error";
}

export function Badge({ tone = "info", children }: { tone?: StatusTone; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[0.68rem] tracking-[0.06em] uppercase", toneClassName[tone])}>{children}</span>;
}
