-- Withdrawing a project archives every generated document and clears its publication
-- date. The original constraints only let public CVs be archived and required the
-- date, so the whole withdrawal was rolled back. Expand-only: no row changes and
-- everything valid before stays valid.
ALTER TABLE "DocumentArtifact"
    DROP CONSTRAINT "DocumentArtifact_private_status",
    DROP CONSTRAINT "DocumentArtifact_publication_time",
    ADD CONSTRAINT "DocumentArtifact_private_status" CHECK (
        "kind" = 'public_cv' OR ("status" IN ('draft', 'archived') AND "publishedAt" IS NULL)
    ),
    ADD CONSTRAINT "DocumentArtifact_publication_time" CHECK (
        ("status" = 'draft' AND "publishedAt" IS NULL) OR
        ("status" = 'published' AND "publishedAt" IS NOT NULL) OR
        "status" = 'archived'
    );
