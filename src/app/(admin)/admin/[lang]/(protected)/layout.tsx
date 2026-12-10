import { redirect } from "next/navigation";

import { AdminShell } from "@/components/admin/admin-shell";
import { brandOf } from "@/components/brand";
import { getSiteIdentity } from "@/data/site";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { getAdminIdentity } from "@/lib/auth/authorization";

export default async function ProtectedAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const [{ lang }, identity] = await Promise.all([params, getAdminIdentity()]);
  if (!hasLocale(lang)) return null;
  if (!identity) redirect(`/admin/${lang}/login`);

  const copy = adminCopy[lang];
  const site = await getSiteIdentity(lang);

  return (
    <AdminShell
      locale={lang}
      brand={brandOf(site)}
      labels={{ brand: copy.brand, navigation: copy.navigation, preferences: copy.preferences }}
    >
      {children}
    </AdminShell>
  );
}
