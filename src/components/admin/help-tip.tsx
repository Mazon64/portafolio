"use client";

import type { ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { CircleHelpIcon } from "lucide-react";
import { useParams } from "next/navigation";

import { cn } from "@/lib/utils";

const triggerLabel = {
  es: (topic: string) => `Cómo funciona: ${topic}`,
  en: (topic: string) => `How it works: ${topic}`,
};

// A string becomes paragraphs, one per line; consecutive "1. …" lines become a numbered list.
function formatHelp(text: string) {
  const blocks: Array<{ steps: string[] } | { paragraph: string }> = [];
  for (const line of text.split(/\n+/).map((value) => value.trim()).filter(Boolean)) {
    const step = /^\d+\.\s+(.*)$/.exec(line);
    const last = blocks.at(-1);
    if (step && last && "steps" in last) last.steps.push(step[1]);
    else blocks.push(step ? { steps: [step[1]] } : { paragraph: line });
  }
  return blocks.map((block, index) => "steps" in block
    ? <ol key={index} className="list-decimal space-y-1.5 pl-5 marker:text-muted-foreground">{block.steps.map((step, item) => <li key={item}>{step}</li>)}</ol>
    : <p key={index}>{block.paragraph}</p>);
}

// Keeps the page short: the explanation lives behind a "?" next to the title it belongs to.
export function HelpTip({ topic, children, className }: { topic: string; children: ReactNode; className?: string }) {
  const { lang } = useParams<{ lang?: string }>();
  const label = (lang === "en" ? triggerLabel.en : triggerLabel.es)(topic);
  const content = typeof children === "string" ? formatHelp(children) : children;
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={label}
        className={cn(
          "relative inline-flex size-6 shrink-0 items-center justify-center rounded-full align-middle text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none data-popup-open:bg-muted data-popup-open:text-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5",
          className,
        )}
      >
        <CircleHelpIcon aria-hidden className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={16} className="isolate z-50 outline-none">
          <Popover.Popup className="w-[min(22rem,calc(100vw-2rem))] origin-(--transform-origin) space-y-2 [overflow-wrap:anywhere] rounded-xl bg-popover p-4 text-sm leading-6 font-normal tracking-normal text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95">
            <Popover.Title className="sr-only">{topic}</Popover.Title>
            {content}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
