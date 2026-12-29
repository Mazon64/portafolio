"use client";

import { useEffect } from "react";

// Results after which a form may go back to its saved or empty values.
const finished = new Set(["idle", "success", "removed", "deleted", "queued", "existing", "created", "sent", "done", "fetch-error"]);

// React clears a form when its action ends, even if the action rejected the data. Forms
// spread this so a failed save never throws away what the owner typed.
export function keepValues(status: string) {
  return { "data-keep-values": finished.has(status) ? undefined : "" };
}

// One listener for every admin form. React updates the attribute before it resets.
export function KeepFormValues() {
  useEffect(() => {
    const onReset = (event: Event) => {
      if (event.target instanceof HTMLFormElement && event.target.dataset.keepValues !== undefined) event.preventDefault();
    };
    document.addEventListener("reset", onReset, true);
    return () => document.removeEventListener("reset", onReset, true);
  }, []);
  return null;
}
