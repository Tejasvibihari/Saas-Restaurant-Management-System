import cx from "../../lib/cx";

export default function StatusBadge({
  tone = "primary",
  className = "",
  children,
}) {
  const inlineStyle =
    tone === "primary"
      ? { backgroundColor: "var(--cust-primary)", color: "#ffffff" }
      : tone === "secondary"
        ? { backgroundColor: "var(--cust-secondary)", color: "#ffffff" }
        : undefined;

  return (
    <span
      style={inlineStyle}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
        tone === "neutral" && "border border-black/15 bg-black/5",
        className,
      )}
    >
      {children}
    </span>
  );
}
