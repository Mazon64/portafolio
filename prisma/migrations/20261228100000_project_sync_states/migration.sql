-- Accept the states the application already writes (expand-only). The original checks
-- rejected UNCHANGED jobs, so a sync without changes failed, and RETIRED knowledge, so
-- a project whose repository became private could not be withdrawn.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "ProjectSyncJob" DROP CONSTRAINT "ProjectSyncJob_status_check";
ALTER TABLE "ProjectSyncJob" ADD CONSTRAINT "ProjectSyncJob_status_check"
  CHECK ("status" IN ('QUEUED','PROCESSING','SUCCEEDED','UNCHANGED','FAILED','SUPERSEDED'));

ALTER TABLE "ProjectKnowledge" DROP CONSTRAINT "ProjectKnowledge_status_check";
ALTER TABLE "ProjectKnowledge" ADD CONSTRAINT "ProjectKnowledge_status_check"
  CHECK ("status" IN ('DRAFT','PUBLISHED','RETIRED'));
ALTER TABLE "ProjectKnowledge" DROP CONSTRAINT "ProjectKnowledge_check";
ALTER TABLE "ProjectKnowledge" ADD CONSTRAINT "ProjectKnowledge_check"
  CHECK (("status" = 'DRAFT' AND "publishedAt" IS NULL) OR ("status" = 'PUBLISHED' AND "publishedAt" IS NOT NULL) OR "status" = 'RETIRED');

COMMIT;
