import "server-only";

import {
  DocumentKind,
  DocumentStatus,
  JobApplicationChannel,
  JobApplicationStatus,
  JobEventKind,
  JobEventSource,
  JobOpportunityStatus,
  JobPortal,
  JobSourceKind,
  JobWorkMode,
  Locale,
  Prisma,
} from "@/generated/prisma/client";
import type { Locale as AppLocale } from "@/i18n/config";
import { getPrisma } from "@/lib/prisma";
import type { SearchCriteria, JobMatch } from "@/lib/jobs/match";
import { jobDedupeKey, type JobListing, type JobPortalName, type JobWorkModeName } from "@/lib/jobs/normalize";
import { requirementsSchema, type ApplicationChannelName, type ApplicationStatusName, type JobRequirement, type OpportunityStatusName } from "@/lib/jobs/schemas";
import { createSecretToken, derivedSecretToken, hashSecretToken } from "@/lib/security/secrets";
import type { JobSourceKindName } from "@/lib/jobs/sources";

// Job search records. These functions do not check the session: admin pages and
// Server Actions call requireAdmin first, the cron route checks CRON_SECRET and the
// MCP endpoint checks a personal access token.

export class JobSearchUnavailableError extends Error {
  constructor() {
    super("Job search tables are not available");
    this.name = "JobSearchUnavailableError";
  }
}

// P2021/P2022: the migration has not reached this database yet.
export function isJobSchemaMissing(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2021" || error.code === "P2022");
}

async function guard<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isJobSchemaMissing(error)) throw new JobSearchUnavailableError();
    throw error;
  }
}

const upper = <T extends string>(value: string) => value.toUpperCase() as T;
const lower = <T extends string>(value: string) => value.toLowerCase() as T;
const databaseLocale: Record<AppLocale, Locale> = { es: Locale.ES, en: Locale.EN };

// ---------------------------------------------------------------------------
// Search profile

export type SharingDefaults = { email: boolean; phone: boolean; portfolioUrl: boolean; socialLinks: boolean; linkExpiryDays: number };
export const defaultSharing: SharingDefaults = { email: true, phone: false, portfolioUrl: true, socialLinks: true, linkExpiryDays: 30 };

export type JobSearchProfileData = SearchCriteria & {
  updatedAt: string | null;
  followUpDays: number;
  autoApplyMailSuggestions: boolean;
  sharing: SharingDefaults;
};

function sharingFrom(value: Prisma.JsonValue | null | undefined): SharingDefaults {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const flag = (key: keyof SharingDefaults) => (typeof record[key] === "boolean" ? (record[key] as boolean) : (defaultSharing[key] as boolean));
  const days = typeof record.linkExpiryDays === "number" && record.linkExpiryDays >= 1 && record.linkExpiryDays <= 180 ? record.linkExpiryDays : defaultSharing.linkExpiryDays;
  return { email: flag("email"), phone: flag("phone"), portfolioUrl: flag("portfolioUrl"), socialLinks: flag("socialLinks"), linkExpiryDays: days };
}

export async function readJobSearchProfile(): Promise<JobSearchProfileData> {
  const row = await guard(() => getPrisma().jobSearchProfile.findUnique({ where: { key: "main" } }));
  return {
    updatedAt: row?.updatedAt.toISOString() ?? null,
    roles: row?.roles ?? [],
    keywords: row?.keywords ?? [],
    exclusions: row?.exclusions ?? [],
    locations: row?.locations ?? [],
    workMode: lower<JobWorkModeName>(row?.workMode ?? JobWorkMode.ANY),
    seniority: row?.seniority ?? null,
    minSalary: row?.minSalary ?? null,
    currency: row?.currency ?? null,
    locale: row?.locale === Locale.EN ? "en" : "es",
    followUpDays: row?.followUpDays ?? 7,
    autoApplyMailSuggestions: row?.autoApplyMailSuggestions ?? false,
    sharing: sharingFrom(row?.sharingDefaults),
  };
}

export type JobSearchProfileInput = Omit<JobSearchProfileData, "updatedAt">;

