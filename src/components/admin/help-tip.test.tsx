// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const params = vi.hoisted(() => ({ lang: "es" }));
vi.mock("next/navigation", () => ({ useParams: () => params }));

import { HelpTip } from "./help-tip";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
beforeEach(() => { container = document.createElement("div"); document.body.append(container); root = createRoot(container); });
afterEach(() => { act(() => root.unmount()); container.remove(); document.body.innerHTML = ""; params.lang = "es"; });

describe("HelpTip", () => {
  it("names the trigger after its topic in the page's language", async () => {
    await act(async () => root.render(<HelpTip topic="GitHub">Texto</HelpTip>));
    expect(container.querySelector("button")?.getAttribute("aria-label")).toBe("Cómo funciona: GitHub");
    params.lang = "en";
    await act(async () => root.render(<HelpTip topic="GitHub">Text</HelpTip>));
    expect(container.querySelector("button")?.getAttribute("aria-label")).toBe("How it works: GitHub");
  });

  it("opens on demand and turns numbered lines into an ordered list", async () => {
    await act(async () => root.render(<HelpTip topic="Correo">{"1. Agrega tu dominio.\n2. Copia sus registros.\nEl webhook es opcional."}</HelpTip>));
    expect(document.querySelector("ol")).toBeNull();
    await act(async () => container.querySelector("button")!.click());
    const steps = [...document.querySelectorAll("ol li")].map((item) => item.textContent);
    expect(steps).toEqual(["Agrega tu dominio.", "Copia sus registros."]);
    expect(document.body.textContent).toContain("El webhook es opcional.");
  });
});
