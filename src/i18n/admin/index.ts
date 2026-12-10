import type { Locale } from "../config";

import { contentCopy } from "./content";
import { documentsCopy } from "./documents";
import { jobsCopy } from "./jobs";
import { shellCopy } from "./shell";
import { siteCopy } from "./site";
import { systemCopy } from "./system";

function compose<L extends Locale>(locale: L) {
  return {
    ...shellCopy[locale],
    ...contentCopy[locale],
    ...documentsCopy[locale],
    ...jobsCopy[locale],
    ...siteCopy[locale],
    ...systemCopy[locale],
  };
}

export const adminCopy = { es: compose("es"), en: compose("en") };

export type AdminCopy = (typeof adminCopy)[Locale];
export type AdminStatusCopy = AdminCopy["common"]["status"];
