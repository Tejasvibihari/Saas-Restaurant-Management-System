import { useCallback, useRef } from "react";
import { prefersReducedMotion, spawnGradientBurst } from "../lib/gradientBurst";

/**
 * Click "water wave" for any element: one soft ring of color travels from the
 * cursor to the walls of the element and dissolves.
 */
export const DEFAULT_IGNORE = "input, textarea, select, button, a, label, [data-no-burst]";

export default function useGradientBurst({
  opacity = 0.6,
  duration,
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
