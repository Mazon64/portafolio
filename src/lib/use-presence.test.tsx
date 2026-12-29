// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

import { usePresence } from "./use-presence";

function Panel({ open }: { open: boolean }) {
  const element = useRef<HTMLDivElement>(null);
  return usePresence(open, element) ? <div ref={element} id="panel" /> : null;
}

it("stays mounted until its closing animation ends", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<Panel open />));
  let finish = () => {};
  Object.assign(document.getElementById("panel")!, { getAnimations: () => [{ finished: new Promise<void>((resolve) => { finish = resolve; }) }] });
  await act(async () => root.render(<Panel open={false} />));
  expect(document.getElementById("panel")).not.toBeNull();
  await act(async () => finish());
  expect(document.getElementById("panel")).toBeNull();
  await act(async () => root.unmount());
});
