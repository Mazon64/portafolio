import { ArrowUpRightIcon, MessageSquareTextIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AgentTaskLauncher } from "@/components/admin/jobs/agent-tasks";
import { SubmitButton } from "@/components/admin/submit-button";
import { BackLink, Badge, SectionCard } from "@/components/admin/ui";
import { formatDate, Meta, ScoreRing } from "@/components/admin/jobs/job-ui";
import { buttonVariants } from "@/components/ui/button";
import { agentTasksFor, listAgentRunners } from "@/data/agent-tasks";
import { getOpportunity } from "@/data/jobs";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { prepareApplicationAction, scoreOpportunityAction, setOpportunityStatusAction } from "../../actions";

export default async function OpportunityPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!hasLocale(lang) || !z.uuid().safeParse(id).success) notFound();
  const opportunity = await getOpportunity(id);
  if (!opportunity) notFound();
  const copy = adminCopy[lang].jobs;
  const o = copy.opportunities;
  const [tasks, runners] = await Promise.all([
    agentTasksFor({ opportunityId: opportunity.id, applicationId: opportunity.applicationId ?? undefined }).catch(() => []),
    listAgentRunners(),
  ]);
  const hidden = (status?: string) => (
    <>
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={opportunity.id} />
      {status ? <input type="hidden" name="status" value={status} /> : null}
    </>
  );

  return (
    <div className="space-y-6">
      <BackLink href={`/admin/${lang}/jobs`}>{o.back}</BackLink>
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex min-w-0 items-start gap-4">
          <ScoreRing score={opportunity.match?.score} label={o.notScored} />
          <div className="min-w-0">
          <Badge>{copy.opportunityStatuses[opportunity.status]}</Badge>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-balance sm:text-3xl">{opportunity.title}</h2>
          <p className="mt-1 text-lg font-medium">{opportunity.company}</p>
          <div className="mt-2">
            <Meta items={[opportunity.location, copy.workModes[opportunity.workMode], copy.portals[opportunity.portal], opportunity.salaryText, opportunity.sourceLabel && `${o.source}: ${opportunity.sourceLabel}`]} />
          </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {opportunity.applicationId ? (
            <Link href={`/admin/${lang}/jobs/applications/${opportunity.applicationId}`} className={buttonVariants()}>{o.openApplication}</Link>
          ) : (
            <form action={prepareApplicationAction}>{hidden()}<SubmitButton>{o.prepare}</SubmitButton></form>
          )}
          {opportunity.url ? (
            <a href={opportunity.url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>{o.open}<ArrowUpRightIcon aria-hidden="true" /></a>
          ) : null}
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <SectionCard title={o.descriptionTitle}>
          <div className="max-h-[48rem] overflow-y-auto pr-2 text-sm leading-7 whitespace-pre-line text-foreground/90">{opportunity.description}</div>
        </SectionCard>
        <div className="space-y-6">
          <SectionCard title={o.score}>
            {opportunity.match ? (
              <div className="space-y-4 text-sm leading-6">
                <p><span className="font-medium">{copy.recommendations[opportunity.match.recommendation]}.</span> {opportunity.match.summary}</p>
                {opportunity.match.strengths.length ? (
                  <div><p className="font-medium">{o.strengths}</p><ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">{opportunity.match.strengths.map((item) => <li key={item}>{item}</li>)}</ul></div>
                ) : null}
                {opportunity.match.gaps.length ? (
                  <div><p className="font-medium">{o.gaps}</p><ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">{opportunity.match.gaps.map((item) => <li key={item}>{item}</li>)}</ul></div>
                ) : null}
              </div>
            ) : <p className="text-sm text-muted-foreground">{o.notScored}</p>}
            <form action={scoreOpportunityAction} className="mt-4">{hidden()}<SubmitButton size="sm" variant="outline">{o.rescore}</SubmitButton></form>
          </SectionCard>
          <SectionCard title={copy.agents.title} description={copy.agents.description}>
            <div className="space-y-6">
              <div>
                <h3 className="mb-2 text-sm font-semibold">{copy.agents.kinds.evaluate_opportunity}</h3>
                <AgentTaskLauncher locale={lang} kind="evaluate_opportunity" opportunityId={opportunity.id} tasks={tasks} runners={runners} />
              </div>
              <div className="border-t border-border pt-5">
                <h3 className="mb-2 text-sm font-semibold">{copy.agents.kinds.prepare_application}</h3>
                <AgentTaskLauncher locale={lang} kind="prepare_application" opportunityId={opportunity.id} applicationId={opportunity.applicationId} tasks={tasks} runners={runners} />
              </div>
            </div>
          </SectionCard>
          <SectionCard title={o.requirements}>
            {opportunity.requirements.length ? (
              <ul className="space-y-2 text-sm leading-6">
                {opportunity.requirements.map((requirement, index) => (
                  <li key={index} className="flex gap-2"><Badge>{copy.requirementKinds[requirement.kind]}</Badge><span>{requirement.text}</span></li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">{o.noRequirements}</p>}
          </SectionCard>
          <div className="space-y-2 text-sm text-muted-foreground">
            {opportunity.postedAt ? <p>{o.posted}: {formatDate(opportunity.postedAt, lang)}</p> : null}
            {opportunity.deadlineAt ? <p>{o.deadline}: {formatDate(opportunity.deadlineAt, lang)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/${lang}/jobs/assistant?opportunity=${opportunity.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}><MessageSquareTextIcon />{o.askAssistant}</Link>
            {opportunity.status === "dismissed" ? (
              <form action={setOpportunityStatusAction}>{hidden("saved")}<SubmitButton size="sm" variant="outline">{o.restore}</SubmitButton></form>
            ) : opportunity.status !== "applied" ? (
              <form action={setOpportunityStatusAction}>{hidden("dismissed")}<SubmitButton size="sm" variant="ghost">{o.dismiss}</SubmitButton></form>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
