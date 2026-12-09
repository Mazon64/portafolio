-- Expand only. Customizable public presentation, owner images and per-task AI
-- provider settings. Every table is private to the application role.
CREATE TYPE "SiteMediaKind" AS ENUM ('photo', 'hero', 'logo');

CREATE TABLE "SiteMedia" (
  "id" UUID PRIMARY KEY,
  "kind" "SiteMediaKind" NOT NULL,
  "mimeType" TEXT NOT NULL CHECK ("mimeType" IN ('image/webp', 'image/svg+xml')),
  "bytes" BYTEA NOT NULL CHECK (octet_length("bytes") BETWEEN 1 AND 1500000),
  "width" INTEGER NOT NULL CHECK ("width" > 0 AND "width" <= 8000),
  "height" INTEGER NOT NULL CHECK ("height" > 0 AND "height" <= 8000),
  "hash" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SiteMedia_kind_createdAt_idx" ON "SiteMedia"("kind", "createdAt" DESC);

CREATE TABLE "SiteSettings" (
  "key" TEXT PRIMARY KEY DEFAULT 'main' CHECK ("key" = 'main'),
  "brandName" TEXT NOT NULL,
  "initials" TEXT NOT NULL,
  "photoMediaId" UUID REFERENCES "SiteMedia"("id") ON DELETE SET NULL,
  "heroMediaId" UUID REFERENCES "SiteMedia"("id") ON DELETE SET NULL,
  "logoMediaId" UUID REFERENCES "SiteMedia"("id") ON DELETE SET NULL,
  "showPhotoInHero" BOOLEAN NOT NULL DEFAULT true,
  "logoInvertDark" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "SiteSettingsTranslation" (
  "id" UUID PRIMARY KEY,
  "settingsKey" TEXT NOT NULL REFERENCES "SiteSettings"("key") ON DELETE CASCADE,
  "locale" "Locale" NOT NULL,
  "heroEyebrow" TEXT NOT NULL,
  "heroHeading" TEXT NOT NULL,
  "metaTitle" TEXT NOT NULL,
  "metaDescription" TEXT NOT NULL,
  "cvLanguages" JSONB NOT NULL DEFAULT '[]'
);
CREATE UNIQUE INDEX "SiteSettingsTranslation_settingsKey_locale_key" ON "SiteSettingsTranslation"("settingsKey", "locale");

CREATE TABLE "AiSettings" (
  "key" TEXT PRIMARY KEY DEFAULT 'main' CHECK ("key" = 'main'),
  "tasks" JSONB NOT NULL DEFAULT '{}',
  "updatedAt" TIMESTAMPTZ(3) NOT NULL
);

ALTER TABLE "SiteMedia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SiteSettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SiteSettingsTranslation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AiSettings" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "SiteMedia", "SiteSettings", "SiteSettingsTranslation", "AiSettings" FROM anon, authenticated;