// Returns the new version, or null when another tab saved first.
export async function writeJobSearchProfile(input: JobSearchProfileInput, expected: string | null): Promise<string | null> {
  const updatedAt = new Date();
  const data = {
    roles: input.roles,
    keywords: input.keywords,
    exclusions: input.exclusions,
    locations: input.locations,
    workMode: upper<JobWorkMode>(input.workMode),
    seniority: input.seniority,
    minSalary: input.minSalary,
    currency: input.currency,
    locale: databaseLocale[input.locale],
    followUpDays: input.followUpDays,
    autoApplyMailSuggestions: input.autoApplyMailSuggestions,
    sharingDefaults: input.sharing as Prisma.InputJsonValue,
    updatedAt,
  };
  return guard(async () => {
    if (expected) {
      const result = await getPrisma().jobSearchProfile.updateMany({ where: { key: "main", updatedAt: new Date(expected) }, data });
      return result.count === 1 ? updatedAt.toISOString() : null;
    }
    try {
      await getPrisma().jobSearchProfile.create({ data: { key: "main", ...data } });
      return updatedAt.toISOString();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
      throw error;
    }
  });
}

// ---------------------------------------------------------------------------
// Sources

export type JobSourceData = { id: string; kind: JobSourceKindName; label: string; identifier: string; enabled: boolean; lastFetchedAt: string | null; lastError: string | null; opportunities: number };

export async function listJobSources(): Promise<JobSourceData[]> {
  const rows = await guard(() => getPrisma().jobSource.findMany({ orderBy: { createdAt: "asc" }, include: { _count: { select: { opportunities: true } } } }));
  return rows.map((row) => ({
    id: row.id,
    kind: lower<JobSourceKindName>(row.kind),
    label: row.label,
    identifier: row.identifier,
    enabled: row.enabled,
    lastFetchedAt: row.lastFetchedAt?.toISOString() ?? null,
    lastError: row.lastError,
    opportunities: row._count.opportunities,
  }));
}

export async function createJobSource(input: { kind: JobSourceKindName; identifier: string; label: string }): Promise<string | null> {
  return guard(async () => {
    try {
      const row = await getPrisma().jobSource.create({ data: { kind: upper<JobSourceKind>(input.kind), identifier: input.identifier, label: input.label }, select: { id: true } });
      return row.id;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
      throw error;
    }
  });
}

export async function updateJobSource(id: string, data: { enabled?: boolean }) {
  return guard(() => getPrisma().jobSource.updateMany({ where: { id }, data }));
}

export async function deleteJobSource(id: string) {
  return guard(() => getPrisma().jobSource.deleteMany({ where: { id } }));
}

export async function recordSourceFetch(id: string, error: string | null) {
  await getPrisma().jobSource.updateMany({ where: { id }, data: { lastFetchedAt: new Date(), lastError: error?.slice(0, 300) ?? null } });
}

// ---------------------------------------------------------------------------
// Opportunities

export type OpportunityOrigin = "user" | "system" | "gmail" | "assistant" | "mcp";

export type OpportunitySummary = {
  id: string;
  company: string;
  title: string;
  location: string | null;
  workMode: JobWorkModeName;
  portal: JobPortalName;
  url: string | null;
  salaryText: string | null;
  status: OpportunityStatusName;
  origin: OpportunityOrigin;
  match: JobMatch | null;
  postedAt: string | null;
  deadlineAt: string | null;
  createdAt: string;
  sourceLabel: string | null;
  applicationId: string | null;
};

export type OpportunityDetail = OpportunitySummary & { description: string; requirements: JobRequirement[] };

const opportunityInclude = { source: { select: { label: true } }, application: { select: { id: true } } } as const;
type OpportunityRow = Prisma.JobOpportunityGetPayload<{ include: typeof opportunityInclude }>;

export function parseMatch(value: Prisma.JsonValue | null): JobMatch | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  return typeof record.score === "number" ? (record as unknown as JobMatch) : null;
}

function summary(row: OpportunityRow): OpportunitySummary {
  return {
    id: row.id,
    company: row.company,
    title: row.title,
    location: row.location,
    workMode: lower<JobWorkModeName>(row.workMode),
    portal: lower<JobPortalName>(row.portal),
    url: row.url,
    salaryText: row.salaryText,
    status: lower<OpportunityStatusName>(row.status),
    origin: lower<OpportunityOrigin>(row.origin),
    match: parseMatch(row.match),
    postedAt: row.postedAt?.toISOString() ?? null,
    deadlineAt: row.deadlineAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    sourceLabel: row.source?.label ?? null,
    applicationId: row.application?.id ?? null,
  };
}

