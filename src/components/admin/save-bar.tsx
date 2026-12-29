"use client";

import { LoaderCircleIcon, SaveIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { FormStatus, statusTone } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { saveBarCopy } from "@/i18n/admin/save-bar";

// Saving stays at hand in long forms: the bar sticks to the bottom of the window while
// its form is in view, says whether there are unsaved changes and shows the result.
export function SaveBar({ label, pendingLabel, pending, enabled = true, status, message }: { label: string; pendingLabel: string; pending: boolean; enabled?: boolean; status: string; message?: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);
  const [edited, setEdited] = useState(false);
  const [settled, setSettled] = useState({ pending, status });
  const copy = saveBarCopy[useParams<{ lang?: string }>()?.lang === "en" ? "en" : "es"];

  // A finished save clears the notice; a rejected one keeps it, because nothing was stored.
  if (settled.pending !== pending) {
    setSettled({ pending, status });
    if (!pending && (statusTone(status) === "success" || status === "cache-error")) setEdited(false);
  }

  useEffect(() => {
    const form = bar.current?.closest("form");
    if (!form) return;
    const onEdit = () => setEdited(true);
    form.addEventListener("input", onEdit);
    return () => form.removeEventListener("input", onEdit);
  }, []);

  useEffect(() => {
    if (!edited) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [edited]);

  return (
    <div ref={bar} className="sticky bottom-3 z-20 flex w-fit max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-card/95 p-2.5 shadow-lg shadow-black/5 backdrop-blur sm:bottom-4">
      <Button type="submit" size="lg" disabled={!enabled || pending} aria-busy={pending || undefined} className="px-4">
        {pending ? <LoaderCircleIcon className="animate-spin" /> : <SaveIcon />}
        {pending ? pendingLabel : label}
      </Button>
      {edited && !pending ? (
        <span className="flex items-center gap-2 pr-2 text-sm text-muted-foreground animate-in fade-in">
          <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
          {copy.unsaved}
        </span>
      ) : null}
      {message && !pending && !(edited && statusTone(status) === "success") ? <FormStatus tone={statusTone(status)} className="min-w-0 py-1.5">{message}</FormStatus> : null}
    </div>
  );
}
