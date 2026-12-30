import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { projectIntegrationCopy } from "@/i18n/project-integration";

// Applies the whole migration chain to an isolated database, the same way the
// production workflow does, and checks the constraints of the newest tables.
let db: PGlite;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeAll(async () => {
  db = new PGlite({ extensions: { vector } });
  await db.exec(await readFile("prisma/dev/init.sql", "utf8"));
  const folders = (await readdir("prisma/migrations", { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  for (const folder of folders) {
    try {
      await db.exec(await readFile(`prisma/migrations/${folder}/migration.sql`, "utf8"));
    } catch (error) {
      throw new Error(`Migration ${folder} failed: ${(error as Error).message}`);
    }
  }
}, 120_000);
afterAll(async () => db.close());

describe("database migrations", () => {
  it("keeps document requests valid as preparing applications", async () => {
    await db.query(`INSERT INTO "JobApplication" (id, locale, company, role, "jobDescription") VALUES ($1, 'es', 'Acme', 'Backend', 'Descripción')`, [uuid(1)]);
    const { rows } = await db.query<{ status: string }>(`SELECT status::text FROM "JobApplication" WHERE id = $1`, [uuid(1)]);
    expect(rows[0]!.status).toBe("preparing");
  });

  it("allows standalone messages and custom documents but keeps CV rules", async () => {
    const insert = (id: number, kind: string, applicationId: string | null) => db.query(
      `INSERT INTO "DocumentArtifact" (id, "applicationId", kind, locale, title, content, "sourceHash", model) VALUES ($1, $2, $3::"DocumentKind", 'es', 't', '{}', 'h', 'm')`,
      [uuid(id), applicationId, kind],
    );
    await expect(insert(10, "message", null)).resolves.toBeDefined();
    await expect(insert(11, "custom", uuid(1))).resolves.toBeDefined();
    await expect(insert(12, "ats_cv", null)).rejects.toThrow(/DocumentArtifact_application_kind/);
    await expect(insert(13, "public_cv", uuid(1))).rejects.toThrow(/DocumentArtifact_application_kind/);
  });

  it("archives every generated document when a project is withdrawn", async () => {
    await db.query(`INSERT INTO "DocumentArtifact" (id, "applicationId", kind, locale, status, "publishedAt", title, content, "sourceHash", model) VALUES
      ($1, $3, 'ats_cv', 'es', 'draft', NULL, 't', '{}', 'h', 'm'), ($2, NULL, 'public_cv', 'es', 'published', now(), 't', '{}', 'h', 'm')`, [uuid(14), uuid(15), uuid(1)]);
    await db.query(`UPDATE "DocumentArtifact" SET status = 'archived', "publishedAt" = NULL WHERE status <> 'archived'`);
    const { rows } = await db.query<{ active: number }>(`SELECT count(*)::int AS active FROM "DocumentArtifact" WHERE status <> 'archived'`);
    expect(rows[0]!.active).toBe(0);
    await expect(db.query(`UPDATE "DocumentArtifact" SET status = 'published', "publishedAt" = now() WHERE id = $1`, [uuid(14)])).rejects.toThrow(/DocumentArtifact_private_status/);
    await expect(db.query(`UPDATE "DocumentArtifact" SET status = 'published' WHERE id = $1`, [uuid(15)])).rejects.toThrow(/DocumentArtifact_publication_time/);
  });

  it("accepts every state a project sync writes", async () => {
    await db.query(`INSERT INTO "Project" (id, slug, "updatedAt") VALUES ($1, 'sync-states', now())`, [uuid(30)]);
    await db.query(`INSERT INTO "ProjectSyncJob" (id, "projectId", "deliveryId", "configurationUpdatedAt") VALUES ($1, $2, 'states', now())`, [uuid(31), uuid(30)]);
    const setJob = (status: string) => db.query(`UPDATE "ProjectSyncJob" SET status = $1, "leaseToken" = $2, "leaseUntil" = now() WHERE id = $3`, [status, uuid(32), uuid(31)]);
    for (const status of Object.keys(projectIntegrationCopy.es.jobStatuses)) await expect(setJob(status), status).resolves.toBeDefined();
    await expect(setJob("OTHER")).rejects.toThrow(/ProjectSyncJob_status_check/);

    await db.query(`INSERT INTO "ProjectKnowledge" (id, "projectId", status, "commitSha", "repositoryFullName", "configurationUpdatedAt", "projectUpdatedAt", narrative, "generationModel", "embeddingModel", "publishedAt")
      VALUES ($1, $2, 'PUBLISHED', 'c', 'o/r', now(), now(), '{}', 'm', 'e', now())`, [uuid(33), uuid(30)]);
    await expect(db.query(`UPDATE "ProjectKnowledge" SET status = 'RETIRED' WHERE id = $1`, [uuid(33)])).resolves.toBeDefined();
    await expect(db.query(`UPDATE "ProjectKnowledge" SET status = 'PUBLISHED', "publishedAt" = NULL WHERE id = $1`, [uuid(33)])).rejects.toThrow(/ProjectKnowledge_check/);
  });

  it("enforces single rows, deduplicated opportunities and bounded attachments", async () => {
    await expect(db.query(`INSERT INTO "JobSearchProfile" (key) VALUES ('other')`)).rejects.toThrow(/single_row/);
    await db.query(`INSERT INTO "JobSearchProfile" (key) VALUES ('main')`);
    const { rows } = await db.query<{ roles: string[]; followUpDays: number }>(`SELECT roles, "followUpDays" FROM "JobSearchProfile"`);
    expect(rows[0]).toEqual({ roles: [], followUpDays: 7 });
    const opportunity = (id: number) => db.query(`INSERT INTO "JobOpportunity" (id, "dedupeKey", company, title, description) VALUES ($1, 'acme|backend', 'Acme', 'Backend', 'd')`, [uuid(id)]);
    await opportunity(20);
    await expect(opportunity(21)).rejects.toThrow(/dedupeKey/);
    await expect(db.query(`INSERT INTO "JobAttachment" (id, "mimeType", bytes, width, height, hash) VALUES ($1, 'image/png', decode('00', 'hex'), 1, 1, 'h')`, [uuid(22)])).rejects.toThrow(/JobAttachment_image/);
  });

  it("keeps every new table private to the application role", async () => {
    const { rows } = await db.query<{ table: string; rls: boolean; anon: boolean }>(`
      SELECT c.relname AS table, c.relrowsecurity AS rls, has_table_privilege('anon', c.oid, 'SELECT') AS anon
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = ANY($1)`,
    [["JobSearchProfile", "JobOpportunity", "ShareLink", "MailboxConnection", "MailboxMessage", "AccessToken", "SiteSettings", "AiSettings"]]);
    expect(rows).toHaveLength(8);
    for (const row of rows) expect(row).toMatchObject({ rls: true, anon: false });
  });
});
