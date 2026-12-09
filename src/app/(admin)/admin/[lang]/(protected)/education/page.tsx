import { PageHeader } from "@/components/admin/ui";
import { getAdminEducation } from "@/data/admin/education";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { EducationForm, NewEducationForm } from "./education-form";

export default async function EducationPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const records = await getAdminEducation();
  const copy = adminCopy[lang].education;

  return <div><PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} /><div className="mt-12 space-y-6"><details open={records.length === 0}><summary className="cursor-pointer font-mono text-sm font-medium">+ {copy.create}</summary><div className="mt-4"><NewEducationForm copy={copy} /></div></details>{records.map((record) => <details key={record.id}><summary className="cursor-pointer py-3 text-lg font-medium">{record.institution} · {record.enDegree}</summary><EducationForm education={record} copy={copy} /></details>)}</div></div>;
}
