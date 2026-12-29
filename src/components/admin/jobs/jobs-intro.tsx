"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// The detail pages have their own heading: the module title stays for screen readers
// and leaves the space to the opportunity or application.
export function JobsIntro({ children }: { children: ReactNode }) {
  const detail = /\/jobs\/(?:opportunities|applications)\/[^/]+$/.test(usePathname());
  return <div className={detail ? "sr-only" : undefined}>{children}</div>;
}