function opportunityData(listing: JobListing) {
  return {
    dedupeKey: jobDedupeKey(listing),
    url: listing.url,
    portal: upper<JobPortal>(listing.portal),
    company: listing.company.slice(0, 120) || "—",
    title: listing.title.slice(0, 200) || "—",
    location: listing.location,
    workMode: upper<JobWorkMode>(listing.workMode),
    salaryText: listing.salaryText,
    description: listing.description.slice(0, 60_000),
    postedAt: listing.postedAt ? new Date(listing.postedAt) : null,
    deadlineAt: listing.deadlineAt ? new Date(listing.deadlineAt) : null,
  };
}

// Discovery: new postings are inserted, known ones are left untouched.
export async function insertDiscoveredOpportunities(listings: JobListing[], sourceId: string | null, origin: OpportunityOrigin): Promise<number> {
  if (!listings.length) return 0;
  const result = await guard(() => getPrisma().jobOpportunity.createMany({
    data: listings.map((listing) => ({ ...opportunityData(listing), sourceId, origin: upper<JobEventSource>(origin) })),
    skipDuplicates: true,
  }));
  return result.count;
}

// A single posting (URL, text, screenshot, assistant, MCP). A known posting is
// returned as is; its requirements are filled in when they were missing.
export async function saveOpportunity(listing: JobListing, extras: { requirements?: JobRequirement[]; origin: OpportunityOrigin; status?: OpportunityStatusName }): Promise<{ id: string; created: boolean }> {
  const data = opportunityData(listing);
  return guard(async () => {
    const existing = await getPrisma().jobOpportunity.findUnique({ where: { dedupeKey: data.dedupeKey }, select: { id: true, requirements: true } });
    if (existing) {
      if (!existing.requirements && extras.requirements?.length) {
        await getPrisma().jobOpportunity.update({ where: { id: existing.id }, data: { requirements: extras.requirements as Prisma.InputJsonValue } });
      }
      return { id: existing.id, created: false };
    }
    try {
      const row = await getPrisma().jobOpportunity.create({
        data: {
          ...data,
          origin: upper<JobEventSource>(extras.origin),
          status: upper<JobOpportunityStatus>(extras.status ?? "new"),
          requirements: extras.requirements?.length ? (extras.requirements as Prisma.InputJsonValue) : Prisma.DbNull,
        },
        select: { id: true },
      });
      return { id: row.id, created: true };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const row = await getPrisma().jobOpportunity.findUniqueOrThrow({ where: { dedupeKey: data.dedupeKey }, select: { id: true } });
        return { id: row.id, created: false };
      }
      throw error;
    }
  });
}

export type OpportunityFilters = { status?: OpportunityStatusName | "open"; query?: string; minScore?: number };
const opportunityPageSize = 20;

export async function listOpportunities(filters: OpportunityFilters = {}, requestedPage = 1) {
  const statusFilter = !filters.status || filters.status === "open"
    ? { in: [JobOpportunityStatus.NEW, JobOpportunityStatus.SAVED] }
    : { equals: upper<JobOpportunityStatus>(filters.status) };
  const where: Prisma.JobOpportunityWhereInput = {
    status: statusFilter,
    ...(filters.query
      ? { OR: [{ company: { contains: filters.query, mode: "insensitive" } }, { title: { contains: filters.query, mode: "insensitive" } }, { location: { contains: filters.query, mode: "insensitive" } }] }
      : {}),
    ...(filters.minScore ? { match: { path: ["score"], gte: filters.minScore } } : {}),
  };
  return guard(async () => {
    const total = await getPrisma().jobOpportunity.count({ where });
    const pages = Math.max(1, Math.ceil(total / opportunityPageSize));
    const page = Math.min(Math.max(1, Math.floor(requestedPage)), pages);
    const rows = await getPrisma().jobOpportunity.findMany({
      where,
      include: opportunityInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * opportunityPageSize,
      take: opportunityPageSize,
    });
    // Best fit first within the page; unscored postings keep their recency order.
    const items = rows.map(summary).sort((a, b) => (b.match?.score ?? -1) - (a.match?.score ?? -1));
    return { items, page, pages, total };
  });
}

