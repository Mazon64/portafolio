// Placeholder with the shape of an admin page, so navigation answers at once and the
// content does not jump when it arrives.
export function AdminSkeleton({ header = true }: { header?: boolean }) {
  return (
    <div aria-hidden="true" className="animate-pulse space-y-6">
      {header ? (
        <div className="space-y-3 border-b border-border pb-6">
          <div className="h-3 w-24 rounded bg-muted" />
          <div className="h-9 w-72 max-w-full rounded-lg bg-muted" />
          <div className="h-4 w-96 max-w-full rounded bg-muted" />
        </div>
      ) : null}
      <div className="h-14 rounded-2xl bg-muted/70" />
      {[0, 1, 2].map((item) => <div key={item} className="h-32 rounded-2xl border border-border bg-muted/40" />)}
    </div>
  );
}
