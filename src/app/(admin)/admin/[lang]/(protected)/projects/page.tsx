import { RecordCard } from "@/components/admin/record-list";
import { PageHeader } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { getAdminProjects } from "@/data/admin/projects";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { ProjectForm } from "./project-form";
import { DeleteForm } from "@/components/admin/delete-form";
import { deleteProjectAction } from "./actions";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { projectIntegrationCopy } from "@/i18n/project-integration";
import { projectIntegrationEnabled } from "@/lib/projects/configuration";
import { platformValue } from "@/lib/platform/settings";
import { Suspense } from "react";
import { listRepositoryCandidates } from "@/data/admin/project-integration";
import { PortfolioPilot, RepositoryCandidateList } from "./integration-panel";
import type { Locale } from "@/i18n/config";

async function appInstallUrl() {
  const slug = await platformValue("GITHUB_APP_SLUG");
  return slug && /^[a-z0-9-]{1,100}$/.test(slug) ? `https://github.com/apps/${slug}/installations/new` : null;
}

async function Candidates({ locale }: { locale: Locale }) {
  let data;
  try { data = await listRepositoryCandidates(); } catch { data = { candidates: [], warnings: ["UNAVAILABLE"] }; }
  const installUrl = await appInstallUrl();
  return <RepositoryCandidateList locale={locale} copy={projectIntegrationCopy[locale]} enabled={await projectIntegrationEnabled()} data={data} installUrl={installUrl} />;
}

export default async function ProjectsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const projects = await getAdminProjects();
  const copy = adminCopy[lang].projects;
  return <div>
    <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
    <PortfolioPilot locale={lang} copy={projectIntegrationCopy[lang]} enabled={await projectIntegrationEnabled()} installUrl={await appInstallUrl()} />
    <Suspense fallback={<p className="my-6 text-sm text-muted-foreground">{projectIntegrationCopy[lang].working}</p>}><Candidates locale={lang} /></Suspense>
    <div className="space-y-3">
      {projects.map((project) => <RecordCard key={project.id} title={project[lang].name || project.en.name} meta={project.techStack} flags={[copy.statuses[project.status]]}>
        <Link href={`/admin/${lang}/projects/${project.id}`} className={buttonVariants({ variant: "outline", className: "mb-5" })}>{projectIntegrationCopy[lang].manage}<ArrowRightIcon aria-hidden="true" /></Link>
        {project.integrationManaged ? <DeleteForm action={deleteProjectAction} id={project.id} updatedAt={project.updatedAt} label={copy.remove} confirmText={copy.confirmDelete} messages={copy.deleteStatus} /> : <ProjectForm project={project} copy={copy} />}
      </RecordCard>)}
    </div>
  </div>;
}