export async function getOpportunity(id: string): Promise<OpportunityDetail | null> {
  const row = await guard(() => getPrisma().jobOpportunity.findUnique({ where: { id }, include: opportunityInclude }));
  if (!row) return null;
  const requirements = requirementsSchema.safeParse(row.requirements ?? []);
  return { ...summary(row), description: row.description, requirements: requirements.success ? requirements.data : [] };
}

export async function setOpportunityStatus(id: string, status: OpportunityStatusName) {
  return guard(() => getPrisma().jobOpportunity.updateMany({ where: { id }, data: { status: upper<JobOpportunityStatus>(status) } }));
}

export async function setOpportunityRequirements(id: string, requirements: JobRequirement[]) {
  return guard(() => getPrisma().jobOpportunity.updateMany({ where: { id }, data: { requirements: requirements as Prisma.InputJsonValue } }));
}

export async function opportunitiesToScore(limit: number) {
  return getPrisma().jobOpportunity.findMany({
    where: { status: { in: [JobOpportunityStatus.NEW, JobOpportunityStatus.SAVED] } },
    orderBy: [{ createdAt: "desc" }],
    take: limit * 4,
    select: { id: true, title: true, company: true, description: true, location: true, workMode: true, salaryText: true, matchHash: true },
  });
}

export async function saveOpportunityMatch(id: string, match: JobMatch, hash: string) {
  await getPrisma().jobOpportunity.updateMany({ where: { id }, data: { match: match as unknown as Prisma.InputJsonValue, matchHash: hash } });
}

// ---------------------------------------------------------------------------
// Applications

export type ApplicationSummary = {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatusName;
  channel: ApplicationChannelName | null;
  portal: JobPortalName | null;
  locale: AppLocale;
  appliedAt: string | null;
  nextFollowUpAt: string | null;
  updatedAt: string;
  createdAt: string;
  score: number | null;
  documents: number;
  lastEvent: { kind: string; occurredAt: string } | null;
};

export type ApplicationEventData = { id: string; kind: string; source: OpportunityOrigin; occurredAt: string; data: Record<string, unknown> | null };
export type ShareLinkData = { id: string; artifactId: string; artifactTitle: string; archived: boolean; expiresAt: string; revokedAt: string | null; viewCount: number; firstViewedAt: string | null; lastViewedAt: string | null; createdAt: string };

export type ApplicationDetail = ApplicationSummary & {
  sourceUrl: string | null;
  jobDescription: string;
  notes: string | null;
  contactName: string | null;
  contactEmail: string | null;
  sharedSnapshot: Record<string, unknown> | null;
  opportunity: OpportunityDetail | null;
  artifacts: Array<{ id: string; kind: DocumentKind; title: string; status: string; createdAt: string }>;
  events: ApplicationEventData[];
  shareLinks: ShareLinkData[];
};

const applicationSummaryInclude = {
  opportunity: { select: { match: true } },
  _count: { select: { artifacts: true } },
  events: { orderBy: { occurredAt: "desc" }, take: 1, select: { kind: true, occurredAt: true } },
} as const;
type ApplicationSummaryRow = Prisma.JobApplicationGetPayload<{ include: typeof applicationSummaryInclude }>;

function applicationSummary(row: ApplicationSummaryRow): ApplicationSummary {
  const last = row.events[0];
  return {
    id: row.id,
    company: row.company,
    role: row.role,
    status: lower<ApplicationStatusName>(row.status),
    channel: row.channel ? lower<ApplicationChannelName>(row.channel) : null,
    portal: row.portal ? lower<JobPortalName>(row.portal) : null,
    locale: row.locale === Locale.EN ? "en" : "es",
    appliedAt: row.appliedAt?.toISOString() ?? null,
    nextFollowUpAt: row.nextFollowUpAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    score: parseMatch(row.opportunity?.match ?? null)?.score ?? null,
    documents: row._count.artifacts,
    lastEvent: last ? { kind: lower(last.kind), occurredAt: last.occurredAt.toISOString() } : null,
  };
}

export async function listApplications(filters: { query?: string; statuses?: ApplicationStatusName[] } = {}) {
  const rows = await guard(() => getPrisma().jobApplication.findMany({
    where: {
      ...(filters.statuses?.length ? { status: { in: filters.statuses.map((status) => upper<JobApplicationStatus>(status)) } } : {}),
      ...(filters.query ? { OR: [{ company: { contains: filters.query, mode: "insensitive" } }, { role: { contains: filters.query, mode: "insensitive" } }] } : {}),
    },
    include: applicationSummaryInclude,
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 300,
  }));
  return rows.map(applicationSummary);
}

