"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import type { SkillCategoryDto } from "@/data/portfolio.types";

import { carouselStops, nearestStop } from "./carousel-stops";
import { SkillIcon } from "./skill-icons";

const EDGE = 2;

export function SkillsSection({
  categories,
  copy,
}: {
  categories: SkillCategoryDto[];
  copy: {
    label: string;
    previous: string;
    next: string;
  };
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; scrollLeft: number; lastX: number; lastTime: number; velocity: number } | null>(null);
  const [stops, setStops] = useState<number[]>([0]);
  const [active, setActive] = useState(0);
  const [free, setFree] = useState(false);
  const canScroll = stops.length > 1;
  const atStart = active === 0;
  const atEnd = active === stops.length - 1;

  const goTo = useCallback((left: number) => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    trackRef.current?.scrollTo({ left, behavior: reducedMotion ? "auto" : "smooth" });
  }, []);

  const move = (direction: -1 | 1) => {
    const target = stops[active + direction];
    if (target !== undefined) goTo(target);
  };

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let current = [0];

    const follow = () => {
      const max = track.scrollWidth - track.clientWidth;
      setActive(nearestStop(current, track.scrollLeft));
      track.style.setProperty("--fade-start", track.scrollLeft > EDGE ? "4rem" : "0px");
      track.style.setProperty("--fade-end", track.scrollLeft < max - EDGE ? "4rem" : "0px");
    };
    const measure = () => {
      const cards = Array.from(track.querySelectorAll<HTMLElement>("[data-skill-card]"));
      const max = track.scrollWidth - track.clientWidth;
      const inset = Number.parseFloat(getComputedStyle(track).paddingLeft) || 0;
      const next = carouselStops(cards.map((card) => card.offsetLeft - inset), max);
      if (next.join() !== current.join()) {
        current = next;
        setStops(next);
      }
      follow();
    };

    const settled = () => setFree(false);
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    track.querySelectorAll<HTMLElement>("[data-skill-card]").forEach((card) => observer.observe(card));
    track.addEventListener("scroll", follow, { passive: true });
    track.addEventListener("scrollend", settled);
    measure();
    return () => {
      observer.disconnect();
      track.removeEventListener("scroll", follow);
      track.removeEventListener("scrollend", settled);
    };
  }, [categories]);

  function release() {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag || !track) return;
    dragRef.current = null;
    // A quick flick reaches the next card even when it was dragged a short distance.
    const projected = track.scrollLeft + Math.max(-320, Math.min(320, -drag.velocity * 180));
    const target = stops[nearestStop(stops, projected)];
    if (Math.abs(target - track.scrollLeft) <= EDGE) setFree(false);
    else goTo(target);
  }

  return (
    <div role="region" aria-label={copy.label} className="reveal">
      <div
        ref={trackRef}
        tabIndex={canScroll ? 0 : -1}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }}
        onPointerDown={(event) => {
          // Touch keeps the native scroll, with its own inertia.
          if (!canScroll || event.button !== 0 || event.pointerType !== "mouse") return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setFree(true);
          dragRef.current = { startX: event.clientX, scrollLeft: event.currentTarget.scrollLeft, lastX: event.clientX, lastTime: performance.now(), velocity: 0 };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag) return;
          const now = performance.now();
          event.currentTarget.scrollLeft = drag.scrollLeft - (event.clientX - drag.startX);
          drag.velocity = (event.clientX - drag.lastX) / Math.max(1, now - drag.lastTime);
          drag.lastX = event.clientX;
          drag.lastTime = now;
        }}
        onPointerUp={release}
        onPointerCancel={release}
        style={{ "--cards": categories.length } as CSSProperties}
        className={`edge-fade relative -mx-5 grid grid-flow-col grid-rows-[auto_1fr] auto-cols-[max(min(82vw,24rem),calc((100%-(var(--cards)-1)*1.5rem)/var(--cards)))] gap-x-6 overflow-x-auto overscroll-x-contain px-5 py-1 [scrollbar-width:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12 [&::-webkit-scrollbar]:hidden ${canScroll ? `cursor-grab select-none active:cursor-grabbing ${free ? "snap-none" : "snap-x snap-mandatory scroll-px-5 sm:scroll-px-8 lg:scroll-px-12"}` : ""}`}
      >
        {categories.map((category) => (
          <article
            key={category.slug}
            data-skill-card
            data-glow
            className="glow row-span-2 grid snap-start rounded-3xl border border-border bg-card p-7 text-card-foreground transition-colors duration-300 [grid-template-rows:subgrid] [scroll-snap-stop:always] hover:border-foreground/25 sm:p-9"
          >
            <div>
              <h3 className="text-balance font-heading text-2xl font-semibold tracking-[-0.03em]">
                {category.title}
              </h3>
              <p className="mt-3 leading-7 text-muted-foreground">
                {category.description}
              </p>
            </div>

            {category.presentation === "iconTiles" ? (
              <ul className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] content-start gap-1 border-t border-border pt-7">
                {category.skills.map((skill) => (
                  <li
                    key={skill.slug}
                    className="group/skill flex min-w-0 flex-col items-center gap-3 rounded-2xl px-1 py-4 text-center transition-colors duration-300 hover:bg-foreground/5"
                  >
                    <span className="transition-transform duration-500 ease-swift group-hover/skill:-translate-y-1 group-hover/skill:scale-110">
                      <SkillIcon iconKey={skill.iconKey} />
                    </span>
                    <span className="text-sm leading-tight">{skill.name}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="mt-8 flex flex-wrap content-start gap-2.5 border-t border-border pt-7">
                {category.skills.map((skill) => (
                  <li
                    key={skill.slug}
                    className="inline-flex min-h-10 max-w-full items-center rounded-full border border-foreground/20 px-4 py-2 text-sm leading-5 transition-colors duration-300 hover:border-foreground/50 hover:bg-foreground/5"
                  >
                    {skill.name}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>

      {canScroll && (
        <div className="mt-6 flex items-center justify-between gap-6">
          <div className="-ml-2 flex items-center">
            {stops.map((stop, index) => (
              <button
                key={stop}
                type="button"
                aria-label={categories[index]?.title}
                aria-current={index === active || undefined}
                onClick={() => goTo(stop)}
                className="group/dot grid h-11 min-w-6 cursor-pointer place-items-center rounded-full px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={`block h-1.5 rounded-full transition-[width,background-color] duration-400 ease-swift ${index === active ? "w-8 bg-foreground" : "w-1.5 bg-foreground/30 group-hover/dot:bg-foreground/60"}`} />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Arrow label={copy.previous} inactive={atStart} onClick={() => move(-1)}><ChevronLeftIcon aria-hidden="true" className="size-5 transition-transform duration-300 ease-swift group-hover/arrow:-translate-x-0.5" /></Arrow>
            <Arrow label={copy.next} inactive={atEnd} onClick={() => move(1)}><ChevronRightIcon aria-hidden="true" className="size-5 transition-transform duration-300 ease-swift group-hover/arrow:translate-x-0.5" /></Arrow>
          </div>
        </div>
      )}
    </div>
  );
}

// At either end the arrow stays in place and dims: it keeps its position, says that
// there is nothing more that way, and does not drop the keyboard focus.
function Arrow({ label, inactive, onClick, children }: { label: string; inactive: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={inactive}
      onClick={onClick}
      className="group/arrow grid size-11 cursor-pointer place-items-center rounded-full border border-border bg-background text-foreground transition-[opacity,background-color,border-color,scale] duration-300 hover:border-foreground/40 hover:bg-muted active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:pointer-events-none aria-disabled:opacity-35"
    >
      {children}
    </button>
  );
}
