import { FormStatus, PageHeader, SectionCard } from "@/components/admin/ui";
import { isCmsWriteEnabled } from "@/config/env";
import { getAdminProfile } from "@/data/admin/profile";
import { getAdminSiteSettings } from "@/data/admin/site";
import { getAdminSocialLinks } from "@/data/admin/social-links";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { MediaField } from "../site/media-field";
import { ProfileForm } from "./profile-form";
import { SocialLinksEditor } from "./social-links-editor";

export default async function AdminProfilePage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;

  const [profile, socialLinks, site] = await Promise.all([getAdminProfile(), getAdminSocialLinks(), getAdminSiteSettings()]);
  const copy = adminCopy[lang];
  const enabled = isCmsWriteEnabled();

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={copy.profile.eyebrow} title={copy.profile.title} description={copy.profile.description} />
      {!enabled ? <FormStatus tone="info">{copy.common.readOnly}</FormStatus> : null}

      <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <SectionCard id="photo" title={copy.photo.title} description={copy.photo.description}>
          {site.available ? (
            <MediaField kind="photo" title={copy.photo.title} image={site.photo} copy={copy.media} enabled={enabled} shape="portrait" />
          ) : (
            <FormStatus tone="warning">{copy.media.status.unavailable}</FormStatus>
          )}
        </SectionCard>
        <ProfileForm profile={profile} locale={lang} copy={copy.profile} enabled={enabled} />
      </div>

      <SectionCard id="links" title={copy.socialLinks.title} description={copy.socialLinks.description}>
        <SocialLinksEditor links={socialLinks} copy={copy.socialLinks} enabled={enabled} />
      </SectionCard>
    </div>
  );
}
