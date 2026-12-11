import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {
    jobOpportunity: { findMany: vi.fn() },
    jobApplication: { findMany: vi.fn(), count: vi.fn() },
    mailboxMessage: { findMany: vi.fn() },
    jobApplicationEvent: { findMany: vi.fn() },
    agentTask: { findMany: vi.fn(), count: vi.fn() },
    agentRunner: { findFirst: vi.fn() },
    mailboxConnection: { findUnique: vi.fn() },
    jobSource: { count: vi.fn() },
    accessToken: { count: vi.fn() },
    projectSyncJob: { findMany: vi.fn() },
  },
  features: {
    alertMailer: vi.fn(),
    isDocumentGenerationEnabled: vi.fn(),
    isGmailSyncEnabled: vi.fn(),
    isJobSearchEnabled: vi.fn(),
    isMcpEnabled: vi.fn(),
  },
  readSettings: vi.fn(),
  markDigestSent: vi.fn(),
  send: vi.fn(),
  platformFlag: vi.fn(),
  anyAi: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => mocks.prisma }));
vi.mock("@/data/agent-tasks", () => ({ runnerOnlineMs: 120_000 }));
vi.mock("@/data/jobs", () => ({ isJobSchemaMissing: () => false }));
vi.mock("@/data/notifications", () => ({ readNotificationSettings: mocks.readSettings, markDigestSent: mocks.markDigestSent }));
vi.mock("@/lib/ai/providers", () => ({ anyAiProviderConfigured: mocks.anyAi }));
vi.mock("@/lib/platform/features", () => mocks.features);
vi.mock("@/lib/platform/settings", () => ({ platformFlag: mocks.platformFlag }));
vi.mock("./deliver", () => ({ sendOwnerEmail: mocks.send }));
vi.mock("./site", () => ({
  emailSite: async () => ({ brandName: "Ada", initials: "A", url: null, domain: null, logoPngUrl: null }),
  adminUrl: (locale: string, path: string) => `https://site.example/admin/${locale}${path}`,
}));

import { defaultAlertPreferences } from "./preferences";
import { buildDigest, sendDailyDigest } from "./digest";

const now = new Date("2026-12-11T14:00:00Z");
const since = new Date("2026-12-10T14:00:00Z");
const settings = { available: true, locale: "es" as const, preferences: defaultAlertPreferences, minScore: 70, timeZone: "America/Mexico_City", lastDigestAt: since.toISOString(), updatedAt: null };
const mailer = { apiKey: "re_test", from: "Portafolio <avisos@example.com>", to: "owner@example.com" };

function quiet() {
  const { prisma } = mocks;
  for (const model of Object.values(prisma)) for (const method of Object.values(model)) method.mockReset();
  prisma.jobOpportunity.findMany.mockResolvedValue([]);
  prisma.jobApplication.findMany.mockResolvedValue([]);
  prisma.jobApplication.count.mockResolvedValue(0);
  prisma.mailboxMessage.findMany.mockResolvedValue([]);
  prisma.jobApplicationEvent.findMany.mockResolvedValue([]);
  prisma.agentTask.findMany.mockResolvedValue([]);
  prisma.agentTask.count.mockResolvedValue(0);
  prisma.agentRunner.findFirst.mockResolvedValue(null);
  prisma.mailboxConnection.findUnique.mockResolvedValue({ status: "CONNECTED" });
  prisma.jobSource.count.mockResolvedValue(0);
  prisma.accessToken.count.mockResolvedValue(0);
  prisma.projectSyncJob.findMany.mockResolvedValue([]);
}

