import { FormStatus, PageHeader } from "@/components/admin/ui";
import { JobsIntro } from "@/components/admin/jobs/jobs-intro";
import { JobsTabs } from "@/components/admin/jobs/jobs-tabs";
import { isJobSearchEnabled } from "@/lib/platform/features";
import { countActiveAgentTasks } from "@/data/agent-tasks";
import { jobSearchOverview } from "@/data/jobs";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { anyAiProviderConfigured } from "@/lib/ai/providers";

export default async function JobsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang].jobs;
  const [overview, activeTasks] = await Promise.all([jobSearchOverview(), countActiveAgentTasks()]);
  return (
    <div className="space-y-6">
      <JobsIntro><PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} help={copy.help} /></JobsIntro>
      <JobsTabs
        locale={lang}
        labels={copy.tabs}
        counts={{ opportunities: overview.newMatches, applications: overview.followUps, tasks: activeTasks, inbox: overview.pendingMail }}
      />
      {!(await isJobSearchEnabled()) ? <FormStatus tone="warning">{copy.disabled}</FormStatus> : null}
      {!overview.available ? <FormStatus tone="warning">{copy.schemaPending}</FormStatus> : null}
      {overview.available && !(await anyAiProviderConfigured()) ? <FormStatus tone="info">{copy.noAi}</FormStatus> : null}
      {overview.available ? children : null}
    </div>
  );
}
