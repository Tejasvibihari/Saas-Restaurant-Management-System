import { useMemo } from "react";
import useGradientBurst from "../../hooks/useGradientBurst";
import cx from "../../lib/cx";
import mergeRefs from "../../lib/mergeRefs";

const POSITIONED = /(^|\s)(absolute|fixed|sticky|relative)(\s|$)/;

/**
 * Any clickable element (button, link, NavLink...) with the click water-wave.
 */
export default function Pressable({
  as: Tag = "button",
  burst = true,
  className = "",
  onPointerDown,
  type,
  ref,
  ...rest
}) {
  const gradient = useGradientBurst({
    opacity: 0.6,
    ignore: null,
    ...(typeof burst === "object" ? burst : {}),
  });

  const setRef = useMemo(() => mergeRefs(ref, gradient.ref), [ref, gradient.ref]);

  const handlePointerDown = (e) => {
    onPointerDown?.(e);
    if (burst && !rest.disabled) gradient.onPointerDown(e);
  };

  const base = "isolate overflow-hidden";
  const withPosition = (value) =>
    cx(POSITIONED.test(value ?? "") ? "" : "relative", base, value);

  const resolvedClassName =
    typeof className === "function"
      ? (state) => withPosition(className(state))
      : withPosition(className);

  return (
    <Tag
      ref={setRef}
      type={Tag === "button" ? (type ?? "button") : undefined}
      onPointerDown={handlePointerDown}
      className={resolvedClassName}
      {...rest}
    />
  );
}
