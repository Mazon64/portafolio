import { BotIcon } from "lucide-react";

import { AgentTaskList, RunnerStatus } from "@/components/admin/jobs/agent-tasks";
import { formatDate } from "@/components/admin/jobs/job-ui";
import { EmptyState, FormStatus, SectionCard } from "@/components/admin/ui";
import { listAgentRunners, listAgentTasks } from "@/data/agent-tasks";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { isMcpEnabled } from "@/lib/platform/features";

export default async function AgentTasksPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang].jobs.agents;
  const [tasks, runners, enabled] = await Promise.all([listAgentTasks(), listAgentRunners(), isMcpEnabled()]);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4">
        {!enabled ? <FormStatus tone="info">{copy.result["assistants-off"]}</FormStatus> : null}
        {tasks.length ? <AgentTaskList locale={lang} tasks={tasks} /> : <EmptyState icon={<BotIcon />} title={copy.emptyTitle} description={copy.emptyDescription} />}
        {tasks.some((task) => task.status === "pending" || task.status === "running") ? <p className="text-xs text-muted-foreground">{copy.refreshing}</p> : null}
      </div>
      <SectionCard title={copy.runnerTitle} description={copy.runnerDescription}>
        <div className="space-y-3">
          <RunnerStatus locale={lang} runners={runners} />
          {runners.length ? (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {runners.map((runner) => (
                <li key={runner.name}>{runner.name} · {copy.lastSeen} {formatDate(runner.lastSeenAt, lang, true)}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </SectionCard>
    </div>
  );
}