describe("daily summary", () => {
  beforeEach(() => {
    quiet();
    mocks.features.alertMailer.mockReset().mockResolvedValue(mailer);
    mocks.features.isJobSearchEnabled.mockReset().mockResolvedValue(true);
    mocks.features.isGmailSyncEnabled.mockReset().mockResolvedValue(true);
    mocks.features.isMcpEnabled.mockReset().mockResolvedValue(true);
    mocks.features.isDocumentGenerationEnabled.mockReset().mockResolvedValue(true);
    mocks.platformFlag.mockReset().mockResolvedValue(false);
    mocks.anyAi.mockReset().mockResolvedValue(true);
    mocks.readSettings.mockReset().mockResolvedValue(settings);
    mocks.markDigestSent.mockReset().mockResolvedValue(undefined);
    mocks.send.mockReset().mockResolvedValue("sent");
  });

  it("collects what happened, best openings first, and only important mail", async () => {
    mocks.prisma.jobOpportunity.findMany.mockResolvedValue([
      { id: "o1", company: "Acme", title: "Frontend", location: "Remoto", match: { score: 72 } },
      { id: "o2", company: "Globex", title: "Full stack", location: null, match: { score: 91 } },
    ]);
    mocks.prisma.mailboxMessage.findMany.mockResolvedValue([
      { subject: "Entrevista el lunes", status: "ACCEPTED", classification: { category: "interview", summary: "Te invitan a una entrevista." } },
      { subject: "Nuevas vacantes", status: "ACCEPTED", classification: { category: "alert", summary: "3 vacantes" } },
      { subject: "¿Es tuyo?", status: "PENDING", classification: null },
    ]);
    mocks.prisma.jobApplicationEvent.findMany.mockImplementation(async ({ where }: { where: { kind: string } }) =>
      where.kind === "EMAIL_DELIVERY"
        ? [
            { data: { status: "bounced", to: "hr@acme.example" }, application: { id: "a1", company: "Acme", role: "Frontend" } },
            { data: { status: "delivered", to: "hr@globex.example" }, application: { id: "a2", company: "Globex", role: "Full stack" } },
          ]
        : [],
    );
    mocks.prisma.agentTask.count.mockResolvedValue(2);

    const sections = await buildDigest({ since, now, settings: { ...settings, preferences: { ...defaultAlertPreferences, delivery_problem: "digest" } } });
    const byType = Object.fromEntries(sections.map((section) => [section.type, section]));

    expect(byType.new_matches!.items.map((item) => item.title)).toEqual(["Full stack · Globex", "Frontend · Acme"]);
    expect(byType.new_matches!.items[0]!.detail).toBe("91/100");
    expect(byType.mailbox!.items.map((item) => item.title)).toEqual(["Entrevista el lunes", "¿Es tuyo?"]);
    expect(byType.delivery_problem!.count).toBe(1);
    expect(byType.system!.items.map((item) => item.title)).toEqual(["2 tareas esperan y el programa de tareas no está abierto en tu computadora."]);
    // "Right away" alerts are not repeated in the summary.
    expect(byType.cv_viewed).toBeUndefined();
    // The query only looks at openings above the owner's minimum score.
    expect(mocks.prisma.jobOpportunity.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ match: { path: ["score"], gte: 70 }, createdAt: { gt: since } }) }));
  });

  it("leaves job sections out when the job search is off", async () => {
    mocks.features.isJobSearchEnabled.mockResolvedValue(false);
    mocks.features.isGmailSyncEnabled.mockResolvedValue(false);
    mocks.features.isMcpEnabled.mockResolvedValue(false);
    mocks.platformFlag.mockResolvedValue(true);
    mocks.prisma.projectSyncJob.findMany.mockResolvedValue([{ status: "FAILED" }, { status: "SUCCEEDED" }]);
    const sections = await buildDigest({ since, now, settings });
    expect(sections.map((section) => section.type)).toEqual(["system"]);
    expect(sections[0]!.items[0]!.title).toBe("1 proyecto no se pudo sincronizar con GitHub.");
    // Each problem links to where it is fixed; the section has no link of its own.
    expect(sections[0]!.link).toBeUndefined();
    expect(mocks.prisma.jobOpportunity.findMany).not.toHaveBeenCalled();
  });

  it("sends nothing without news, but moves the window", async () => {
    expect(await sendDailyDigest({ now })).toEqual({ status: "empty", items: 0 });
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.markDigestSent).toHaveBeenCalledWith(now);
  });

  it("sends one summary a day and remembers it", async () => {
    mocks.prisma.jobApplication.findMany.mockResolvedValue([{ id: "a1", company: "Acme", role: "Frontend", nextFollowUpAt: new Date("2026-12-09T18:00:00Z") }]);
    mocks.prisma.jobApplication.count.mockResolvedValue(1);
    expect(await sendDailyDigest({ now })).toEqual({ status: "sent", items: 1 });
    const [, email] = mocks.send.mock.calls[0]!;
    expect(email).toMatchObject({ kind: "digest", dedupeKey: "digest:2026-12-11", subject: "Tu resumen del portafolio · 11 dic" });
    expect(email.content.sections[0].items[0]).toMatchObject({ title: "Frontend · Acme", detail: "Toca desde el 9 dic", href: "https://site.example/admin/es/jobs/applications/a1" });
    expect(mocks.markDigestSent).toHaveBeenCalledWith(now);
  });

  it("sends on demand for the last 24 hours without moving the window", async () => {
    mocks.readSettings.mockResolvedValue({ ...settings, lastDigestAt: "2026-12-11T13:00:00Z" });
    mocks.prisma.jobOpportunity.findMany.mockResolvedValue([{ id: "o1", company: "Acme", title: "Frontend", location: null, match: { score: 80 } }]);
    expect((await sendDailyDigest({ now, manual: true })).status).toBe("sent");
    expect(mocks.prisma.jobOpportunity.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ createdAt: { gt: since } }) }));
    expect(mocks.send.mock.calls[0]![1].dedupeKey).toBe(`digest-manual:${now.toISOString()}`);
    expect(mocks.markDigestSent).not.toHaveBeenCalled();
  });

  it("stays quiet when alerts are off", async () => {
    mocks.features.alertMailer.mockResolvedValue(null);
    expect(await sendDailyDigest({ now })).toEqual({ status: "disabled", items: 0 });
    expect(mocks.prisma.jobOpportunity.findMany).not.toHaveBeenCalled();
  });
});
