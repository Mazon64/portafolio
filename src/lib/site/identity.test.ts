import { describe, expect, it } from "vitest";

import { fillTemplate, fillTemplates, firstName, formatCvLanguages, initialsOf, parseCvLanguages, shortName, siteMediaUrl } from "./identity";
import { inferSocialIcon } from "./social";

describe("site identity helpers", () => {
  it("derives short names, initials and first names", () => {
    expect(shortName("Ana María López García")).toBe("Ana López");
    expect(shortName("Ana López")).toBe("Ana López");
    expect(initialsOf("Ana López")).toBe("AL");
    expect(initialsOf("")).toBe("P");
    expect(firstName({ brandName: "Studio", fullName: "Ana López" })).toBe("Ana");
  });

  it("parses and formats CV languages line by line", () => {
    const items = parseCvLanguages("Español | Nativo\r\n\nInglés | B2 | técnico\nFrancés");
    expect(items).toEqual([
      { name: "Español", proficiency: "Nativo" },
      { name: "Inglés", proficiency: "B2 | técnico" },
      { name: "Francés", proficiency: "" },
    ]);
    expect(formatCvLanguages(items)).toBe("Español | Nativo\nInglés | B2 | técnico\nFrancés");
  });

  it("fills templates deeply and leaves unknown placeholders", () => {
    expect(fillTemplate("Hola {name} {other}", { name: "Ana" })).toBe("Hola Ana {other}");
    expect(fillTemplates({ a: ["{name}"], b: { c: "Sobre {name}" }, n: 1 }, { name: "Ana" })).toEqual({ a: ["Ana"], b: { c: "Sobre Ana" }, n: 1 });
    expect(siteMediaUrl("abc", "png")).toBe("/api/site-media/abc?format=png");
  });

  it("infers social icons from profile hosts only", () => {
    expect(inferSocialIcon("https://www.linkedin.com/in/someone/")).toBe("linkedin");
    expect(inferSocialIcon("https://twitter.com/someone")).toBe("x");
    expect(inferSocialIcon("https://notgithub.com.evil.example/")).toBeNull();
    expect(inferSocialIcon("not a url")).toBeNull();
  });
});
