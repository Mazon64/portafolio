import { afterEach, describe, expect, it, vi } from "vitest";

const { recordNotificationMock } = vi.hoisted(() => ({ recordNotificationMock: vi.fn(async () => undefined) }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({}) }));
vi.mock("@/data/notifications", () => ({ recordNotification: recordNotificationMock }));
vi.mock("@/data/site", () => ({
  getSiteIdentity: async () => ({ brandName: "Ada Lovelace", initials: "AL", siteUrl: "https://portfolio.example", domain: "portfolio.example", logo: null }),
}));

import { GET, POST } from "./route";

function contactRequest(
  body: Record<string, unknown>,
  identifier = "203.0.113.10",
  headers: Record<string, string> = {},
) {
  return new Request("http://localhost/api/contact", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost",
      "x-forwarded-for": identifier,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

const validMessage = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  message: "I would like to discuss a software project.",
  website: "",
  turnstileToken: "valid-turnstile-token",
  locale: "en",
};

function stubContactEnvironment() {
  vi.stubEnv("CONTACT_DELIVERY_ENABLED", "true");
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("CONTACT_FROM_EMAIL", "Portfolio <contact@example.com>");
  vi.stubEnv("CONTACT_TO_EMAIL", "owner@example.com");
  vi.stubEnv("TURNSTILE_SITE_KEY", "test-site-key");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "test-secret-key");
}

function successfulTurnstileResponse() {
  return new Response(
    JSON.stringify({
      success: true,
      hostname: "localhost",
      action: "contact",
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("contact route", () => {
  it("only exposes the Turnstile site key when contact is configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");

    expect(await (await GET()).json()).toEqual({
      turnstileSiteKey: null,
    });

    stubContactEnvironment();

    expect(await (await GET()).json()).toEqual({
      turnstileSiteKey: "test-site-key",
    });
  });

  it("does not call external services when delivery is disabled", async () => {
    stubContactEnvironment();
    vi.stubEnv("CONTACT_DELIVERY_ENABLED", "false");
    const externalRequest = vi.fn();
    vi.stubGlobal("fetch", externalRequest);

    expect(await (await GET()).json()).toEqual({ turnstileSiteKey: null });

    const response = await POST(
      contactRequest(validMessage, "203.0.113.14"),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
    expect(externalRequest).not.toHaveBeenCalled();
  });

  it("rejects invalid contact data", async () => {
    const response = await POST(contactRequest({ ...validMessage, email: "bad" }));

    expect(response.status).toBe(400);
  });

  it("rejects unsupported locales", async () => {
    const response = await POST(
      contactRequest({ ...validMessage, locale: "fr" }),
    );

    expect(response.status).toBe(400);
  });

  it("accepts honeypot submissions without delivering them", async () => {
    const response = await POST(
      contactRequest({ ...validMessage, website: "https://spam.example" }),
    );

    expect(response.status).toBe(202);
  });

  it("rejects submissions without a Turnstile token", async () => {
    stubContactEnvironment();

    const response = await POST(
      contactRequest({ ...validMessage, turnstileToken: "" }, "203.0.113.12"),
    );

    expect(response.status).toBe(400);
  });

  it("keeps the per-address limit when a client forges a proxy header", async () => {
    stubContactEnvironment();
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(successfulTurnstileResponse())
      .mockResolvedValueOnce(Response.json({ id: "message-id" })));

    const first = await POST(contactRequest(validMessage, "203.0.113.40", { "cf-connecting-ip": "198.51.100.1" }));
    const second = await POST(contactRequest(validMessage, "203.0.113.40", { "cf-connecting-ip": "198.51.100.2" }));

    expect(first.status).toBe(202);
    expect(second.status).toBe(429);
  });

  it("rejects submissions that fail Turnstile verification", async () => {
    stubContactEnvironment();
    const verification = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: false }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", verification);

    const response = await POST(contactRequest(validMessage, "203.0.113.13"));

    expect(response.status).toBe(400);
    expect(verification).toHaveBeenCalledTimes(1);
  });

  it("delivers a validated message through Resend", async () => {
    stubContactEnvironment();
    const delivery = vi
      .fn()
      .mockResolvedValueOnce(successfulTurnstileResponse())
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "email-id" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", delivery);

    const response = await POST(contactRequest(validMessage, "203.0.113.11"));

    expect(response.status).toBe(202);
    // The history keeps that a message arrived, never its content.
    expect(recordNotificationMock).toHaveBeenCalledWith(expect.stringMatching(/^contact:/), "contact", "email-id");
    expect(delivery).toHaveBeenCalledWith(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({ method: "POST" }),
    );
    expect(delivery).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
      }),
    );

    const resendRequest = delivery.mock.calls[1]?.[1] as RequestInit;
    const payload = JSON.parse(String(resendRequest.body)) as Record<
      string,
      unknown
    >;
    expect(payload).toMatchObject({
      reply_to: "ada@example.com",
      subject: "New portfolio message: Ada Lovelace",
      text: expect.stringContaining("Sent from the English version"),
    });
    expect(payload.html).toEqual(expect.stringContaining("Ada Lovelace"));
  });
});
