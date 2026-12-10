import { BriefcaseBusinessIcon } from "lucide-react";

import { CreatePanel, monthLabel, RecordCard, RecordEmpty } from "@/components/admin/record-list";
import { PageHeader } from "@/components/admin/ui";
import { getAdminExperiences } from "@/data/admin/experience";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { ExperienceForm, NewExperienceForm } from "./experience-form";

export default async function ExperiencePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const records = await getAdminExperiences();
  const copy = adminCopy[lang].experience;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
      <div className="space-y-4">
        {records.length === 0 ? <RecordEmpty icon={<BriefcaseBusinessIcon />} title={copy.emptyTitle} description={copy.emptyDescription} /> : null}
        <CreatePanel label={copy.create} open={records.length === 0}>
          <NewExperienceForm copy={copy} />
        </CreatePanel>
        {records.map((record) => (
          <RecordCard
            key={record.id}
            title={record[lang].role || record.en.role}
            meta={`${record.company} · ${monthLabel(record.startDate, lang)} – ${record.isCurrent ? copy.present : monthLabel(record.endDate, lang)}`}
            flags={[...(!record.showOnPortfolio ? [copy.hiddenPortfolio] : []), ...(!record.showOnCv ? [copy.hiddenCv] : [])]}
          >
            <ExperienceForm experience={record} copy={copy} />
          </RecordCard>
        ))}
      </div>
    </div>
  );
}
