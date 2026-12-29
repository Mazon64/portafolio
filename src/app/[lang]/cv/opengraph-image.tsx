import { notFound } from "next/navigation";

import { getSiteIdentity } from "@/data/site";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { renderShareImage, shareImageAlt, shareImageSize } from "@/lib/site/share-image";

export async function generateImageMetadata({ params }: { params: { lang: string } }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return [];
  const [identity, { cv }] = await Promise.all([getSiteIdentity(lang), getDictionary(lang)]);
  const alt = shareImageAlt(identity, cv.eyebrow);
  return [{ id: "card", alt, size: shareImageSize, contentType: "image/png" }];
}

export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return renderShareImage(lang, "cv");
}
