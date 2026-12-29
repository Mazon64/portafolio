import { flushSync } from "react-dom";

// Changes the theme inside a view transition that opens from the control used, so the
// whole page moves as one instead of flashing. Without support, or when the visitor
// prefers less motion, the change is immediate.
export function withThemeTransition(change: () => void, origin?: Element | null) {
  if (typeof document.startViewTransition !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    change();
    return;
  }
  const root = document.documentElement;
  const box = origin?.getBoundingClientRect();
  if (box?.width) {
    root.style.setProperty("--theme-x", `${box.left + box.width / 2}px`);
    root.style.setProperty("--theme-y", `${box.top + box.height / 2}px`);
  }
  root.dataset.themeTransition = "";
  const transition = document.startViewTransition(() => flushSync(change));
  const finish = () => { delete root.dataset.themeTransition; };
  transition.ready.catch(() => undefined);
  transition.finished.then(finish, finish);
}
