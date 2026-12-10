-- Expand only. Job search: opportunities, application tracking, private share
-- links, read-only Gmail metadata, the job assistant and MCP access tokens.
-- Existing document requests become applications in the "preparing" state.
-- Every table is private to the application role.

-- CreateEnum
CREATE TYPE "JobWorkMode" AS ENUM ('any', 'remote', 'hybrid', 'onsite');

-- CreateEnum
CREATE TYPE "JobSourceKind" AS ENUM ('greenhouse', 'lever', 'ashby', 'feed');

-- CreateEnum
CREATE TYPE "JobPortal" AS ENUM ('linkedin', 'indeed', 'computrabajo', 'greenhouse', 'lever', 'ashby', 'instagram', 'social', 'referral', 'company', 'other');

-- CreateEnum
CREATE TYPE "JobOpportunityStatus" AS ENUM ('new', 'saved', 'dismissed', 'applied');

-- CreateEnum
CREATE TYPE "JobApplicationStatus" AS ENUM ('preparing', 'applied', 'in_process', 'offer', 'hired', 'rejected', 'withdrawn');

-- CreateEnum
CREATE TYPE "JobApplicationChannel" AS ENUM ('email', 'portal', 'direct_message', 'referral', 'other');

-- CreateEnum
CREATE TYPE "JobEventKind" AS ENUM ('created', 'status_changed', 'document_added', 'email_sent', 'marked_sent', 'cv_viewed', 'email_received', 'note', 'follow_up');

-- CreateEnum
CREATE TYPE "JobEventSource" AS ENUM ('user', 'system', 'gmail', 'assistant', 'mcp');

-- CreateEnum
CREATE TYPE "MailboxStatus" AS ENUM ('connected', 'error');

-- CreateEnum
CREATE TYPE "MailboxMessageStatus" AS ENUM ('pending', 'accepted', 'ignored');

-- CreateEnum
CREATE TYPE "AssistantRole" AS ENUM ('user', 'assistant');

-- AlterEnum (the new values are only compared as text below, so they can be
-- added in the same migration).
ALTER TYPE "DocumentKind" ADD VALUE 'message';
ALTER TYPE "DocumentKind" ADD VALUE 'custom';

