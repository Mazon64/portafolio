"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon, SendIcon } from "lucide-react";
import Script from "next/script";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import type { ContactDraft } from "@/lib/chat/actions";

type ContactFormCopy = {
  name: string;
  email: string;
  message: string;
  send: string;
  sending: string;
  success: string;
  error: string;
};

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      appearance: "interaction-only";
      size: "flexible";
      theme: "dark";
      callback: (token: string) => void;
      "error-callback": () => void;
      "expired-callback": () => void;
      "timeout-callback": () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function ContactForm({
  copy,
  locale,
  initialValues,
  embedded = false,
}: {
  copy: ContactFormCopy;
  locale: Locale;
  initialValues?: ContactDraft;
  embedded?: boolean;
}) {
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">(
    "idle",
  );
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<
    string | null | undefined
  >();
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string>(null);
  const submitting = useRef(false);
  const deliveryAttempt = useRef<{ payload: string; id: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    void fetch("/api/contact", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Contact configuration failed.");
        return (await response.json()) as { turnstileSiteKey?: unknown };
      })
      .then(({ turnstileSiteKey: siteKey }) => {
        setTurnstileSiteKey(
          typeof siteKey === "string" && siteKey ? siteKey : null,
        );
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setTurnstileSiteKey(null);
      });

    return () => controller.abort();
  }, []);

  useEffect(
    () => () => {
      const widgetId = turnstileWidgetIdRef.current;
      if (widgetId) {
        window.turnstile?.remove(widgetId);
        turnstileWidgetIdRef.current = null;
      }
    },
    [],
  );

  function renderTurnstile() {
    if (
      !turnstileSiteKey ||
      !turnstileContainerRef.current ||
      !window.turnstile ||
      turnstileWidgetIdRef.current
    ) {
      return;
    }

    turnstileWidgetIdRef.current = window.turnstile.render(
      turnstileContainerRef.current,
      {
        sitekey: turnstileSiteKey,
        action: "contact",
        appearance: "interaction-only",
        size: "flexible",
        theme: "dark",
        callback: setTurnstileToken,
        "error-callback": () => setTurnstileToken(""),
        "expired-callback": () => setTurnstileToken(""),
        "timeout-callback": () => setTurnstileToken(""),
      },
    );
  }

  function resetTurnstile() {
    setTurnstileToken("");
    const widgetId = turnstileWidgetIdRef.current;
    if (widgetId) window.turnstile?.reset(widgetId);
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = { name: data.get("name"), email: data.get("email"), message: data.get("message"), website: data.get("website"), locale };
    const serialized = JSON.stringify(payload);
    if (deliveryAttempt.current?.payload !== serialized) deliveryAttempt.current = { payload: serialized, id: crypto.randomUUID() };

    setStatus("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          requestId: deliveryAttempt.current.id,
          turnstileToken,
          locale,
        }),
      });

      if (!response.ok) throw new Error("Contact request failed.");
      form.reset();
      deliveryAttempt.current = null;
      setStatus("success");
    } catch {
      setStatus("error");
    } finally {
      submitting.current = false;
      resetTurnstile();
    }
  }

  const fieldClassName =
    "mt-2 w-full rounded-xl border border-background/25 bg-background/5 px-4 py-3 text-base text-background outline-none transition-[border-color,background-color,box-shadow] duration-300 placeholder:text-background/35 hover:border-background/45 focus:border-background/80 focus:bg-background/10 focus:ring-4 focus:ring-background/15";

  return (
    <form
      onSubmit={submitMessage}
      className={embedded ? "w-full rounded-xl bg-foreground p-4 text-left text-background" : "w-full rounded-3xl border border-background/15 bg-background/5 p-5 text-left sm:p-9"}
    >
      <fieldset disabled={status === "sending"}>
        <div className={embedded ? "grid gap-4" : "grid gap-5 sm:grid-cols-2"}>
          <label className="text-sm font-medium text-background/80">
            {copy.name}
            <input
              required
              name="name"
              defaultValue={initialValues?.name}
              type="text"
              autoComplete="name"
              minLength={2}
              maxLength={100}
              className={fieldClassName}
            />
          </label>
          <label className="text-sm font-medium text-background/80">
            {copy.email}
            <input
              required
              name="email"
              defaultValue={initialValues?.email}
              type="email"
              autoComplete="email"
              maxLength={254}
              className={fieldClassName}
            />
          </label>
        </div>

        <label className="mt-5 block text-sm font-medium text-background/80">
          {copy.message}
          <textarea
            required
            name="message"
            defaultValue={initialValues?.message}
            rows={embedded ? 4 : 6}
            minLength={10}
            maxLength={5000}
            className={`${fieldClassName} resize-y`}
          />
        </label>

        <label className="absolute -left-[9999px]" aria-hidden="true">
          Website
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>

        {turnstileSiteKey && (
          <div className="mx-auto mt-6 w-full max-w-80">
            <Script
              id="cloudflare-turnstile"
              src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
              strategy="afterInteractive"
              onReady={renderTurnstile}
            />
            <div ref={turnstileContainerRef} />
          </div>
        )}

        <div className={embedded ? "mt-5" : "mt-7"}>
          <Button
            type="submit"
            size="lg"
            disabled={
              !turnstileSiteKey ||
              (Boolean(turnstileSiteKey) && !turnstileToken)
            }
            className={`h-12 rounded-full bg-background px-7 text-foreground hover:bg-background/85 ${embedded ? "w-full" : "w-full sm:w-auto"}`}
          >
            {status === "sending" ? <LoaderCircleIcon className="animate-spin" aria-hidden="true" /> : <SendIcon aria-hidden="true" />}
            {status === "sending" ? copy.sending : copy.send}
          </Button>
        </div>
      </fieldset>
      <div aria-live="polite" className="mt-4 min-h-6 text-sm">
        {(status === "success" || status === "error") && (
          <p key={status} className="panel-in flex items-start gap-2 font-medium">
            {status === "success" ? <CircleCheckIcon className="mt-px size-5 shrink-0" aria-hidden="true" /> : <CircleAlertIcon className="mt-px size-5 shrink-0" aria-hidden="true" />}
            {status === "success" ? copy.success : copy.error}
          </p>
        )}
      </div>
    </form>
  );
}
