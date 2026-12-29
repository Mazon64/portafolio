import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { HelpTip } from "./help-tip";

// Shared building blocks so every admin module reads the same way.

export const fieldClassName =
  "mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-base shadow-xs outline-none transition hover:border-foreground/25 focus:border-ring focus:ring-3 focus:ring-ring/20 sm:text-sm [&:not(select):read-only]:bg-muted/40 aria-invalid:border-destructive aria-invalid:ring-destructive/10 disabled:cursor-not-allowed disabled:opacity-60";

// Same height as a field, for the button that sits beside one.
export const fieldButtonClassName = "h-11.5 rounded-xl px-4 sm:h-10.5";

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="group flex w-fit items-center gap-2 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <ArrowLeftIcon className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
      {children}
    </Link>
  );
}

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
    <header className="flex flex-wrap items-end justify-between gap-5 border-b border-border pb-6">
      <div className="max-w-3xl">
        <p className="font-mono text-xs tracking-[0.2em] text-muted-foreground">{eyebrow}</p>
        {/* The help button sits beside the heading, not inside it, so the heading's name stays the title. */}
        <div className="mt-2 flex items-start gap-1.5">
          <h1 className="text-3xl leading-[1.08] font-semibold tracking-[-0.04em] text-balance sm:text-4xl">{title}</h1>
          {help ? <HelpTip topic={title} className="mt-1 sm:mt-2">{help}</HelpTip> : null}
        </div>
        {description ? <p className="mt-2 max-w-2xl text-base leading-7 text-muted-foreground">{description}</p> : null}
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
    <section id={id} aria-labelledby={headingId} className={cn("scroll-mt-32 rounded-2xl border border-border bg-card p-5 text-card-foreground sm:p-6 lg:scroll-mt-20", className)}>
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
      <div className="mt-5">{children}</div>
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
    <p role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border px-4 py-3 text-sm leading-6 animate-in fade-in slide-in-from-top-1", toneClassName[tone], className)}>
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
