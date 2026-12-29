"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

// Static markup has no layout to measure.
const useMeasureEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// One marker slides to the link with `aria-current`, so a change of place reads as
// movement. The container gets `data-marker` once the marker is in charge; until then
// the current link can paint its own background.
export function useSlidingMarker<Container extends HTMLElement>(current: unknown, selector = "[aria-current]") {
  const containerRef = useRef<Container>(null);
  const markerRef = useRef<HTMLSpanElement>(null);

  useMeasureEffect(() => {
    const container = containerRef.current;
    const marker = markerRef.current;
    if (!container || !marker) return;
    const place = () => {
      const link = container.querySelector<HTMLElement>(selector);
      const first = marker.style.opacity !== "1";
      // It appears in place the first time; later it travels.
      marker.style.transition = first ? "none" : "";
      marker.style.opacity = link ? "1" : "0";
      if (link) {
        marker.style.width = `${link.offsetWidth}px`;
        marker.style.height = `${link.offsetHeight}px`;
        marker.style.transform = `translate(${link.offsetLeft}px, ${link.offsetTop}px)`;
      }
      if (first) {
        void marker.offsetWidth;
        marker.style.transition = "";
      }
      container.dataset.marker = "";
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(container);
    return () => observer.disconnect();
  }, [current, selector]);

  return { containerRef, markerRef };
}
