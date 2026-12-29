// @vitest-environment happy-dom

import { act, useActionState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useParams: () => ({ lang: "es" }) }));

import { KeepFormValues, keepValues } from "./keep-form-values";
import { SaveBar } from "./save-bar";

let next = "success";

function Form() {
  const [state, action, pending] = useActionState(async () => ({ status: next }), { status: "idle" });
  return (
    <>
      <KeepFormValues />
      <form action={action} {...keepValues(state.status)}>
        <input name="email" defaultValue="saved@example.com" />
        <SaveBar label="Guardar" pendingLabel="Guardando" pending={pending} status={state.status} message={state.status === "idle" ? null : state.status} />
      </form>
    </>
  );
}

describe("admin forms", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.body.appendChild(document.createElement("div"));
    root = createRoot(container);
    await act(async () => root.render(<Form />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  const input = () => container.querySelector("input")!;
  const edit = (value: string) => act(async () => {
    input().value = value;
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
  const submit = (status: string) => act(async () => {
    next = status;
    container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });

  it("keeps what was typed when the save is rejected", async () => {
    await edit("wrong");
    expect(container.textContent).toContain("Cambios sin guardar");
    // happy-dom clears the fields even when the reset is cancelled, as no browser does.
    let kept = false;
    document.addEventListener("reset", (event) => { kept = event.defaultPrevented; }, { once: true });
    await submit("invalid");
    expect(kept).toBe(true);
    expect(container.textContent).toContain("Cambios sin guardar");
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("invalid");
  });

  it("returns to the saved values after a successful save, even after a rejection", async () => {
    await edit("wrong");
    await submit("invalid");
    await submit("success");
    expect(input().value).toBe("saved@example.com");
    expect(container.textContent).not.toContain("Cambios sin guardar");
    expect(container.querySelector('[role="status"]')?.textContent).toBe("success");
  });

  it("warns before leaving only while there are unsaved changes", async () => {
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    await edit("new@example.com");
    expect(leave()).toBe(true);
    await submit("success");
    expect(leave()).toBe(false);
  });
});
