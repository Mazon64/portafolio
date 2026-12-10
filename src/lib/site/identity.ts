// Pure identity helpers shared by the site, documents, emails and the admin.
export type SiteImage = { url: string; width: number; height: number };
export type SiteLogo = SiteImage & { mimeType: string; invertDark: boolean };
export type CvLanguage = { name: string; proficiency: string };

export type SiteIdentity = {
  brandName: string;
  initials: string;
  fullName: string;
  title: string;
  email: string | null;
  logo: SiteLogo | null;
  photo: SiteImage | null;
  hero: SiteImage | null;
  showPhotoInHero: boolean;
  heroEyebrow: string;
  heroHeading: string;
  metaTitle: string;
  metaDescription: string;
  cvLanguages: CvLanguage[];
  siteUrl: string | null;
  domain: string | null;
};

// "Ana María López García" → "Ana López"; "Ana López" → "Ana López".
export function shortName(fullName: string) {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return words.join(" ");
  return `${words[0]} ${words[words.length >= 4 ? 2 : words.length - 1]}`;
}

export function initialsOf(name: string) {
  const letters = name.trim().split(/\s+/).filter(Boolean).map((word) => word[0]!.toLocaleUpperCase());
  return (letters.length > 1 ? letters[0]! + letters[letters.length - 1]! : letters[0] ?? "P").slice(0, 3);
}

export function firstName(identity: Pick<SiteIdentity, "brandName" | "fullName">) {
  return (identity.fullName || identity.brandName).trim().split(/\s+/)[0] ?? "";
}

export function siteMediaUrl(id: string, format?: "png") {
  return `/api/site-media/${id}${format ? `?format=${format}` : ""}`;
}

export function fillTemplate(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

export function fillTemplates<T>(value: T, values: Record<string, string>): T {
  if (typeof value === "string") return fillTemplate(value, values) as T;
  if (Array.isArray(value)) return value.map((item) => fillTemplates(item, values)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fillTemplates(item, values)])) as T;
  return value;
}

// "Español | Lengua materna" per line.
export function parseCvLanguages(text: string): CvLanguage[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, ...rest] = line.split("|");
      return { name: name!.trim(), proficiency: rest.join("|").trim() };
    })
    .filter((item) => item.name);
}

export function formatCvLanguages(items: CvLanguage[]) {
  return items.map((item) => (item.proficiency ? `${item.name} | ${item.proficiency}` : item.name)).join("\n");
}
