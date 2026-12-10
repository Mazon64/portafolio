import { GraduationCapIcon } from "lucide-react";

import { CreatePanel, monthLabel, RecordCard, RecordEmpty } from "@/components/admin/record-list";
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

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
      <div className="space-y-4">
        {records.length === 0 ? <RecordEmpty icon={<GraduationCapIcon />} title={copy.emptyTitle} description={copy.emptyDescription} /> : null}
        <CreatePanel label={copy.create} open={records.length === 0}>
          <NewEducationForm copy={copy} />
        </CreatePanel>
        {records.map((record) => (
          <RecordCard
            key={record.id}
            title={(lang === "es" ? record.esDegree : record.enDegree) || record.enDegree}
            meta={`${record.institution} · ${monthLabel(record.startDate, lang)} – ${record.isCurrent ? copy.present : monthLabel(record.endDate, lang)}`}
            flags={[...(!record.showOnPortfolio ? [copy.hiddenPortfolio] : []), ...(!record.showOnCv ? [copy.hiddenCv] : [])]}
          >
            <EducationForm education={record} copy={copy} />
          </RecordCard>
        ))}
      </div>
    </div>
  );
}
