import { createHmac } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const { configMock, recordMock, bouncedMock, notifyMock, laterMock } = vi.hoisted(() => ({
  configMock: vi.fn(),
  recordMock: vi.fn(),
  bouncedMock: vi.fn(),
  notifyMock: vi.fn(async () => "sent"),
  laterMock: vi.fn((task: () => Promise<unknown>) => void task()),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/platform/features", () => ({ resendWebhook: configMock }));
vi.mock("@/data/jobs", () => ({ recordEmailDelivery: recordMock }));
vi.mock("@/data/notifications", () => ({ markNotificationBounced: bouncedMock }));
vi.mock("@/lib/notifications/instant", () => ({ notifyDeliveryProblem: notifyMock }));
vi.mock("@/lib/notifications/later", () => ({ alertLater: laterMock }));

import { POST } from "./route";

const secret = `whsec_${Buffer.from("a-test-secret-of-enough-length!!").toString("base64")}`;

// Standard Webhooks signature, as Resend sends it: v1,base64(HMAC-SHA256(id.timestamp.body)).
function signed(event: unknown, id = "msg_1", key = secret) {
  const payload = JSON.stringify(event);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = `v1,${createHmac("sha256", Buffer.from(key.slice("whsec_".length), "base64")).update(`${id}.${timestamp}.${payload}`).digest("base64")}`;
  return new Request("https://site.example/api/webhooks/resend", {
    method: "POST",
    headers: { "content-type": "application/json", "svix-id": id, "svix-timestamp": timestamp, "svix-signature": signature },
    body: payload,
  });
}

const bounced = { type: "email.bounced", created_at: "2026-12-10T10:00:00Z", data: { email_id: "email-1", to: ["hr@company.example"], subject: "Postulación", bounce: { message: "Mailbox does not exist", type: "Permanent", subType: "General" } } };

describe("Resend webhook", () => {
  beforeEach(() => {
    configMock.mockReset().mockResolvedValue({ apiKey: "re_test", secret });
    recordMock.mockReset().mockResolvedValue({ applicationId: "app-1", duplicate: false });
    bouncedMock.mockReset().mockResolvedValue(false);
    notifyMock.mockClear();
  });

  it("is closed until a secret is saved", async () => {
    configMock.mockResolvedValueOnce(null);
    expect((await POST(signed(bounced))).status).toBe(503);
  });

  it("rejects unsigned or forged reports", async () => {
    const forged = signed(bounced, "msg_1", `whsec_${Buffer.from("another-secret-of-enough-length!").toString("base64")}`);
    expect((await POST(forged)).status).toBe(401);
    const unsigned = new Request("https://site.example/api/webhooks/resend", { method: "POST", body: JSON.stringify(bounced) });
    expect((await POST(unsigned)).status).toBe(401);
    expect(recordMock).not.toHaveBeenCalled();
  });

  it("adds a bounce to the application and alerts the owner once", async () => {
    const response = await POST(signed(bounced));
    expect(await response.json()).toEqual({ status: "recorded" });
    expect(recordMock).toHaveBeenCalledWith({ emailId: "email-1", webhookId: "msg_1", status: "bounced", to: "hr@company.example", reason: "Mailbox does not exist" });
    expect(notifyMock).toHaveBeenCalledWith({ eventKey: "msg_1", applicationId: "app-1", status: "bounced", to: "hr@company.example" });

    // Resend retries with the same id: recorded once, no second alert.
    recordMock.mockResolvedValueOnce({ applicationId: "app-1", duplicate: true });
    notifyMock.mockClear();
    await POST(signed(bounced));
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("records a delivery without alerting", async () => {
    await POST(signed({ ...bounced, type: "email.delivered", data: { email_id: "email-1", to: ["hr@company.example"], subject: "Postulación" } }));
    expect(recordMock).toHaveBeenCalledWith(expect.objectContaining({ status: "delivered" }));
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("marks a bounced alert to the owner and ignores everything else", async () => {
    recordMock.mockResolvedValue(null);
    bouncedMock.mockResolvedValueOnce(true);
    expect(await (await POST(signed(bounced))).json()).toEqual({ status: "recorded" });
    expect(bouncedMock).toHaveBeenCalledWith("email-1", "Mailbox does not exist");
    expect(await (await POST(signed({ ...bounced, type: "email.opened" }))).json()).toEqual({ status: "ignored" });
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("asks Resend to retry when the database fails", async () => {
    recordMock.mockRejectedValueOnce(new Error("db down"));
    expect((await POST(signed(bounced))).status).toBe(503);
  });
});
