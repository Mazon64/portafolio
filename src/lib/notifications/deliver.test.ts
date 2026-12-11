import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendMock, claimMock, finishMock } = vi.hoisted(() => ({ sendMock: vi.fn(), claimMock: vi.fn(), finishMock: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("resend", () => ({ Resend: class { emails = { send: sendMock }; } }));
vi.mock("@/data/notifications", () => ({ claimNotification: claimMock, finishNotification: finishMock }));

import { sendOwnerEmail, type OwnerEmail } from "./deliver";

const mailer = { apiKey: "re_test", from: "Portafolio <avisos@example.com>", to: "owner@example.com" };
const email: OwnerEmail = {
  kind: "cv_viewed",
  dedupeKey: "cv:event-1",
  subject: "Abrieron tu CV:\r\nBcc: someone@example.com",
  content: {
    locale: "es",
    site: { brandName: "Ada", initials: "A", url: null, domain: null, logoPngUrl: null },
    marker: "/AVISO",
    title: "Abrieron tu CV",
    intro: "Alguien abrió tu enlace.",
    sections: [],
    settingsUrl: "https://portfolio.example/admin/es/settings#alerts",
  },
};

describe("sendOwnerEmail", () => {
  beforeEach(() => {
    sendMock.mockReset().mockResolvedValue({ data: { id: "email-1" }, error: null });
    claimMock.mockReset().mockResolvedValue(true);
    finishMock.mockReset().mockResolvedValue(undefined);
  });

  it("sends once to the owner and records the provider id", async () => {
    expect(await sendOwnerEmail(mailer, email)).toBe("sent");
    const [message, options] = sendMock.mock.calls[0]!;
    expect(message).toMatchObject({ from: mailer.from, to: [mailer.to], tags: [{ name: "category", value: "alert" }, { name: "kind", value: "cv_viewed" }] });
    // Header injection through a subject is not possible.
    expect(message.subject).toBe("Abrieron tu CV: Bcc: someone@example.com");
    expect(message.text).toContain("Abrieron tu CV");
    expect(options.idempotencyKey).toMatch(/^owner:[a-f0-9]{48}$/);
    expect(claimMock).toHaveBeenCalledWith("cv:event-1", "cv_viewed");
    expect(finishMock).toHaveBeenCalledWith("cv:event-1", { providerId: "email-1" });
  });

  it("does nothing when the same alert was already sent", async () => {
    claimMock.mockResolvedValueOnce(false);
    expect(await sendOwnerEmail(mailer, email)).toBe("duplicate");
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("records a refused or failed request so it can be retried", async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: { name: "validation_error", message: "domain not verified" } });
    expect(await sendOwnerEmail(mailer, email)).toBe("failed");
    expect(finishMock).toHaveBeenCalledWith("cv:event-1", { error: "validation_error: domain not verified" });
    sendMock.mockRejectedValueOnce(new Error("network"));
    expect(await sendOwnerEmail(mailer, email)).toBe("failed");
    expect(finishMock).toHaveBeenLastCalledWith("cv:event-1", { error: "request: network" });
  });
});
