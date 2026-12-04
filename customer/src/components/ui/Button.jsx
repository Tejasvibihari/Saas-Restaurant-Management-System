import cx from "../../lib/cx";
import Spinner from "./Spinner";

const SIZES = {
  sm: "h-9 px-3.5 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-sm",
};

const VARIANT_CLASSES = {
  primary: "text-white shadow-sm hover:opacity-95",
  secondary: "text-white shadow-sm hover:opacity-95",
  outline: "border border-black/15 bg-transparent hover:bg-black/5",
  ghost: "bg-transparent hover:bg-black/5",
  danger: "bg-red-600 text-white hover:bg-red-700",
};

export default function Button({
  type = "button",
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  style,
  children,
  ...rest
}) {
  const inlineStyle =
    variant === "primary"
      ? { backgroundColor: "var(--cust-primary)", ...style }
      : variant === "secondary"
        ? { backgroundColor: "var(--cust-secondary)", ...style }
        : style;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      style={inlineStyle}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-55",
        SIZES[size] ?? SIZES.md,
        VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.primary,
        className,
      )}
      {...rest}
    >
      {loading && <Spinner size="sm" />}
      {children}
    </button>
  );
}
