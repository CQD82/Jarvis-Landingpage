import type { PointerEvent } from "react";

/**
 * Writes the pointer position (relative to the element) into the --mx/--my
 * custom properties that drive the .holo-card spotlight. A style write per
 * move, no React state, so no re-renders.
 */
let pending = 0;

export function trackPointer(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  const { clientX, clientY } = e;
  // One layout read + style write per frame, however fast the pointer moves.
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${clientX - rect.left}px`);
    el.style.setProperty("--my", `${clientY - rect.top}px`);
  });
}
