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
 * Base floating card with click water-wave gradient burst.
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
          ? "cursor-pointer transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-hairline hover:shadow-card-hover"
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
