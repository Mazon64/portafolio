import "server-only";

import { after } from "next/server";

// Runs an alert once the response is out, so a slow email never delays a page or a
// tool call, and a failed one never breaks them. Outside a request (a script or a
// test) it simply runs in the background.
export function alertLater(task: () => Promise<unknown>) {
  const run = async () => {
    try {
      await task();
    } catch (error) {
      console.error("Alert failed", error instanceof Error ? error.name : "unknown");
    }
  };
  try {
    after(run);
  } catch {
    void run();
  }
}
