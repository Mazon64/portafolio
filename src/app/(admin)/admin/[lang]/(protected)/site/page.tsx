import { FormStatus, PageHeader, SectionCard } from "@/components/admin/ui";
import { isCmsWriteEnabled } from "@/config/env";
import { getAdminProfile } from "@/data/admin/profile";
import { getAdminSiteSettings } from "@/data/admin/site";
import { getSiteIdentity } from "@/data/site";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { AppearanceForm } from "./appearance-form";
import { MediaField } from "./media-field";

export default async function AdminSitePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;

  const [settings, profile, identity] = await Promise.all([getAdminSiteSettings(), getAdminProfile(), getSiteIdentity(lang)]);
  const copy = adminCopy[lang];
  const enabled = isCmsWriteEnabled() && settings.available;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={copy.appearance.eyebrow} title={copy.appearance.title} description={copy.appearance.description} />
      {!settings.available ? <FormStatus tone="warning">{copy.appearance.status.unavailable}</FormStatus> : null}
      {settings.available && !isCmsWriteEnabled() ? <FormStatus tone="info">{copy.common.readOnly}</FormStatus> : null}

      <SectionCard id="images" title={copy.appearance.imagesTitle} description={copy.appearance.imagesDescription}>
        <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-[10rem_14rem_minmax(0,1fr)]">
          <MediaField kind="logo" title={copy.appearance.logoTitle} description={copy.appearance.logoDescription} image={settings.logo} copy={copy.media} enabled={enabled} />
          <MediaField kind="photo" title={copy.photo.title} description={copy.photo.description} image={settings.photo} copy={copy.media} enabled={enabled} shape="portrait" />
          <div className="sm:col-span-2 xl:col-span-1">
            <MediaField kind="hero" title={copy.appearance.heroImage} description={copy.appearance.heroImageHint} image={settings.hero} copy={copy.media} enabled={enabled} shape="landscape" />
          </div>
        </div>
      </SectionCard>

      <AppearanceForm
        settings={settings}
        profile={{ fullName: profile.fullName, title: { es: profile.es.title, en: profile.en.title } }}
        domain={identity.domain}
        locale={lang}
        copy={copy.appearance}
        enabled={enabled}
      />
    </div>
  );
}