-- AlterTable
ALTER TABLE "JobApplication" ADD COLUMN     "appliedAt" TIMESTAMPTZ(3),
ADD COLUMN     "channel" "JobApplicationChannel",
ADD COLUMN     "contactEmail" TEXT,
ADD COLUMN     "contactName" TEXT,
ADD COLUMN     "nextFollowUpAt" TIMESTAMPTZ(3),
ADD COLUMN     "opportunityId" UUID,
ADD COLUMN     "portal" "JobPortal",
ADD COLUMN     "sharedSnapshot" JSONB,
ADD COLUMN     "status" "JobApplicationStatus" NOT NULL DEFAULT 'preparing',
ADD COLUMN     "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "JobSearchProfile" (
    "key" TEXT NOT NULL DEFAULT 'main',
    "roles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "keywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "exclusions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "locations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "workMode" "JobWorkMode" NOT NULL DEFAULT 'any',
    "seniority" TEXT,
    "minSalary" INTEGER,
    "currency" TEXT,
    "locale" "Locale" NOT NULL DEFAULT 'es',
    "followUpDays" INTEGER NOT NULL DEFAULT 7,
    "autoApplyMailSuggestions" BOOLEAN NOT NULL DEFAULT false,
    "sharingDefaults" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobSearchProfile_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "JobSource" (
    "id" UUID NOT NULL,
    "kind" "JobSourceKind" NOT NULL,
    "label" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastFetchedAt" TIMESTAMPTZ(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobOpportunity" (
    "id" UUID NOT NULL,
    "sourceId" UUID,
    "dedupeKey" TEXT NOT NULL,
    "url" TEXT,
    "portal" "JobPortal" NOT NULL DEFAULT 'other',
    "company" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT,
    "workMode" "JobWorkMode" NOT NULL DEFAULT 'any',
    "salaryText" TEXT,
    "description" TEXT NOT NULL,
    "postedAt" TIMESTAMPTZ(3),
    "deadlineAt" TIMESTAMPTZ(3),
    "requirements" JSONB,
    "status" "JobOpportunityStatus" NOT NULL DEFAULT 'new',
    "match" JSONB,
    "matchHash" TEXT,
    "origin" "JobEventSource" NOT NULL DEFAULT 'user',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobApplicationEvent" (
    "id" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "kind" "JobEventKind" NOT NULL,
    "source" "JobEventSource" NOT NULL DEFAULT 'user',
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "data" JSONB,

    CONSTRAINT "JobApplicationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareLink" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "artifactId" UUID NOT NULL,
    "applicationId" UUID,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "firstViewedAt" TIMESTAMPTZ(3),
    "lastViewedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareLinkView" (
    "linkId" UUID NOT NULL,
    "visitorHash" TEXT NOT NULL,
    "viewedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShareLinkView_pkey" PRIMARY KEY ("linkId","visitorHash")
);

-- CreateTable
CREATE TABLE "MailboxConnection" (
    "key" TEXT NOT NULL DEFAULT 'main',
    "provider" TEXT NOT NULL DEFAULT 'google',
    "email" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "status" "MailboxStatus" NOT NULL DEFAULT 'connected',
    "lastSyncedAt" TIMESTAMPTZ(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MailboxConnection_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "MailboxMessage" (
    "id" UUID NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "fromAddress" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "snippet" TEXT NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "classification" JSONB,
    "applicationId" UUID,
    "status" "MailboxMessageStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MailboxMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobAttachment" (
    "id" UUID NOT NULL,
    "opportunityId" UUID,
    "threadId" UUID,
    "mimeType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobAssistantThread" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "applicationId" UUID,
    "opportunityId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobAssistantThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobAssistantMessage" (
    "id" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "role" "AssistantRole" NOT NULL,
    "content" TEXT NOT NULL,
    "attachmentIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
    "proposals" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobAssistantMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessToken" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "lastUsedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "JobSource_kind_identifier_key" ON "JobSource"("kind", "identifier");

-- CreateIndex
CREATE UNIQUE INDEX "JobOpportunity_dedupeKey_key" ON "JobOpportunity"("dedupeKey");

-- CreateIndex
CREATE INDEX "JobOpportunity_status_createdAt_idx" ON "JobOpportunity"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "JobOpportunity_sourceId_idx" ON "JobOpportunity"("sourceId");

-- CreateIndex
CREATE INDEX "JobApplicationEvent_applicationId_occurredAt_idx" ON "JobApplicationEvent"("applicationId", "occurredAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ShareLink_tokenHash_key" ON "ShareLink"("tokenHash");

-- CreateIndex
CREATE INDEX "ShareLink_applicationId_idx" ON "ShareLink"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "MailboxMessage_providerMessageId_key" ON "MailboxMessage"("providerMessageId");

-- CreateIndex
CREATE INDEX "MailboxMessage_status_receivedAt_idx" ON "MailboxMessage"("status", "receivedAt" DESC);

-- CreateIndex
CREATE INDEX "JobAttachment_threadId_idx" ON "JobAttachment"("threadId");

-- CreateIndex
CREATE INDEX "JobAssistantThread_updatedAt_idx" ON "JobAssistantThread"("updatedAt" DESC);

-- CreateIndex
CREATE INDEX "JobAssistantMessage_threadId_createdAt_idx" ON "JobAssistantMessage"("threadId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AccessToken_tokenHash_key" ON "AccessToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "JobApplication_opportunityId_key" ON "JobApplication"("opportunityId");

-- CreateIndex
CREATE INDEX "JobApplication_status_updatedAt_idx" ON "JobApplication"("status", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "JobApplication_nextFollowUpAt_idx" ON "JobApplication"("nextFollowUpAt");

-- AddForeignKey
ALTER TABLE "JobApplication" ADD CONSTRAINT "JobApplication_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "JobOpportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobOpportunity" ADD CONSTRAINT "JobOpportunity_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "JobSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobApplicationEvent" ADD CONSTRAINT "JobApplicationEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "DocumentArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLinkView" ADD CONSTRAINT "ShareLinkView_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "ShareLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MailboxMessage" ADD CONSTRAINT "MailboxMessage_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobAttachment" ADD CONSTRAINT "JobAttachment_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "JobOpportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobAttachment" ADD CONSTRAINT "JobAttachment_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "JobAssistantThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobAssistantThread" ADD CONSTRAINT "JobAssistantThread_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobAssistantThread" ADD CONSTRAINT "JobAssistantThread_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "JobOpportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobAssistantMessage" ADD CONSTRAINT "JobAssistantMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "JobAssistantThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Messages and free-form documents may belong to an application or stand alone.
ALTER TABLE "DocumentArtifact" DROP CONSTRAINT "DocumentArtifact_application_kind";
ALTER TABLE "DocumentArtifact" ADD CONSTRAINT "DocumentArtifact_application_kind" CHECK (
  ("kind"::text = 'public_cv' AND "applicationId" IS NULL) OR
  ("kind"::text IN ('ats_cv', 'cover_letter') AND "applicationId" IS NOT NULL) OR
  "kind"::text IN ('message', 'custom')
);

-- Integrity and size limits.
ALTER TABLE "JobSearchProfile" ADD CONSTRAINT "JobSearchProfile_single_row" CHECK ("key" = 'main');
ALTER TABLE "JobSearchProfile" ADD CONSTRAINT "JobSearchProfile_follow_up_days" CHECK ("followUpDays" BETWEEN 1 AND 60);
ALTER TABLE "JobSearchProfile" ADD CONSTRAINT "JobSearchProfile_min_salary" CHECK ("minSalary" IS NULL OR "minSalary" >= 0);
ALTER TABLE "MailboxConnection" ADD CONSTRAINT "MailboxConnection_single_row" CHECK ("key" = 'main');
ALTER TABLE "JobOpportunity" ADD CONSTRAINT "JobOpportunity_description_size" CHECK (char_length("description") <= 60000);
ALTER TABLE "MailboxMessage" ADD CONSTRAINT "MailboxMessage_snippet_size" CHECK (char_length("snippet") <= 1000);
ALTER TABLE "JobAttachment" ADD CONSTRAINT "JobAttachment_image" CHECK (
  "mimeType" = 'image/webp' AND octet_length("bytes") BETWEEN 1 AND 1500000 AND
  "width" BETWEEN 1 AND 8000 AND "height" BETWEEN 1 AND 8000
);
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_view_count" CHECK ("viewCount" >= 0);

ALTER TABLE "JobSearchProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JobSource" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JobOpportunity" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JobApplicationEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShareLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShareLinkView" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MailboxConnection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MailboxMessage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JobAttachment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JobAssistantThread" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JobAssistantMessage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccessToken" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "JobSearchProfile", "JobSource", "JobOpportunity", "JobApplicationEvent", "ShareLink",
  "ShareLinkView", "MailboxConnection", "MailboxMessage", "JobAttachment", "JobAssistantThread",
  "JobAssistantMessage", "AccessToken" FROM anon, authenticated;
