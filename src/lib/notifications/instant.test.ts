import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: { jobApplicationEvent: { findUnique: vi.fn() }, agentTask: { findUnique: vi.fn() }, jobApplication: { findUnique: vi.fn() } },
  alertMailer: vi.fn(),
  readSettings: vi.fn(),
  send: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => mocks.prisma }));
vi.mock("@/lib/platform/features", () => ({ alertMailer: mocks.alertMailer }));
vi.mock("@/data/notifications", () => ({ readNotificationSettings: mocks.readSettings }));
vi.mock("./deliver", () => ({ sendOwnerEmail: mocks.send }));
vi.mock("./site", () => ({
  emailSite: async () => ({ brandName: "Ada", initials: "A", url: null, domain: null, logoPngUrl: null }),
  adminUrl: (locale: string, path: string) => `https://site.example/admin/${locale}${path}`,
}));

import { defaultAlertPreferences } from "./preferences";
import { notifyAgentTask, notifyCvViewed, notifyDeliveryProblem } from "./instant";

const mailer = { apiKey: "re_test", from: "Portafolio <avisos@example.com>", to: "owner@example.com" };
const settings = { available: true, locale: "es", preferences: defaultAlertPreferences, minScore: 70, timeZone: "UTC", lastDigestAt: null, updatedAt: null };

describe("alerts sent right away", () => {
  beforeEach(() => {
    mocks.alertMailer.mockReset().mockResolvedValue(mailer);
    mocks.readSettings.mockReset().mockResolvedValue(settings);
    mocks.send.mockReset().mockResolvedValue("sent");
    mocks.prisma.jobApplicationEvent.findUnique.mockReset().mockResolvedValue({
      kind: "CV_VIEWED",
      data: { document: "CV ATS — Frontend", visitor: 2 },
      application: { id: "app-1", company: "Acme", role: "Frontend" },
    });
  });

  it("tells the owner who opened which document", async () => {
    expect(await notifyCvViewed("event-1")).toBe("sent");
    const [usedMailer, email] = mocks.send.mock.calls[0]!;
    expect(usedMailer).toBe(mailer);
    expect(email).toMatchObject({ kind: "cv_viewed", dedupeKey: "cv:event-1", subject: "Abrieron tu CV: Frontend · Acme" });
    expect(email.content.sections[0].items[0]).toEqual({ title: "CV ATS — Frontend", detail: "Visitante número 2" });
    expect(email.content.action.href).toBe("https://site.example/admin/es/jobs/applications/app-1");
  });

  it("respects the owner's choice and the module switch", async () => {
    mocks.readSettings.mockResolvedValueOnce({ ...settings, preferences: { ...defaultAlertPreferences, cv_viewed: "digest" } });
    expect(await notifyCvViewed("event-1")).toBeNull();
    mocks.alertMailer.mockResolvedValueOnce(null);
    expect(await notifyCvViewed("event-1")).toBeNull();
    mocks.readSettings.mockResolvedValueOnce({ ...settings, available: false });
    expect(await notifyCvViewed("event-1")).toBeNull();
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.prisma.jobApplicationEvent.findUnique).not.toHaveBeenCalled();
  });

  it("reports a finished task once per outcome", async () => {
    mocks.prisma.agentTask.findUnique.mockResolvedValue({ kind: "EVALUATE_OPPORTUNITY", status: "FAILED", summary: null, error: "La página pide iniciar sesión", opportunity: { company: "Acme", title: "Frontend" }, application: null });
    expect(await notifyAgentTask("task-1")).toBe("sent");
    expect(mocks.send.mock.calls[0]![1]).toMatchObject({ dedupeKey: "task:task-1:failed", subject: "Tu asistente no pudo terminar: Evaluar oferta · Frontend · Acme" });
    mocks.prisma.agentTask.findUnique.mockResolvedValue({ kind: "PREPARE_APPLICATION", status: "RUNNING", summary: null, error: null, opportunity: null, application: null });
    expect(await notifyAgentTask("task-1")).toBeNull();
  });

  it("reports a delivery problem with the address", async () => {
    mocks.prisma.jobApplication.findUnique.mockResolvedValue({ id: "app-1", company: "Acme", role: "Frontend" });
    await notifyDeliveryProblem({ eventKey: "msg_1", applicationId: "app-1", status: "bounced", to: "hr@acme.example" });
    expect(mocks.send.mock.calls[0]![1]).toMatchObject({ dedupeKey: "delivery:msg_1", subject: "Tu correo a hr@acme.example no se entregó" });
    expect(mocks.send.mock.calls[0]![1].content.sections[0].items[0].detail).toBe("hr@acme.example · Rebotó: la dirección no existe o no acepta correo");
  });
});
