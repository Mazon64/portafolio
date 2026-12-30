import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { lastSentMock, getApplicationMock, createShareLinkMock, recordSentMock, addEventMock, sendMock } = vi.hoisted(() => ({
  lastSentMock: vi.fn(),
  getApplicationMock: vi.fn(),
  createShareLinkMock: vi.fn(),
  recordSentMock: vi.fn(),
  addEventMock: vi.fn(),
  sendMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/data/jobs", () => ({ getApplication: getApplicationMock, createShareLink: createShareLinkMock, lastEmailSentId: lastSentMock, recordApplicationSent: recordSentMock, addApplicationEvent: addEventMock }));
vi.mock("@/data/portfolio", () => ({ getCvContent: async () => ({ profile: { fullName: "Ada", email: "ada@example.com", socialLinks: [] } }) }));
vi.mock("@/data/site", () => ({ getSiteIdentity: async () => ({ siteUrl: "https://ada.example", domain: "ada.example" }) }));
vi.mock("resend", () => ({ Resend: class { emails = { send: sendMock }; } }));

import { sendApplicationEmail, type SendRequest } from "./send";

const request: SendRequest = {
  applicationId: "a1",
  expected: "2026-12-01T00:00:00.000Z",
  to: "jobs@acme.dev",
  subject: "Frontend",
  body: "Hola",
  artifactIds: ["d1"],
  sharing: { email: true, phone: false, portfolioUrl: true, socialLinks: false, linkExpiryDays: 30 },
  followUpDays: 7,
  requestKey: "key-1",
};
const application = (events: unknown[] = []) => ({ id: "a1", locale: "es", updatedAt: request.expected, events, artifacts: [{ id: "d1", title: "CV ATS" }] });

describe("application email", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("APPLICATION_FROM_EMAIL", "Ada <jobs@ada.example>");
    getApplicationMock.mockReset().mockResolvedValue(application());
    createShareLinkMock.mockReset().mockResolvedValue({ id: "l1", token: "tok" });
    recordSentMock.mockReset().mockResolvedValue("2026-12-02T00:00:00.000Z");
    addEventMock.mockReset();
    lastSentMock.mockReset().mockResolvedValue(null);
    sendMock.mockReset().mockResolvedValue({ data: { id: "msg_1" }, error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sends once with a private link and records exactly what was shared", async () => {
    await expect(sendApplicationEmail(request)).resolves.toBe("sent");
    const [payload, options] = sendMock.mock.calls[0]!;
    expect(payload).toMatchObject({ to: ["jobs@acme.dev"], subject: "Frontend", replyTo: "ada@example.com" });
    expect(payload.text).toContain("https://ada.example/es/cv/s/tok");
    expect(options.idempotencyKey).toMatch(/^application:/);
    expect(recordSentMock).toHaveBeenCalledWith("a1", expect.objectContaining({ snapshot: expect.objectContaining({ requestKey: "key-1", to: "jobs@acme.dev", documents: [{ title: "CV ATS", linkId: "l1", artifactId: "d1" }] }) }));
  });

  it("does not resend the same reviewed email", async () => {
    getApplicationMock.mockResolvedValue(application([{ kind: "email_sent", data: { requestKey: "key-1" } }]));
    await expect(sendApplicationEmail(request)).resolves.toBe("duplicate");
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("refuses stale edits, foreign documents and missing configuration", async () => {
    getApplicationMock.mockResolvedValue({ ...application(), updatedAt: "2026-12-03T00:00:00.000Z" });
    await expect(sendApplicationEmail(request)).resolves.toBe("conflict");
    getApplicationMock.mockResolvedValue(application());
    await expect(sendApplicationEmail({ ...request, artifactIds: ["other"] })).resolves.toBe("invalid-document");
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(sendApplicationEmail(request)).resolves.toBe("unconfigured");
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("reports provider failures without recording a send", async () => {
    sendMock.mockResolvedValue({ data: null, error: { name: "validation_error", statusCode: 422, message: "bad" } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(sendApplicationEmail(request)).resolves.toBe("failed");
    expect(recordSentMock).not.toHaveBeenCalled();
  });

  it("repeats an unanswered send with the same key, links and content", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    sendMock.mockResolvedValueOnce({ data: null, error: { name: "application_error", statusCode: null, message: "Unable to fetch data" } });
    await expect(sendApplicationEmail(request)).resolves.toBe("uncertain");
    // The page was reloaded: another form key, same reviewed email.
    await expect(sendApplicationEmail({ ...request, requestKey: "key-2" })).resolves.toBe("sent");
    const [first, second] = sendMock.mock.calls;
    expect(second![1].idempotencyKey).toBe(first![1].idempotencyKey);
    expect(second![0].text).toBe(first![0].text);
    expect(createShareLinkMock.mock.calls[1]).toEqual(createShareLinkMock.mock.calls[0]);
  });

  it("treats edited content or an email after a recorded one as a new send", async () => {
    await sendApplicationEmail(request);
    await sendApplicationEmail({ ...request, requestKey: "key-2", subject: "Backend" });
    lastSentMock.mockResolvedValue("event-1");
    await sendApplicationEmail({ ...request, requestKey: "key-3" });
    expect(new Set(sendMock.mock.calls.map(([, options]) => options.idempotencyKey)).size).toBe(3);
  });

  it("records one event when two submissions share a delivery", async () => {
    recordSentMock.mockResolvedValue(null);
    getApplicationMock.mockResolvedValueOnce(application()).mockResolvedValue(application([{ kind: "email_sent", data: { requestKey: "key-9", providerId: "msg_1" } }]));
    await expect(sendApplicationEmail(request)).resolves.toBe("duplicate");
    expect(addEventMock).not.toHaveBeenCalled();
  });

  it("does not attach archived documents", async () => {
    getApplicationMock.mockResolvedValue({ ...application(), artifacts: [{ id: "d1", title: "CV ATS", status: "archived" }] });
    await expect(sendApplicationEmail(request)).resolves.toBe("invalid-document");
    expect(sendMock).not.toHaveBeenCalled();
  });
});
