const bar = "animate-pulse rounded-full bg-muted motion-reduce:animate-none";

// Same frame as the real page, so nothing jumps when the content arrives.
export function PortfolioSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label}>
      <section>
        <div className="mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-[96rem] flex-col justify-end px-5 pt-20 pb-28 sm:px-8 lg:px-12">
          <span className="sr-only" role="status">
            {label}
          </span>
          <div aria-hidden="true">
            <div className={`${bar} h-3 w-48`} />
            <div className={`${bar} mt-8 h-[clamp(3rem,7.6vw,7rem)] max-w-5xl rounded-3xl`} />
            <div className={`${bar} mt-8 h-7 w-64`} />
            <div className="mt-12 flex flex-col gap-8 border-t border-border pt-8 lg:flex-row lg:items-center lg:justify-between">
              <div className={`${bar} h-5 w-full max-w-md`} />
              <div className="flex gap-3">
                <div className={`${bar} h-12 w-40`} />
                <div className={`${bar} h-12 w-40`} />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
