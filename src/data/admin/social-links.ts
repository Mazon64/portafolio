import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth/authorization";
import { getPrisma } from "@/lib/prisma";

export type AdminSocialLink = { id: string; updatedAt: string; slug: string; label: string; detail: string; url: string; iconKey: string; showOnPortfolio: boolean; order: number };
export type SocialLinkInput = { id?: string; updatedAt?: string; label: string; detail: string | null; url: string; iconKey: string | null; showOnPortfolio: boolean; order: number };

export async function getAdminSocialLinks(): Promise<AdminSocialLink[]> {
  await requireAdmin();
  const rows = await getPrisma().socialLink.findMany({
    where: { profile: { slug: "main-profile" } },
    orderBy: [{ order: "asc" }, { slug: "asc" }],
    select: { id: true, updatedAt: true, slug: true, label: true, detail: true, url: true, iconKey: true, showOnPortfolio: true, order: true },
  });
  return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString(), detail: row.detail ?? "", iconKey: row.iconKey ?? "" }));
}

function slugify(label: string) {
  return label.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "link";
}

export async function saveAdminSocialLink(input: SocialLinkInput): Promise<{ id: string; updatedAt: string } | null> {
  await requireAdmin();
  const data = { label: input.label, detail: input.detail, url: input.url, iconKey: input.iconKey, showOnPortfolio: input.showOnPortfolio, order: input.order };
  return getPrisma().$transaction(async (tx) => {
    if (input.id && input.updatedAt) {
      const result = await tx.socialLink.updateMany({ where: { id: input.id, updatedAt: new Date(input.updatedAt) }, data });
      if (result.count !== 1) return null;
      const row = await tx.socialLink.findUniqueOrThrow({ where: { id: input.id }, select: { id: true, updatedAt: true } });
      return { id: row.id, updatedAt: row.updatedAt.toISOString() };
    }
    const profile = await tx.profile.findUniqueOrThrow({ where: { slug: "main-profile" }, select: { id: true } });
    const base = slugify(input.label);
    const taken = new Set((await tx.socialLink.findMany({ where: { profileId: profile.id, slug: { startsWith: base } }, select: { slug: true } })).map((row) => row.slug));
    let slug = base;
    for (let suffix = 2; taken.has(slug); suffix += 1) slug = `${base}-${suffix}`;
    try {
      const row = await tx.socialLink.create({ data: { ...data, profileId: profile.id, slug }, select: { id: true, updatedAt: true } });
      return { id: row.id, updatedAt: row.updatedAt.toISOString() };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
      throw error;
    }
  });
}

export async function deleteAdminSocialLink(id: string, updatedAt: string): Promise<boolean> {
  await requireAdmin();
  const result = await getPrisma().socialLink.deleteMany({ where: { id, updatedAt: new Date(updatedAt) } });
  return result.count === 1;
}