export async function getApplication(id: string): Promise<ApplicationDetail | null> {
  const row = await guard(() => getPrisma().jobApplication.findUnique({
    where: { id },
    include: {
      ...applicationSummaryInclude,
      artifacts: { orderBy: { createdAt: "desc" }, select: { id: true, kind: true, title: true, status: true, createdAt: true } },
      shareLinks: { orderBy: { createdAt: "desc" }, include: { artifact: { select: { title: true, status: true } } } },
      events: { orderBy: { occurredAt: "desc" }, take: 100 },
    },
  }));
  if (!row) return null;
  const opportunity = row.opportunityId ? await getOpportunity(row.opportunityId) : null;
  const base = applicationSummary({ ...row, events: row.events.slice(0, 1) });
  return {
    ...base,
    sourceUrl: row.sourceUrl,
    jobDescription: row.jobDescription,
    notes: row.notes,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    sharedSnapshot: row.sharedSnapshot && typeof row.sharedSnapshot === "object" && !Array.isArray(row.sharedSnapshot) ? (row.sharedSnapshot as Record<string, unknown>) : null,
    opportunity,
    artifacts: row.artifacts.map((artifact) => ({ ...artifact, status: lower(artifact.status), createdAt: artifact.createdAt.toISOString() })),
    events: row.events.map((event) => ({
      id: event.id,
      kind: lower(event.kind),
      source: lower<OpportunityOrigin>(event.source),
      occurredAt: event.occurredAt.toISOString(),
      data: event.data && typeof event.data === "object" && !Array.isArray(event.data) ? (event.data as Record<string, unknown>) : null,
    })),
    shareLinks: row.shareLinks.map((link) => ({
      id: link.id,
      artifactId: link.artifactId,
      artifactTitle: link.artifact.title,
      archived: link.artifact.status === DocumentStatus.ARCHIVED,
      expiresAt: link.expiresAt.toISOString(),
      revokedAt: link.revokedAt?.toISOString() ?? null,
      viewCount: link.viewCount,
      firstViewedAt: link.firstViewedAt?.toISOString() ?? null,
      lastViewedAt: link.lastViewedAt?.toISOString() ?? null,
      createdAt: link.createdAt.toISOString(),
    })),
  };
}

export async function createApplication(input: {
  locale: AppLocale;
  company: string;
  role: string;
  sourceUrl: string | null;
  jobDescription: string;
  channel: ApplicationChannelName | null;
  portal: JobPortalName | null;
  contactName?: string | null;
  contactEmail?: string | null;
  opportunityId?: string | null;
  origin: OpportunityOrigin;
}): Promise<{ id: string; created: boolean }> {
  return guard(() => getPrisma().$transaction(async (tx) => {
    if (input.opportunityId) {
      const existing = await tx.jobApplication.findUnique({ where: { opportunityId: input.opportunityId }, select: { id: true } });
      if (existing) return { id: existing.id, created: false };
    }
    const application = await tx.jobApplication.create({
      data: {
        locale: databaseLocale[input.locale],
        company: input.company.slice(0, 120),
        role: input.role.slice(0, 200),
        sourceUrl: input.sourceUrl,
        jobDescription: input.jobDescription.slice(0, 60_000),
        channel: input.channel ? upper<JobApplicationChannel>(input.channel) : null,
        portal: input.portal ? upper<JobPortal>(input.portal) : null,
        contactName: input.contactName ?? null,
        contactEmail: input.contactEmail ?? null,
        opportunityId: input.opportunityId ?? null,
        events: { create: { kind: JobEventKind.CREATED, source: upper<JobEventSource>(input.origin) } },
      },
      select: { id: true },
    });
    if (input.opportunityId) {
      await tx.jobOpportunity.updateMany({ where: { id: input.opportunityId }, data: { status: JobOpportunityStatus.APPLIED } });
    }
    return { id: application.id, created: true };
  }));
}

export type ApplicationPatch = {
  status?: ApplicationStatusName;
  channel?: ApplicationChannelName | null;
  portal?: JobPortalName | null;
  contactName?: string | null;
  contactEmail?: string | null;
  nextFollowUpAt?: string | null;
  notes?: string | null;
};

