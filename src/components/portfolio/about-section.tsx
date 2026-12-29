import { PortfolioSection } from "./portfolio-section";

export function AboutSection({
  copy,
  biography,
}: {
  copy: { number: string; title: string };
  biography: string;
}) {
  const [lead, ...rest] = biography.split(/\n+/).filter((paragraph) => paragraph.trim());
  return (
    <PortfolioSection id="about" copy={copy} layout="split">
      <div className="max-w-3xl space-y-6 text-lg leading-8 text-muted-foreground">
        <p className="reveal text-pretty font-heading text-xl leading-9 text-foreground sm:text-2xl sm:leading-10">{lead}</p>
        {rest.map((paragraph, index) => (
          <p key={`biography-${index}`} className="reveal text-pretty">{paragraph}</p>
        ))}
      </div>
    </PortfolioSection>
  );
}
