import { useMemo } from "react";
import useGradientBurst from "../../hooks/useGradientBurst";
import mergeRefs from "../../lib/mergeRefs";

const PADDING = {
  none: "",
  sm: "p-4",
  md: "p-4 sm:p-6",
  lg: "p-6 sm:p-8",
};

/**
 * Base floating card for the whole app (see DESIGN_SYSTEM.md §2.1).
 *
 * Props
 *   as           element/tag to render (default "div"), e.g. "section"
 *   padding      "none" | "sm" | "md" | "lg"
 *   interactive  adds hover lift + pointer cursor (for clickable cards)
 *   burst        click water-wave effect. true | false | { opacity, duration }
 *   className, ...any native prop
 *
 * Clicks on inputs, labels, links and inner buttons don't trigger the card
 * gradient. Add data-no-burst to any other child that should be ignored.
 */
export default function DashboardCard({
  as: Tag = "div",
  padding = "md",
  interactive = false,
  burst = true,
  className = "",
  children,
  onPointerDown,
  ref,
  ...rest
}) {
  const gradient = useGradientBurst({
    opacity: 0.5,
    ...(typeof burst === "object" ? burst : {}),
  });

  const setRef = useMemo(() => mergeRefs(ref, gradient.ref), [ref, gradient.ref]);

  const handlePointerDown = (e) => {
    onPointerDown?.(e);
    if (burst) gradient.onPointerDown(e);
  };

  return (
    <Tag
      ref={setRef}
      onPointerDown={handlePointerDown}
      className={[
        "relative isolate overflow-hidden rounded-card border border-subtle bg-card shadow-card",
        PADDING[padding] ?? PADDING.md,
        interactive
          ? "cursor-pointer transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-white/15 hover:shadow-card-hover"
          : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </Tag>
  );
}
