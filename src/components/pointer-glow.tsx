"use client";

import { useEffect } from "react";

// One listener for every [data-glow] surface: it writes the pointer position as CSS
// variables and the stylesheet draws the light. Touch and reduced motion skip it.
export function PointerGlow() {
  useEffect(() => {
    const allowed = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let frame = 0;
    const move = (event: PointerEvent) => {
      if (!allowed.matches || !(event.target instanceof Element)) return;
      const surface = event.target.closest<HTMLElement>("[data-glow]");
      if (!surface) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = surface.getBoundingClientRect();
        surface.style.setProperty("--mx", `${event.clientX - box.left}px`);
        surface.style.setProperty("--my", `${event.clientY - box.top}px`);
      });
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(frame); document.removeEventListener("pointermove", move); };
  }, []);
  return null;
}
