"use client";

import { useEffect, useState, type RefObject } from "react";

// Keeps an element mounted until its closing animation ends. Without animations
// (reduced motion, print, tests) it unmounts right away.
export function usePresence(open: boolean, element: RefObject<HTMLElement | null>) {
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);

  useEffect(() => {
    if (open || !present) return;
    let cancelled = false;
    const running = element.current?.getAnimations?.() ?? [];
    void Promise.allSettled(running.map((animation) => animation.finished)).then(() => {
      if (!cancelled) setPresent(false);
    });
    return () => { cancelled = true; };
  }, [open, present, element]);

  return present;
}
