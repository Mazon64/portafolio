import { ImageResponse } from "next/og";

import { getShareImageAssets } from "@/data/share-image";
import { getSiteIdentity } from "@/data/site";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import type { SiteIdentity } from "@/lib/site/identity";

export type SharePage = "home" | "cv";

export const shareImageSize = { width: 1200, height: 630 };

export function shareImageAlt(identity: Pick<SiteIdentity, "fullName" | "title">, label?: string) {
  return [identity.fullName, identity.title, label].filter(Boolean).join(" · ");
}

const nameSizes = [128, 112, 96, 84, 72, 60, 48];

// The largest size at which the name takes one line, or two of up to 96 px, so the column
// never outgrows the card. Letters of the font are at most about 0.54 em wide on average.
export function nameSize(name: string, hasPhoto: boolean) {
  const width = hasPhoto ? 614 : 1072;
  return nameSizes.find((size) => {
    const capacity = Math.floor(width / (size * 0.54));
    let lines = 1;
    let used = 0;
    for (const { length } of name.trim().split(/\s+/)) {
      if (length > capacity) return false;
      if (used && used + 1 + length > capacity) {
        lines += 1;
        used = length;
      } else used += (used ? 1 : 0) + length;
    }
    return lines === 1 || (lines === 2 && size <= 96);
  }) ?? nameSizes.at(-1)!;
}

// Card shown when a public page is shared: the brand's charcoal, the name as large as it
// fits and the photo of the cover, if the owner shows it there.
export async function renderShareImage(locale: Locale, page: SharePage) {
  const [identity, assets, dictionary] = await Promise.all([getSiteIdentity(locale), getShareImageAssets(), getDictionary(locale)]);
  const eyebrow = page === "cv" ? dictionary.cv.eyebrow : identity.heroEyebrow;
  const size = nameSize(identity.fullName, Boolean(assets.photo));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "stretch",
          padding: 64,
          gap: 56,
          color: "#fafafa",
          backgroundColor: "#171717",
          backgroundImage: "linear-gradient(to right, rgba(250,250,250,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(250,250,250,0.045) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            {assets.logo ? (
              // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- Drawn into a PNG, not into the page.
              <img src={assets.logo} width={72} height={72} style={{ objectFit: "contain" }} />
            ) : (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 72, height: 72, borderRadius: 20, backgroundColor: "#fafafa", color: "#171717", fontSize: 28 }}>
                {identity.initials}
              </div>
            )}
            <div style={{ display: "flex", fontSize: 34, letterSpacing: -1.4 }}>
              {identity.brandName}
              <span style={{ color: "#a3a3a3" }}>.</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "block", lineClamp: 1, fontSize: 22, letterSpacing: 4, textTransform: "uppercase", color: "#a3a3a3" }}>{eyebrow}</div>
            <div style={{ display: "flex", marginTop: 20, fontSize: size, lineHeight: 0.98, letterSpacing: -size * 0.055, WebkitTextStroke: `${size * 0.02}px #fafafa` }}>
              {identity.fullName}
            </div>
            <div style={{ display: "block", lineClamp: 2, marginTop: 26, fontSize: 36, lineHeight: 1.2, letterSpacing: -0.8, color: "#d4d4d4" }}>{identity.title}</div>
            {identity.domain ? <div style={{ display: "flex", marginTop: 22, fontSize: 26, color: "#a3a3a3" }}>{identity.domain}</div> : null}
          </div>
        </div>
        {assets.photo ? (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- Drawn into a PNG, not into the page.
          <img src={assets.photo} width={402} height={502} style={{ objectFit: "cover", borderRadius: 36, border: "1px solid rgba(250,250,250,0.18)" }} />
        ) : null}
      </div>
    ),
    shareImageSize,
  );
}
