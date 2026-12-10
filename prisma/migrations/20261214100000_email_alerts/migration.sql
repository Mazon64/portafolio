-- Email alerts for the owner and delivery events of application emails (expand-only).
ALTER TYPE "JobEventKind" ADD VALUE 'email_delivery';

CREATE TYPE "NotificationLogStatus" AS ENUM ('sending', 'sent', 'failed', 'bounced');

CREATE TABLE "NotificationSettings" (
  "key" TEXT NOT NULL DEFAULT 'main' CHECK ("key" = 'main'),
  "locale" "Locale" NOT NULL DEFAULT 'es',
  "preferences" JSONB NOT NULL DEFAULT '{}',
  "minScore" INTEGER NOT NULL DEFAULT 70 CHECK ("minScore" BETWEEN 0 AND 100),
  "timeZone" TEXT NOT NULL DEFAULT 'UTC' CHECK (char_length("timeZone") BETWEEN 1 AND 64),
  "lastDigestAt" TIMESTAMPTZ(3),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationSettings_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "NotificationLog" (
  "id" UUID NOT NULL,
  "dedupeKey" TEXT NOT NULL CHECK (char_length("dedupeKey") BETWEEN 1 AND 200),
  "kind" TEXT NOT NULL CHECK (char_length("kind") BETWEEN 1 AND 40),
  "status" "NotificationLogStatus" NOT NULL DEFAULT 'sending',
  "providerId" TEXT,
  "error" TEXT CHECK ("error" IS NULL OR char_length("error") <= 500),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NotificationLog_dedupeKey_key" ON "NotificationLog"("dedupeKey");
CREATE INDEX "NotificationLog_createdAt_idx" ON "NotificationLog"("createdAt" DESC);
CREATE INDEX "NotificationLog_providerId_idx" ON "NotificationLog"("providerId");

ALTER TABLE "NotificationSettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NotificationLog" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "NotificationSettings" FROM anon, authenticated;
REVOKE ALL ON "NotificationLog" FROM anon, authenticated;
