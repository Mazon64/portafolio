import { FormStatus, PageHeader } from "@/components/admin/ui";
import { JobsTabs } from "@/components/admin/jobs/jobs-tabs";
import { isJobSearchEnabled } from "@/lib/platform/features";
import { jobSearchOverview } from "@/data/jobs";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { anyAiProviderConfigured } from "@/lib/ai/providers";

export default async function JobsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang].jobs;
  const overview = await jobSearchOverview();
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
      <JobsTabs
        locale={lang}
        labels={copy.tabs}
        counts={{ opportunities: overview.newMatches, applications: overview.followUps, inbox: overview.pendingMail }}
      />
      {!(await isJobSearchEnabled()) ? <FormStatus tone="warning">{copy.disabled}</FormStatus> : null}
      {!overview.available ? <FormStatus tone="warning">{copy.schemaPending}</FormStatus> : null}
      {overview.available && !(await anyAiProviderConfigured()) ? <FormStatus tone="info">{copy.noAi}</FormStatus> : null}
      {overview.available ? children : null}
    </div>
  );
}
