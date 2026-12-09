import Image from "next/image";

import type { SiteIdentity } from "@/lib/site/identity";
import { cn } from "@/lib/utils";

export type BrandIdentity = Pick<SiteIdentity, "brandName" | "initials" | "logo">;

// Uploaded logo, or a monogram with the configured initials.
export function BrandMark({ brand, className = "size-10" }: { brand: BrandIdentity; className?: string }) {
  if (brand.logo) {
    return (
      <Image
        src={brand.logo.url}
        alt=""
        aria-hidden="true"
        width={brand.logo.width}
        height={brand.logo.height}
        unoptimized
        className={cn("shrink-0 object-contain", brand.logo.invertDark && "dark:invert", className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center rounded-[28%] bg-foreground font-mono text-[0.78rem] font-semibold tracking-tight text-background", className)}
    >
      {brand.initials}
    </span>
  );
}

export function BrandLogo({ brand }: { brand: BrandIdentity }) {
  return (
    <span className="inline-flex items-center gap-3 text-foreground" aria-label={brand.brandName}>
      <BrandMark brand={brand} />
      <span aria-hidden="true" className="font-heading text-[1.05rem] font-medium leading-none tracking-[-0.045em]">
        {brand.brandName}<span className="text-muted-foreground">.</span>
      </span>
    </span>
  );
}

export function brandOf(identity: SiteIdentity): BrandIdentity {
  return { brandName: identity.brandName, initials: identity.initials, logo: identity.logo };
}
