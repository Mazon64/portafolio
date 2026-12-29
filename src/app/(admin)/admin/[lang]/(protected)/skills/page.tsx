import { BracesIcon } from "lucide-react";

import { CreatePanel, RecordCard, RecordEmpty } from "@/components/admin/record-list";
import { Badge, PageHeader, SectionCard } from "@/components/admin/ui";
import { getAdminSkillCategories } from "@/data/admin/skills";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { CategoryForm, NewCategoryForm, NewSkillForm, SkillForm } from "./skills-form";

export default async function SkillsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const categories = await getAdminSkillCategories();
  const copy = adminCopy[lang].skills;
  const flags = (item: { showOnPortfolio: boolean; showOnCv: boolean }) => [...(!item.showOnPortfolio ? [copy.hiddenPortfolio] : []), ...(!item.showOnCv ? [copy.hiddenCv] : [])];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
      {categories.length === 0 ? <RecordEmpty icon={<BracesIcon />} title={copy.emptyTitle} description={copy.emptyDescription} /> : null}
      <CreatePanel label={copy.createCategory} open={categories.length === 0}>
        <NewCategoryForm copy={copy} />
      </CreatePanel>
      {categories.map((category) => (
        <SectionCard
          key={category.id}
          title={(lang === "es" ? category.esTitle : category.enTitle) || category.enTitle}
          description={`${category.skills.length} ${category.skills.length === 1 ? copy.skillOne : copy.skillMany}`}
          actions={flags(category).length ? <div className="flex flex-wrap gap-1.5">{flags(category).map((flag) => <Badge key={flag} tone="info">{flag}</Badge>)}</div> : null}
        >
          <div className="grid items-start gap-3 md:grid-cols-2">
            <RecordCard title={copy.editCategory} className="bg-muted/30 md:col-span-2">
              <CategoryForm category={category} copy={copy} />
            </RecordCard>
            {category.skills.length === 0 ? <p className="px-1 text-sm text-muted-foreground md:col-span-2">{copy.noSkills}</p> : null}
            {category.skills.map((skill) => (
              <RecordCard key={skill.id} className="md:open:col-span-2" title={(lang === "es" ? skill.esName : skill.enName) || skill.enName} meta={skill.iconKey || undefined} flags={flags(skill)}>
                <SkillForm skill={skill} categoryId={category.id} copy={copy} />
              </RecordCard>
            ))}
            <div className="md:col-span-2">
              <CreatePanel label={copy.createSkill} open={false}>
              <NewSkillForm categoryId={category.id} copy={copy} />
            </CreatePanel>
            </div>
          </div>
        </SectionCard>
      ))}
    </div>
  );
}
