"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useTheme } from "next-themes";
import { ContactForm } from "@/components/portfolio/contact-form";
import type { ContactDraft } from "@/lib/chat/actions";
import { LoaderCircleIcon, MessageCircleIcon, PlusIcon, SendIcon, XIcon, RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { chatCopyFor } from "@/i18n/chat";
import type { Locale } from "@/i18n/config";
import type { ChatInput, ChatSessionDto, ChatTurnDto } from "@/lib/chat/schemas";
import { useSiteChat } from "./site-chat-context";
import { chatCitations } from "@/lib/chat/citations";
import { withThemeTransition } from "@/lib/theme-transition";
import { usePresence } from "@/lib/use-presence";

export function ChatWidget({ locale, ownerName }: { locale: Locale; ownerName: string }) {
  const copy = useMemo(() => chatCopyFor(locale, ownerName), [locale, ownerName]);
  const chat = useSiteChat();
  const { setTheme } = useTheme();
  const [contact, setContact] = useState<{ id: string; draft: ContactDraft } | null>(null);
  const [session, setSession] = useState<ChatSessionDto | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [restart, setRestart] = useState(false);
  const [retryInput, setRetryInput] = useState<ChatInput | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const present = usePresence(chat.open, panel);
  const previouslyOpen = useRef(false);
  const inFlight = useRef(false);
  const generation = useRef(0);
  const lastRequest = useRef<string | null>(null);

  const load = useCallback(async (before?: string) => {
    const version = generation.current;
    try {
      const response = await fetch(`/api/chat/session${before ? `?before=${encodeURIComponent(before)}` : ""}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Unavailable");
      const data = await response.json() as ChatSessionDto;
      if (generation.current !== version) return;
      setSession((previous) => before && previous && previous.conversation?.id === data.conversation?.id
        ? { ...data, turns: [...data.turns, ...previous.turns.filter((turn) => !data.turns.some((item) => item.id === turn.id))] }
        : data);
      if (data.turns.some((turn) => turn.requestId === lastRequest.current && turn.status === "COMPLETE")) { setRetryInput(null); setError(""); }
    } catch { setError(copy.unavailable); }
  }, [copy.unavailable]);
  useEffect(() => {
    if (!chat.open) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [chat.open, load]);
  const waiting = session?.turns.some((turn) => turn.status === "PENDING") ?? false;
  useEffect(() => {
    if (!chat.open || !waiting || pending) return;
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [chat.open, waiting, pending, load]);
  useEffect(() => { if (chat.open) end.current?.scrollIntoView({ block: "nearest" }); }, [chat.open, session?.turns.length, pending]);
  useEffect(() => { if (!chat.open && previouslyOpen.current) trigger.current?.focus(); previouslyOpen.current = chat.open; }, [chat.open]);
  useEffect(() => {
    if (!chat.open || pending) return;
    const frame = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('textarea:not(:disabled), [data-chat-start], button')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [chat.open, chat.dock, pending, restart, session?.conversation?.id, session?.enabled]);

  async function start() {
    if (inFlight.current || !session?.enabled) return;
    inFlight.current = true; setPending(true); setError("");
    generation.current++;
    lastRequest.current = null;
    try {
      const response = await fetch("/api/chat/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accepted: true, locale, restart }) });
      if (!response.ok) { setError(response.status === 429 ? copy.rateLimit : copy.unavailable); return; }
      setSession(await response.json()); setRestart(false); setRetryInput(null); setDraft("");
    } catch { setError(copy.unavailable); }
    finally { inFlight.current = false; setPending(false); }
  }

  async function send(input: ChatInput) {
    if (inFlight.current) return;
    inFlight.current = true; setPending(true); setError(""); setRetryInput(input); setDraft("");
    lastRequest.current = input.requestId;
    try {
      const response = await fetch("/api/chat/messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(240_000) });
      const data = await response.json();
      if (response.ok) { setSession(data); setRetryInput(null); }
      else {
        setError(response.status === 429 ? copy.rateLimit : response.status === 401 ? copy.expired : data.status === "busy" ? copy.busy : data.status === "conflict" ? copy.changed : data.saved ? copy.savedError : copy.unavailable);
        if (data.status === "conflict") setRetryInput(null);
        if (!data.saved) setDraft(input.message);
        await load();
      }
    } catch { setError(copy.connectionError); await load(); }
    finally { inFlight.current = false; setPending(false); }
  }

  function retry(turn: ChatTurnDto) {
    const user = turn.messages.find((message) => message.role === "USER");
    if (!user) return;
    if (!session?.conversation) return;
    void send({ conversationId: session.conversation.id, requestId: turn.requestId, message: user.content, locale: turn.locale, context: turn.context });
  }
  const content = <div data-print-hidden id="chat" onKeyDown={(event) => { if (event.key === "Escape" && chat.open) { event.stopPropagation(); chat.setOpen(false); } }} className="fixed right-4 bottom-4 z-[70] print:hidden sm:right-6 sm:bottom-6">
    {present && <section ref={panel} role="region" aria-label={copy.title} inert={!chat.open} className={`${chat.open ? "panel-in" : "panel-out"} origin-bottom-right absolute right-0 bottom-20 flex h-[min(40rem,calc(100dvh-8rem))] w-[min(26rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background text-foreground shadow-2xl 2xl:w-[30rem]`}>
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-3">
        <div><h2 className="text-sm font-semibold">{copy.title}</h2><p className="text-xs text-muted-foreground">{copy.subtitle}</p></div>
        <div className="flex gap-1">
          {session?.conversation && <Button variant="ghost" size="icon-sm" aria-label={copy.newChat} disabled={pending || waiting} onClick={() => { setRestart(true); setError(""); }}><PlusIcon /></Button>}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
        {!session && !error && <p role="status" className="text-sm text-muted-foreground">{copy.loading}</p>}
        {session?.enabled === false && <p role="status" className="mb-4 rounded-xl border border-border p-3 text-sm leading-6 text-muted-foreground">{session.preview ? copy.preview : copy.unavailable}</p>}
        {(session?.enabled || session?.preview) && (!session.conversation || restart) && <div className="space-y-4">
          <p className="text-sm leading-6">{copy.welcome}</p><p className="rounded-xl bg-muted/50 p-3 text-sm leading-6 text-muted-foreground">{copy.notice}</p>
          {restart && <p className="text-xs text-muted-foreground">{copy.newChatHint}</p>}
          <div className="flex gap-2"><Button data-chat-start disabled={pending || !session.enabled} onClick={start}>{copy.start}</Button><Button variant="ghost" onClick={() => restart ? setRestart(false) : chat.setOpen(false)}>{copy.later}</Button></div>
          <p className="text-xs leading-5 text-muted-foreground">{copy.context}: {copy.sections[chat.location.section]}{chat.location.projectSlug && ` · ${chat.location.projectSlug}`}<br />{copy.contextHint}</p>
        </div>}
        {session?.conversation && !restart && <>
          {session.nextCursor && <Button size="sm" variant="ghost" onClick={() => void load(session.nextCursor!)}>{copy.older}</Button>}
          {!session.turns.length && <p className="text-sm leading-6 text-muted-foreground">{copy.welcome}</p>}
          <div role="log" aria-live="polite" aria-relevant="additions text" className="space-y-5">{session.turns.map((turn) => <div key={turn.id} className="space-y-3">{turn.messages.map((message) => <div key={message.id} className={message.role === "USER" ? "panel-in ml-7 rounded-2xl rounded-br-sm bg-foreground p-3 text-background" : "panel-in mr-3 rounded-2xl rounded-bl-sm bg-muted/50 p-3"}>
            <p className="mb-1 text-[0.65rem] font-semibold uppercase tracking-wide opacity-60">{message.role === "USER" ? copy.visitor : copy.assistant}</p>
            <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
            {message.sources.some((source) => source.action) && <div className="mt-3 flex flex-wrap gap-2">{message.sources.filter((source) => source.action).map((source) => {
              if (source.interaction?.kind === "chat") return <Button key={source.id} size="sm" variant="outline" disabled={pending || waiting} onClick={() => {
                if (source.interaction?.kind !== "chat") return;
                if (source.interaction.operation === "restart") { setRestart(true); setContact(null); }
                if (source.interaction.operation === "close") chat.setOpen(false);
                if (source.interaction.operation === "older" && session.nextCursor) void load(session.nextCursor);
              }}>{source.title}</Button>;
              if (source.interaction?.kind === "contact") return <Button key={source.id} size="sm" variant="outline" onClick={() => { if (source.interaction?.kind === "contact") setContact({ id: message.id, draft: source.interaction.draft }); }}>{source.title}</Button>;
              if (source.interaction?.kind === "theme") return <Button key={source.id} size="sm" variant="outline" onClick={() => { if (source.interaction?.kind === "theme") { const next = source.interaction.theme; withThemeTransition(() => setTheme(next)); } }}>{source.title}</Button>;
              const internal = ["cv", "project", "contact", "navigate", "language"].includes(source.action!);
              const href = internal ? `${new URL(source.url).pathname}${new URL(source.url).search}${new URL(source.url).hash}` : source.url;
              return <Link key={source.id} href={href} target={internal ? undefined : "_blank"} rel={internal ? undefined : "noreferrer"} onClick={(event) => {
                if (internal && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
                  chat.setOpen(false);
                  if (source.action === "project" && window.location.pathname === new URL(source.url).pathname) {
                    event.preventDefault(); window.history.pushState(null, "", href); window.dispatchEvent(new HashChangeEvent("hashchange"));
                  }
                }
              }} className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{source.title}</Link>;
            })}</div>}
            {chatCitations(message.sources).length > 0 && <ul aria-label={copy.sources} className="mt-2 flex flex-wrap gap-2 text-xs">{chatCitations(message.sources).map((source) => <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer" className="break-all underline underline-offset-4">{source.title}</a></li>)}</ul>}
          </div>)}
            {turn.status === "FAILED" && <Button variant="ghost" size="sm" disabled={pending || waiting} onClick={() => retry(turn)}><RotateCcwIcon />{copy.retry}</Button>}
          </div>)}</div>
          {contact && <div className="mt-4 space-y-2"><Button size="sm" variant="ghost" onClick={() => setContact(null)}>{copy.closeContact}</Button><ContactForm key={contact.id} locale={locale} copy={copy.contactForm} initialValues={contact.draft} embedded /></div>}
          {retryInput && !session.turns.some((turn) => turn.requestId === retryInput.requestId) && (pending || error) && <div className="ml-7 mt-4 rounded-2xl rounded-br-sm bg-foreground p-3 text-background"><p className="text-sm leading-6">{retryInput.message}</p></div>}
          {(pending || waiting) && <p role="status" className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircleIcon className="size-4 animate-spin" />{copy.sending}</p>}
        </>}
        {error && <p role="status" className="mt-4 rounded-lg border border-border p-3 text-sm text-muted-foreground">{error}</p>}
        {retryInput && error && !session?.turns.some((turn) => turn.requestId === retryInput.requestId) && <Button variant="ghost" size="sm" disabled={pending} onClick={() => void send(retryInput)}>{copy.retry}</Button>}
        <div ref={end} />
      </div>
      {session?.conversation && !restart && <footer className="shrink-0 border-t border-border p-3">
        <p className="mb-2 truncate text-[0.65rem] text-muted-foreground" title={copy.contextHint}>{copy.context}: {copy.sections[chat.location.section]}{chat.location.projectSlug && ` · ${chat.location.projectSlug}`}</p>
        <form onSubmit={(event) => { event.preventDefault(); if (draft.trim() && !pending && !waiting) void send({ conversationId: session.conversation!.id, requestId: crypto.randomUUID(), message: draft.trim(), locale, context: chat.location }); }} className="flex items-end gap-2">
          <label className="min-w-0 flex-1"><span className="sr-only">{copy.message}</span><textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            event.preventDefault();
            if (!event.repeat && draft.trim() && !pending && !waiting) event.currentTarget.form?.requestSubmit();
          }} rows={2} maxLength={1200} required disabled={pending || waiting} placeholder={copy.placeholder} className="block max-h-32 w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring" /></label>
          <Button type="submit" size="icon" aria-label={copy.send} disabled={pending || waiting || !draft.trim()}><SendIcon /></Button>
        </form>
      </footer>}
    </section>}
    <Button ref={trigger} type="button" aria-label={chat.open ? copy.close : copy.open} aria-expanded={chat.open} onClick={() => chat.setOpen(!chat.open)} className="grid size-14 place-items-center rounded-full border border-border shadow-xl transition-[background-color,scale,box-shadow] duration-300 ease-swift hover:scale-105 hover:shadow-2xl active:scale-95 sm:size-16"><MessageCircleIcon className={`col-start-1 row-start-1 size-7 transition-[opacity,rotate,scale] duration-300 ease-swift ${chat.open ? "scale-50 rotate-90 opacity-0" : ""}`} /><XIcon className={`col-start-1 row-start-1 size-7 transition-[opacity,rotate,scale] duration-300 ease-swift ${chat.open ? "" : "scale-50 -rotate-90 opacity-0"}`} /></Button>
  </div>;
  return chat.dock ? createPortal(content, chat.dock) : content;
}
