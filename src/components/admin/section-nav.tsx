"use client";

import { useEffect, useState } from "react";

import { useSlidingMarker } from "@/lib/use-sliding-marker";
import { cn } from "@/lib/utils";

// Index of a long page. It stays on top and shows which section is being read.
export function SectionNav({ label, items }: { label: string; items: Array<{ id: string; label: string }> }) {
  const [active, setActive] = useState<string | undefined>(items[0]?.id);
  const { containerRef, markerRef } = useSlidingMarker<HTMLUListElement>(active);

  useEffect(() => {
    const update = () => {
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const reached = items.filter(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= 160);
      setActive((atEnd ? items.at(-1) : reached.at(-1) ?? items[0])?.id);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [items]);

  // On narrow screens the list scrolls sideways to keep the current section visible.
  useEffect(() => {
    const list = containerRef.current;
    const link = list?.querySelector<HTMLElement>("[aria-current]");
    if (list && link) list.parentElement?.scrollTo({ left: link.offsetLeft - 24, behavior: "smooth" });
  }, [active, containerRef]);

  return (
    <nav aria-label={label} className="sticky top-16 z-30 -mx-5 overflow-x-auto border-b border-border/70 bg-background/90 px-5 backdrop-blur-xl [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:top-0 lg:mx-0 lg:px-0">
      <ul ref={containerRef} className="relative flex w-max gap-1 py-2">
        <span ref={markerRef} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 rounded-full bg-foreground opacity-0 transition-[transform,width,opacity] duration-300 ease-(--ease-swift)" />
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={item.id === active ? "location" : undefined}
              className={cn(
                "relative flex min-h-9 items-center rounded-full px-3 text-sm whitespace-nowrap transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11",
                item.id === active ? "bg-foreground text-background in-data-marker:bg-transparent" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
