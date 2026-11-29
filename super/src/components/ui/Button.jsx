import { useMemo } from "react";
import useGradientBurst from "../../hooks/useGradientBurst";
import useLoadingText from "../../hooks/useLoadingText";
import mergeRefs from "../../lib/mergeRefs";
import Spinner from "./Spinner";

const VARIANTS = {
  primary: {
    classes: "bg-primary text-app hover:bg-primary/90",
    burstOpacity: 0.8,
  },
  secondary: {
    classes: "border border-subtle bg-card-2 text-primary hover:bg-elevated",
    burstOpacity: 0.5,
  },
  ghost: {
    classes: "text-secondary hover:bg-card-2 hover:text-primary",
    burstOpacity: 0.35,
  },
  danger: {
    classes: "border border-error/30 bg-error/10 text-error hover:bg-error/15",
    burstOpacity: 0.5,
  },
};

const SIZES = {
  sm: "h-9 px-4 text-[13px]",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-[15px]",
};

/**
 * Reusable button for the whole app.
 *
 * Props
 *   variant          "primary" | "secondary" | "ghost" | "danger"
 *   size             "sm" | "md" | "lg"
 *   loading          shows a spinner and disables the button
 *   loadingText      string, or array of strings that rotate while loading
 *                    e.g. ["Signing in…", "Verifying your details…", "Almost there…"]
 *   loadingInterval  ms between messages (default 1800)
 *   loadingLoop      start over after the last message (default: stay on it)
 *   burst            click-gradient effect. true | false | { opacity, duration }
 *   fullWidth, leftIcon, className, ...any native button prop
 */
export default function Button({
  children,
  variant = "primary",
  size = "md",
  type = "button",
  loading = false,
  loadingText,
  loadingInterval = 1800,
  loadingLoop = false,
  disabled = false,
  fullWidth = false,
  burst = true,
  leftIcon = null,
  className = "",
  onPointerDown,
  ref,
  ...rest
}) {
  const v = VARIANTS[variant] ?? VARIANTS.primary;
  const isDisabled = disabled || loading;

  const gradient = useGradientBurst({
    opacity: v.burstOpacity,
    duration: 800,
    ignore: null,
    ...(typeof burst === "object" ? burst : {}),
  });

  const setRef = useMemo(() => mergeRefs(ref, gradient.ref), [ref, gradient.ref]);

  const message = useLoadingText(loading, loadingText, {
    interval: loadingInterval,
    loop: loadingLoop,
  });

  const handlePointerDown = (e) => {
    onPointerDown?.(e);
    if (burst && !isDisabled) gradient.onPointerDown(e);
  };

  const stateClasses = loading
    ? "cursor-progress opacity-90"
    : "hover:-translate-y-px active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:active:scale-100";

  return (
    <button
      ref={setRef}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      onPointerDown={handlePointerDown}
      className={[
        "relative isolate inline-flex items-center justify-center gap-2 overflow-hidden rounded-full font-semibold",
        "transition-all duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card",
        SIZES[size] ?? SIZES.md,
        v.classes,
        stateClasses,
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {loading ? (
        <>
          <Spinner size={size === "sm" ? "sm" : "md"} />
          <span key={message} aria-live="polite" className="animate-slide-in">
            {message || children}
          </span>
        </>
      ) : (
        <>
          {leftIcon}
          {children}
        </>
      )}
    </button>
  );
}
