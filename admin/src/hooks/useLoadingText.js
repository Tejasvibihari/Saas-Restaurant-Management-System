import { useEffect, useState } from "react";

/**
 * Returns the text to show while something is loading.
 *
 * - `text` can be a string or an array of strings.
 * - With an array, the message advances every `interval` ms while `active`
 *   is true, e.g. ["Signing in…", "Verifying your details…", "Almost there…"].
 * - By default it stays on the last message; pass `loop: true` to start over.
 * - Resets to the first message whenever `active` becomes false.
 */
export default function useLoadingText(
  active,
  text,
  { interval = 1800, loop = false } = {},
) {
  const messages = (Array.isArray(text) ? text : [text]).filter(Boolean);
  const count = messages.length;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!active || count < 2) {
      setIndex(0);
      return undefined;
    }

    const id = setInterval(() => {
      setIndex((i) => {
        if (i + 1 < count) return i + 1;
        return loop ? 0 : i;
      });
    }, interval);

    return () => clearInterval(id);
  }, [active, count, interval, loop]);

  return messages[Math.min(index, count - 1)] ?? "";
}
