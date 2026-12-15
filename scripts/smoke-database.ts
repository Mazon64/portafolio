import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";

// Read-only check of a migrated and seeded database: pgvector is usable and the
// profile the site reads exists in both languages. It reports the content counts
// without expecting particular records, so it works for any installation.

function getConnectionString() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required for the database smoke test.");
  }
  return connectionString;
}

async function main() {
  const adapter = new PrismaPg({ connectionString: getConnectionString() });
  const prisma = new PrismaClient({ adapter });

  try {
    const [extension] = await prisma.$queryRaw<
      Array<{ enabled: boolean; usable: boolean }>
    >`
      SELECT
        EXISTS (
          SELECT 1
          FROM pg_extension
          WHERE extname = 'vector'
        ) AS enabled,
        has_schema_privilege(current_user, 'extensions', 'USAGE') AS usable
    `;
    if (!extension?.enabled) throw new Error("pgvector is not enabled.");
    if (!extension.usable) throw new Error("The prisma role cannot use pgvector.");

    const profile = await prisma.profile.findUnique({
      where: { slug: "main-profile" },
      select: { translations: { select: { locale: true } } },
    });
    if (!profile) throw new Error("The main profile is missing: run npm run db:seed.");
    const locales = new Set(profile.translations.map(({ locale }) => locale));
    if (!locales.has("ES") || !locales.has("EN")) {
      throw new Error("The main profile needs its Spanish and English translations.");
    }

    const [experiences, education, categories, skills, projects] = await Promise.all([
      prisma.experience.count(),
      prisma.education.count(),
      prisma.skillCategory.count(),
      prisma.skill.count(),
      prisma.project.count(),
    ]);
    console.log(
      `Database ready: profile ES/EN, ${experiences} experience, ${education} education, ${categories} skill categories, ${skills} skills, ${projects} projects.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
