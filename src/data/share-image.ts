import "server-only";

import { unstable_cache } from "next/cache";

import { getPrisma } from "@/lib/prisma";
import { shareLogo, sharePhoto } from "@/lib/site/media";

export type ShareImageAssets = { logo: string | null; photo: string | null };

// Logo and photo as data URIs: the card renderer reads neither WebP nor stored files.
async function queryShareImageAssets(): Promise<ShareImageAssets> {
  const settings = await getPrisma().siteSettings.findUnique({
    where: { key: "main" },
    select: { showPhotoInHero: true, logoInvertDark: true, logo: { select: { bytes: true } }, photo: { select: { bytes: true } } },
  });
  const [logo, photo] = await Promise.all([
    settings?.logo ? shareLogo(settings.logo.bytes, settings.logoInvertDark) : null,
    settings?.photo && settings.showPhotoInHero ? sharePhoto(settings.photo.bytes) : null,
  ]);
  return { logo, photo };
}

const getCachedShareImageAssets = unstable_cache(queryShareImageAssets, ["share-image"], { tags: ["portfolio"], revalidate: 300 });

// The card is still useful with text only, so a missing image never breaks it.
export async function getShareImageAssets(): Promise<ShareImageAssets> {
  return getCachedShareImageAssets().catch(() => ({ logo: null, photo: null }));
}
