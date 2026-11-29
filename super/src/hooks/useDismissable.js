import { useEffect } from "react";

/**
 * Calls onDismiss when the user presses Escape or clicks outside `ref`
 * while `active` is true. Used by dropdown menus.
 */
export default function useDismissable(ref, active, onDismiss) {
  useEffect(() => {
    if (!active) return undefined;

    const onPointerDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onDismiss();
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") onDismiss();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [ref, active, onDismiss]);
}