// Optimistic update; a status change is recorded on the timeline. Returns the new
// version, or null when the application changed elsewhere.
export async function updateApplication(id: string, expected: string, patch: ApplicationPatch, source: OpportunityOrigin = "user"): Promise<string | null> {
  return guard(() => getPrisma().$transaction(async (tx) => {
    const current = await tx.jobApplication.findUnique({ where: { id }, select: { status: true, updatedAt: true } });
    if (!current || current.updatedAt.toISOString() !== expected) return null;
    const status = patch.status ? upper<JobApplicationStatus>(patch.status) : undefined;
    const updatedAt = new Date();
    await tx.jobApplication.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(patch.channel !== undefined ? { channel: patch.channel ? upper<JobApplicationChannel>(patch.channel) : null } : {}),
        ...(patch.portal !== undefined ? { portal: patch.portal ? upper<JobPortal>(patch.portal) : null } : {}),
        ...(patch.contactName !== undefined ? { contactName: patch.contactName } : {}),
        ...(patch.contactEmail !== undefined ? { contactEmail: patch.contactEmail } : {}),
        ...(patch.nextFollowUpAt !== undefined ? { nextFollowUpAt: patch.nextFollowUpAt ? new Date(patch.nextFollowUpAt) : null } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        ...(status === JobApplicationStatus.APPLIED && current.status === JobApplicationStatus.PREPARING ? { appliedAt: updatedAt } : {}),
        updatedAt,
      },
    });
    if (status && status !== current.status) {
      await tx.jobApplicationEvent.create({
        data: { applicationId: id, kind: JobEventKind.STATUS_CHANGED, source: upper<JobEventSource>(source), data: { from: lower(current.status), to: lower(status) } },
      });
    }
    return updatedAt.toISOString();
  }));
}

export async function addApplicationEvent(applicationId: string, kind: Lowercase<keyof typeof JobEventKind>, source: OpportunityOrigin, data?: Record<string, unknown>) {
  await guard(() => getPrisma().$transaction([
    getPrisma().jobApplicationEvent.create({
      data: { applicationId, kind: upper<JobEventKind>(kind), source: upper<JobEventSource>(source), data: (data ?? Prisma.DbNull) as Prisma.InputJsonValue },
    }),
    getPrisma().jobApplication.update({ where: { id: applicationId }, data: { updatedAt: new Date() } }),
  ]));
}

// What was shared and how: the snapshot is the record the owner can always go
// back to ("what did I send to this company?").
export async function recordApplicationSent(id: string, input: {
  expected: string;
  channel: ApplicationChannelName;
  snapshot: Record<string, unknown>;
  followUpDays: number;
  kind: "email_sent" | "marked_sent";
}): Promise<string | null> {
  return guard(() => getPrisma().$transaction(async (tx) => {
    const current = await tx.jobApplication.findUnique({ where: { id }, select: { status: true, updatedAt: true, appliedAt: true } });
    if (!current || current.updatedAt.toISOString() !== input.expected) return null;
    const now = new Date();
    const status = current.status === JobApplicationStatus.PREPARING ? JobApplicationStatus.APPLIED : current.status;
    await tx.jobApplication.update({
      where: { id },
      data: {
        status,
        channel: upper<JobApplicationChannel>(input.channel),
        appliedAt: current.appliedAt ?? now,
        nextFollowUpAt: new Date(now.getTime() + input.followUpDays * 86_400_000),
        sharedSnapshot: input.snapshot as Prisma.InputJsonValue,
        updatedAt: now,
      },
    });
    await tx.jobApplicationEvent.create({ data: { applicationId: id, kind: upper<JobEventKind>(input.kind), source: JobEventSource.USER, data: input.snapshot as Prisma.InputJsonValue } });
    if (status !== current.status) {
      await tx.jobApplicationEvent.create({ data: { applicationId: id, kind: JobEventKind.STATUS_CHANGED, source: JobEventSource.SYSTEM, data: { from: lower(current.status), to: lower(status) } } });
    }
    return now.toISOString();
  }));
}

// Identifies the last recorded email, so a retry can be told apart from a new send.
export async function lastEmailSentId(applicationId: string): Promise<string | null> {
  const event = await guard(() => getPrisma().jobApplicationEvent.findFirst({
    where: { applicationId, kind: JobEventKind.EMAIL_SENT },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    select: { id: true },
  }));
  return event?.id ?? null;
}

