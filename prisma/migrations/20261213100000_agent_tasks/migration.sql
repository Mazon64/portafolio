-- Tasks the owner hands to Claude Code or Codex on their own computer (expand-only).
CREATE TYPE "AgentTaskKind" AS ENUM ('evaluate_opportunity', 'prepare_application');
CREATE TYPE "AgentEngine" AS ENUM ('claude', 'codex');
CREATE TYPE "AgentTaskStatus" AS ENUM ('pending', 'running', 'done', 'failed', 'cancelled');

CREATE TABLE "AgentTask" (
  "id" UUID NOT NULL,
  "kind" "AgentTaskKind" NOT NULL,
  "engine" "AgentEngine" NOT NULL,
  "status" "AgentTaskStatus" NOT NULL DEFAULT 'pending',
  "opportunityId" UUID,
  "applicationId" UUID,
  "instructions" TEXT CHECK ("instructions" IS NULL OR char_length("instructions") <= 2000),
  "progress" JSONB NOT NULL DEFAULT '[]',
  "summary" TEXT CHECK ("summary" IS NULL OR char_length("summary") <= 4000),
  "error" TEXT,
  "runner" TEXT,
  "claimedAt" TIMESTAMPTZ(3),
  "heartbeatAt" TIMESTAMPTZ(3),
  "finishedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AgentTask_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AgentTask_target" CHECK ("opportunityId" IS NOT NULL OR "applicationId" IS NOT NULL)
);

CREATE INDEX "AgentTask_status_createdAt_idx" ON "AgentTask"("status", "createdAt");
CREATE INDEX "AgentTask_opportunityId_idx" ON "AgentTask"("opportunityId");
CREATE INDEX "AgentTask_applicationId_idx" ON "AgentTask"("applicationId");

ALTER TABLE "AgentTask" ADD CONSTRAINT "AgentTask_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "JobOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgentTask" ADD CONSTRAINT "AgentTask_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AgentRunner" (
  "name" TEXT NOT NULL CHECK (char_length("name") BETWEEN 1 AND 80),
  "engines" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "version" TEXT,
  "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "AgentRunner_pkey" PRIMARY KEY ("name")
);

ALTER TABLE "AgentTask" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AgentRunner" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "AgentTask" FROM anon, authenticated;
REVOKE ALL ON "AgentRunner" FROM anon, authenticated;
