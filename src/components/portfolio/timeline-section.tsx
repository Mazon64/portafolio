import type { Locale } from "@/i18n/config";
import { formatMonthYear, getPresentLabel } from "@/lib/format-date-range";

export type TimelineItem = {
  key: string;
  title: string;
  subtitle: string;
  description?: string;
  startDate: string;
  endDate: string | null;
};

export function TimelineSection({
  items,
  locale,
}: {
  items: TimelineItem[];
  locale: Locale;
}) {
  return (
    <ol className="space-y-14">
      {items.map((item, index) => (
        <li key={item.key} className="relative pl-9 sm:pl-12">
          <span aria-hidden="true" className={`absolute top-3 left-[5px] w-px bg-border ${index < items.length - 1 ? "-bottom-16" : "bottom-0"}`} />
          <span aria-hidden="true" className={`grow-y absolute top-3 left-[5px] w-px origin-top bg-foreground/60 ${index < items.length - 1 ? "-bottom-16" : "bottom-0"}`} />
          <span
            aria-hidden="true"
            className={`absolute top-1 left-0 size-[11px] rounded-full border-2 border-foreground ring-4 ring-background ${item.endDate ? "bg-background" : "bg-foreground"}`}
          />
          <div className="reveal">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">
              <time dateTime={item.startDate}>
                {formatMonthYear(item.startDate, locale)}
              </time>
              <span aria-hidden="true"> - </span>
              {item.endDate ? (
                <time dateTime={item.endDate}>
                  {formatMonthYear(item.endDate, locale)}
                </time>
              ) : (
                <span className="font-semibold text-foreground">{getPresentLabel(locale)}</span>
              )}
            </p>
            <h3 className="mt-4 text-balance font-heading text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
              {item.title}
            </h3>
            <p className="mt-2 font-medium text-muted-foreground">
              {item.subtitle}
            </p>
            {item.description && (
              <p className="mt-5 max-w-2xl text-pretty leading-7 text-muted-foreground">
                {item.description}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
