-- Service credentials and module switches managed from Settings. Secret values are
-- AES-256-GCM ciphertext ("v1:iv:tag:data"); the key never lives in the database.
CREATE TABLE "PlatformSetting" (
  "key" VARCHAR(80) PRIMARY KEY CHECK ("key" ~ '^[A-Z][A-Z0-9_]{1,79}$'),
  "value" TEXT NOT NULL CHECK (char_length("value") BETWEEN 1 AND 12000),
  "secret" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PlatformSetting_secret_sealed" CHECK (NOT "secret" OR "value" LIKE 'v1:%')
);

ALTER TABLE "PlatformSetting" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "PlatformSetting" FROM anon, authenticated;
