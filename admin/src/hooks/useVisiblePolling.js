import { useEffect, useRef } from "react";

/**
 * Calls `callback` every `intervalMs` while the browser tab is visible, and
 * once straight away when the tab becomes visible again. A screen left open
 * in a background tab then stops hitting the API (and re-rendering) every few
 * seconds. Not for alerts that must keep running in the background, such as
 * the new-order sound or KOT auto-printing.
 */
export default function useVisiblePolling(callback, intervalMs) {
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    let timer = null;
    const tick = () => callbackRef.current?.();
    const start = () => {
      if (timer) return;
      timer = setInterval(tick, intervalMs);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        tick();
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);
}
