import { ArrowUpRightIcon } from "lucide-react";

import type { ProfileDto } from "@/data/portfolio.types";
import type { Locale } from "@/i18n/config";

import { ContactForm } from "./contact-form";
import { SocialIcon } from "./social-icon";

type ContactCopy = {
  number: string;
  title: string;
  email: string;
  socialTitle: string;
  newTab: string;
  form: {
    name: string;
    email: string;
    message: string;
    send: string;
    sending: string;
    success: string;
    error: string;
  };
};

export function ContactSection({
  profile,
  copy,
  locale,
}: {
  profile: ProfileDto;
  copy: ContactCopy;
  locale: Locale;
}) {
  const socialLinks = profile.socialLinks.map((link) => ({
    ...link,
    href: link.url,
    external: true,
  }));

  if (profile.email) {
    socialLinks.push({
      slug: "email",
      url: `mailto:${profile.email}`,
      href: `mailto:${profile.email}`,
      label: copy.email,
      detail: profile.email,
      iconKey: "email",
      external: false,
    });
  }

  return (
    <section
      id="contact"
      data-glow
      className="glow scroll-mt-16 overflow-clip rounded-t-[2rem] bg-foreground text-background sm:rounded-t-[3rem]"
    >
      <div className="mx-auto grid w-full max-w-[96rem] gap-14 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:px-12">
        <div>
          <div className="reveal">
            <span className="flex items-center gap-3 font-mono text-xs text-background/70">
              /{copy.number}
              <span aria-hidden="true" className="h-px w-12 bg-background/25" />
            </span>
            <h2 className="mt-5 text-balance font-heading text-5xl font-semibold tracking-[-0.05em] sm:text-6xl lg:text-7xl">
              {copy.title}
            </h2>
            <p className="mt-6 max-w-md text-pretty text-lg leading-8 text-background/75">
              {profile.contactText}
            </p>
          </div>

          {socialLinks.length > 0 && (
            <div className="reveal mt-12">
              <p className="font-mono text-xs tracking-[0.18em] text-background/70 uppercase">
                {copy.socialTitle}
              </p>
              <ul className="mt-3 divide-y divide-background/15 border-y border-background/15">
                {socialLinks.map(({ slug, href, label, detail, iconKey, external }) => (
                  <li key={slug}>
                    <a
                      href={href}
                      target={external ? "_blank" : undefined}
                      rel={external ? "noreferrer" : undefined}
                      className="group flex min-h-18 items-center gap-4 rounded-lg py-3 transition-[padding,background-color] duration-400 ease-swift hover:bg-background/10 hover:px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/70"
                    >
                      <SocialIcon iconKey={iconKey} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-heading text-lg font-semibold">{label}</span>
                        {detail && <span className="block text-sm break-all text-background/70">{detail}</span>}
                      </span>
                      <ArrowUpRightIcon
                        className="size-5 shrink-0 text-background/60 transition-[translate,color] duration-300 ease-swift group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-background"
                        aria-hidden="true"
                      />
                      {external && <span className="sr-only">{copy.newTab}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="reveal">
          <ContactForm copy={copy.form} locale={locale} />
        </div>
      </div>
    </section>
  );
}
