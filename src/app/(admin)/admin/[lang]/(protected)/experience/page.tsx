import { PageHeader } from "@/components/admin/ui";
import { ExperienceForm, NewExperienceForm } from "./experience-form";
import { getAdminExperiences } from "@/data/admin/experience";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";

export default async function ExperiencePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const records = await getAdminExperiences();
  const copy = adminCopy[lang].experience;

  return <div><PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} /><div className="mt-12 space-y-6"><details className="group" open={records.length === 0}><summary className="cursor-pointer font-mono text-sm font-medium">+ {copy.create}</summary><div className="mt-4"><NewExperienceForm copy={copy} /></div></details>{records.map((record) => <details key={record.id} className="group"><summary className="cursor-pointer py-3 text-lg font-medium">{record.company} · {record.en.role}</summary><ExperienceForm experience={record} copy={copy} /></details>)}</div></div>;
}
