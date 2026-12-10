import { render } from "react-email";
import { describe, expect, it } from "vitest";

import { OwnerAlertEmail, ownerAlertText, type OwnerAlertProps } from "./owner-alert";

const alert: OwnerAlertProps = {
  locale: "es",
  site: { brandName: "Ada Lovelace", initials: "AL", url: "https://portfolio.example", domain: "portfolio.example", logoPngUrl: null },
  marker: "/RESUMEN",
  title: "Tu resumen",
  intro: "Hay 6 cosas para revisar.",
  sections: [
    {
      title: "Correo importante",
      items: [{ title: '<img src=x onerror="alert(1)">Entrevista', detail: "Entrevista · Te invitan el lunes", href: "https://portfolio.example/admin/es/jobs/inbox" }],
      more: 5,
      link: { label: "Abrir Novedades", href: "https://portfolio.example/admin/es/jobs/inbox" },
    },
  ],
  action: { label: "Abrir el panel", href: "https://portfolio.example/admin/es" },
  settingsUrl: "https://portfolio.example/admin/es/settings#alerts",
};

describe("owner alert email", () => {
  it("renders sections and escapes text that came from outside", async () => {
    const html = await render(OwnerAlertEmail(alert));
    expect(html).toContain("Tu resumen");
    expect(html).toContain("PORTAFOLIO / AVISOS");
    expect(html).toContain("y 5 más");
    expect(html).toContain("https://portfolio.example/admin/es/settings#alerts");
    expect(html).toContain("&lt;img src=x");
    expect(html).not.toContain('<img src=x onerror="alert(1)">');
  });

  it("has a plain-text version with every link", () => {
    const text = ownerAlertText(alert);
    expect(text).toContain("CORREO IMPORTANTE");
    expect(text).toContain("https://portfolio.example/admin/es/jobs/inbox");
    expect(text).toContain("Abrir el panel: https://portfolio.example/admin/es");
    expect(text).toContain("Elegir qué avisos recibir: https://portfolio.example/admin/es/settings#alerts");
  });

  it("speaks English when asked", async () => {
    const html = await render(OwnerAlertEmail({ ...alert, locale: "en" }));
    expect(html).toContain("PORTFOLIO / ALERTS");
    expect(html).toContain("and 5 more");
  });
});