// A delivery report from Resend for an application email, matched by the id Resend
// returned when it was sent. Null when the email was not an application; the same
// report (webhook id) is recorded once.
export async function recordEmailDelivery(input: { emailId: string; webhookId: string; status: string; to: string | null; reason: string | null }) {
  return guard(() => getPrisma().$transaction(async (tx) => {
    const sent = await tx.jobApplicationEvent.findFirst({
      where: { kind: JobEventKind.EMAIL_SENT, data: { path: ["providerId"], equals: input.emailId } },
      select: { applicationId: true },
    });
    if (!sent) return null;
    const seen = await tx.jobApplicationEvent.findFirst({
      where: { applicationId: sent.applicationId, kind: JobEventKind.EMAIL_DELIVERY, data: { path: ["webhookId"], equals: input.webhookId } },
      select: { id: true },
    });
    if (seen) return { applicationId: sent.applicationId, duplicate: true };
    await tx.jobApplicationEvent.create({
      data: {
        applicationId: sent.applicationId,
        kind: JobEventKind.EMAIL_DELIVERY,
        source: JobEventSource.SYSTEM,
        data: { status: input.status, to: input.to, providerId: input.emailId, webhookId: input.webhookId, ...(input.reason ? { reason: input.reason.slice(0, 300) } : {}) },
      },
    });
    return { applicationId: sent.applicationId, duplicate: false };
  }));
}

// Removes the application with its private documents, links and timeline.
export async function deleteApplication(id: string): Promise<boolean> {
  return guard(() => getPrisma().$transaction(async (tx) => {
    const row = await tx.jobApplication.findUnique({ where: { id }, select: { opportunityId: true } });
    if (!row) return false;
    await tx.documentArtifact.deleteMany({ where: { applicationId: id } });
    await tx.jobApplication.delete({ where: { id } });
    if (row.opportunityId) await tx.jobOpportunity.updateMany({ where: { id: row.opportunityId }, data: { status: JobOpportunityStatus.SAVED } });
    return true;
  }));
}

export async function dueFollowUps(now = new Date()) {
  return guard(() => getPrisma().jobApplication.findMany({
    where: { nextFollowUpAt: { lte: now }, status: { in: [JobApplicationStatus.APPLIED, JobApplicationStatus.IN_PROCESS] } },
    orderBy: { nextFollowUpAt: "asc" },
    take: 50,
    select: { id: true, company: true, role: true, nextFollowUpAt: true },
  }));
}

// ---------------------------------------------------------------------------
// Private CV links

// Archived documents are withdrawn: they cannot be shared and their links stop opening.
// reuseKey makes a retry return the link it already issued instead of a second one.
export async function createShareLink(applicationId: string, artifactId: string, expiresInDays: number, reuseKey?: string): Promise<{ id: string; token: string; expiresAt: string } | null> {
  return guard(async () => {
    const artifact = await getPrisma().documentArtifact.findFirst({
      where: { id: artifactId, status: { not: DocumentStatus.ARCHIVED }, OR: [{ applicationId }, { kind: DocumentKind.PUBLIC_CV }] },
      select: { id: true },
    });
    if (!artifact) return null;
    const expiresAt = new Date(Date.now() + expiresInDays * 86_400_000);
    if (reuseKey) {
      const { token, hash } = derivedSecretToken(`share-link:${applicationId}:${artifactId}:${reuseKey}`);
      const link = await getPrisma().shareLink.upsert({
        where: { tokenHash: hash },
        create: { tokenHash: hash, artifactId, applicationId, expiresAt },
        update: { expiresAt },
        select: { id: true, revokedAt: true },
      });
      // A link the owner revoked stays revoked; the retry gets a new one below.
      if (!link.revokedAt) return { id: link.id, token, expiresAt: expiresAt.toISOString() };
    }
    const { token, hash } = createSecretToken();
    const link = await getPrisma().shareLink.create({ data: { tokenHash: hash, artifactId, applicationId, expiresAt }, select: { id: true } });
    return { id: link.id, token, expiresAt: expiresAt.toISOString() };
  });
}

export async function revokeShareLink(id: string, applicationId: string) {
  return guard(() => getPrisma().shareLink.updateMany({ where: { id, applicationId, revokedAt: null }, data: { revokedAt: new Date() } }));
}

