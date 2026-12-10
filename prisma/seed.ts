import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { Locale, PrismaClient } from "../src/generated/prisma/client";

// Starter content for a new installation. Everything here is a placeholder that
// the owner replaces from /admin (Profile, Appearance, Experience…). The seed is
// create-only: when a profile already exists it changes nothing, so running it
// against a database with real content is always safe.
const starterProfile = {
  slug: "main-profile",
  fullName: "Tu nombre",
  email: null,
  translations: [
    {
      locale: Locale.ES,
      title: "Tu profesión",
      longBio: "Escribe aquí una presentación breve: qué haces, con qué tecnologías trabajas y qué tipo de proyectos te interesan. Puedes editar este texto desde el panel de administración.",
      contactText: "¿Quieres hablar sobre una oportunidad, una colaboración o un proyecto? Cuéntame los detalles y te responderé lo antes posible.",
    },
    {
      locale: Locale.EN,
      title: "Your profession",
      longBio: "Write a short introduction here: what you do, the technologies you work with and the kind of projects you are interested in. You can edit this text from the admin panel.",
      contactText: "Would you like to discuss an opportunity, a collaboration or a project? Share the details and I will get back to you as soon as possible.",
    },
  ],
};

function getConnectionString() {
  const connectionString = process.env.DIRECT_URL;
  if (!connectionString) {
    throw new Error("DIRECT_URL is required to seed the database.");
  }
  return connectionString;
}

async function main() {
  const adapter = new PrismaPg({ connectionString: getConnectionString() });
  const prisma = new PrismaClient({ adapter });

  try {
    const existing = await prisma.profile.findUnique({
      where: { slug: starterProfile.slug },
      select: { id: true },
    });
    if (existing) {
      console.info("A profile already exists; the seed left the database unchanged.");
      return;
    }

    const { translations, ...profile } = starterProfile;
    // The epoch marks "never saved": the admin dashboard keeps the profile step
    // pending until the owner saves their own details once.
    await prisma.profile.create({
      data: { ...profile, updatedAt: new Date(0), translations: { create: translations } },
    });
    console.info("Created a starter profile. Sign in to /admin to complete it.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
