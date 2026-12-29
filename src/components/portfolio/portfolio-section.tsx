import type { ReactNode } from "react";

type PortfolioSectionProps = {
  id: string;
  copy: {
    number: string;
    title: string;
  };
  children: ReactNode;
  // "split" keeps the title in view beside text; "stacked" gives the content the full width.
  layout?: "stacked" | "split";
};

export function PortfolioSection({
  id,
  copy,
  children,
  layout = "stacked",
}: PortfolioSectionProps) {
  const split = layout === "split";
  return (
    <section id={id} className="scroll-mt-16 border-t border-border">
      <div
        className={`mx-auto w-full max-w-[96rem] px-5 py-20 sm:px-8 sm:py-28 lg:px-12 ${split ? "grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16" : ""}`}
      >
        <header className={`reveal ${split ? "lg:sticky lg:top-28 lg:self-start" : "mb-12"}`}>
          <span className="flex items-center gap-3 font-mono text-xs text-muted-foreground">
            /{copy.number}
            <span aria-hidden="true" className="h-px w-12 bg-border" />
          </span>
          <h2 className="mt-5 text-balance font-heading text-4xl font-semibold tracking-[-0.045em] sm:text-5xl lg:text-6xl">
            {copy.title}
          </h2>
        </header>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}
