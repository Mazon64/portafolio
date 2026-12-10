// Brand icons available for social links (rendered by components/portfolio/social-icon).
export const socialIconKeys = ["bluesky", "dev", "discord", "facebook", "github", "instagram", "linkedin", "mastodon", "medium", "stackoverflow", "threads", "tiktok", "x", "youtube"] as const;

const hostIcons: Array<[RegExp, string]> = [
  [/(^|\.)github\.com$/, "github"],
  [/(^|\.)linkedin\.com$/, "linkedin"],
  [/(^|\.)(x|twitter)\.com$/, "x"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "youtube"],
  [/(^|\.)bsky\.app$/, "bluesky"],
  [/(^|\.)dev\.to$/, "dev"],
  [/(^|\.)discord\.(gg|com)$/, "discord"],
  [/(^|\.)facebook\.com$/, "facebook"],
  [/(^|\.)medium\.com$/, "medium"],
  [/(^|\.)stackoverflow\.com$/, "stackoverflow"],
  [/(^|\.)threads\.(net|com)$/, "threads"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
];

// Picks a brand icon from a profile URL when none was chosen explicitly.
export function inferSocialIcon(url: string): string | null {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return hostIcons.find(([pattern]) => pattern.test(host))?.[1] ?? null;
  } catch {
    return null;
  }
}