// viewEventId: the "CV viewed" event this visit added, for the owner's alert.
export type SharedDocument = { artifactId: string; kind: DocumentKind; locale: AppLocale; title: string; content: Prisma.JsonValue; viewEventId: string | null };

// Resolves a link for the public page. Each distinct visitor counts once; the
// first visit adds a "CV viewed" event to the application's timeline.
export async function openShareLink(token: string, visitorHash: string | null): Promise<SharedDocument | null> {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const hash = hashSecretToken(token);
  try {
    return await getPrisma().$transaction(async (tx) => {
      const link = await tx.shareLink.findUnique({
        where: { tokenHash: hash },
        include: { artifact: { select: { id: true, kind: true, locale: true, title: true, content: true, status: true } } },
      });
      if (!link || link.revokedAt || link.expiresAt.getTime() <= Date.now() || link.artifact.status === DocumentStatus.ARCHIVED) return null;
      const view = visitorHash ? await tx.shareLinkView.createMany({ data: [{ linkId: link.id, visitorHash }], skipDuplicates: true }) : { count: 0 };
      let viewEventId: string | null = null;
      if (view.count === 1) {
        const now = new Date();
        await tx.shareLink.update({ where: { id: link.id }, data: { viewCount: { increment: 1 }, lastViewedAt: now, firstViewedAt: link.firstViewedAt ?? now } });
        if (link.applicationId) {
          const event = await tx.jobApplicationEvent.create({
            data: { applicationId: link.applicationId, kind: JobEventKind.CV_VIEWED, source: JobEventSource.SYSTEM, data: { linkId: link.id, document: link.artifact.title, visitor: link.viewCount + 1 } },
            select: { id: true },
          });
          viewEventId = event.id;
        }
      }
      return { artifactId: link.artifact.id, kind: link.artifact.kind, locale: link.artifact.locale === Locale.EN ? "en" : "es", title: link.artifact.title, content: link.artifact.content, viewEventId };
    });
  } catch (error) {
    if (isJobSchemaMissing(error)) return null;
    throw error;
  }
}

export async function pruneShareLinks(now = new Date()) {
  // Expired or revoked for more than 30 days: no longer useful as a record.
  const cutoff = new Date(now.getTime() - 30 * 86_400_000);
  const result = await getPrisma().shareLink.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } });
  return result.count;
}

// ---------------------------------------------------------------------------
// Overview for the dashboard and the module header

export async function jobSearchOverview(now = new Date()) {
  try {
    const prisma = getPrisma();
    const [byStatus, newMatches, followUps, pendingMail] = await Promise.all([
      prisma.jobApplication.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.jobOpportunity.count({ where: { status: JobOpportunityStatus.NEW, match: { path: ["score"], gte: 70 } } }),
      prisma.jobApplication.count({ where: { nextFollowUpAt: { lte: now }, status: { in: [JobApplicationStatus.APPLIED, JobApplicationStatus.IN_PROCESS] } } }),
      prisma.mailboxMessage.count({ where: { status: "PENDING" } }),
    ]);
    const funnel = Object.fromEntries(byStatus.map((row) => [lower<ApplicationStatusName>(row.status), row._count._all])) as Partial<Record<ApplicationStatusName, number>>;
    return { available: true as const, funnel, newMatches, followUps, pendingMail };
  } catch (error) {
    if (isJobSchemaMissing(error)) return { available: false as const, funnel: {}, newMatches: 0, followUps: 0, pendingMail: 0 };
    throw error;
  }
}

// Saved messages of an application, as plain text for the send panel.
export async function applicationMessages(applicationId: string) {
  const rows = await guard(() => getPrisma().documentArtifact.findMany({
    where: { applicationId, kind: DocumentKind.MESSAGE },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, content: true },
  }));
  return rows.flatMap((row) => {
    const content = row.content as Record<string, unknown> | null;
    if (!content || typeof content.body !== "string") return [];
    const parts = [content.greeting, content.body, [content.closing, content.name].filter(Boolean).join("\n")].filter((part) => typeof part === "string" && part);
    return [{ id: row.id, title: row.title, channel: String(content.channel ?? "other"), subject: typeof content.subject === "string" ? content.subject : "", text: parts.join("\n\n") }];
  });
}
