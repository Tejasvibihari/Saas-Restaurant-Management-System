import { useCallback, useRef } from "react";
import { prefersReducedMotion, spawnGradientBurst } from "../lib/gradientBurst";

/**
 * Click-to-expand gradient for any element.
 *
 *   const burst = useGradientBurst({ opacity: 0.3 });
 *   <div ref={burst.ref} onPointerDown={burst.onPointerDown}
 *        className="relative isolate overflow-hidden ..." />
 *
 * Prefer the ready-made <Button /> and <DashboardCard /> from
 * src/components/ui, which already use this hook.
 *
 * Options
 *   opacity   peak opacity (0-1). ~0.3 for large cards, ~0.8 for buttons.
 *   duration  total animation time in ms.
 *   ignore    CSS selector. Pointer-downs on matching children inside the
 *             host do NOT trigger the burst (so typing in an input or
 *             pressing an inner button doesn't flash the whole card).
 *             Pass null to disable.
 */
export const DEFAULT_IGNORE = "input, textarea, select, button, a, label, [data-no-burst]";

export default function useGradientBurst({
  opacity = 0.35,
  duration = 900,
  ignore = DEFAULT_IGNORE,
} = {}) {
  const ref = useRef(null);

  const onPointerDown = useCallback(
    (e) => {
      const host = ref.current;
      if (!host) return;
      if (e.button !== undefined && e.button !== 0) return; // primary button only
      if (prefersReducedMotion()) return;

      if (ignore) {
        const hit = e.target.closest?.(ignore);
        if (hit && hit !== host && host.contains(hit)) return;
      }

      spawnGradientBurst(host, e.clientX, e.clientY, { opacity, duration });
    },
    [opacity, duration, ignore],
  );

  return { ref, onPointerDown };
}
