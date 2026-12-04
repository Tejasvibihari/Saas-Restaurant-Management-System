import cx from "../../lib/cx";

const SIZES = {
  sm: "size-4 border-2",
  md: "size-6 border-2",
  lg: "size-9 border-[3px]",
};

export default function Spinner({ size = "md", className = "" }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cx(
        "inline-block animate-spin rounded-full border-current border-t-transparent",
        SIZES[size] ?? SIZES.md,
        className,
      )}
    />
  );
}

export function LoadingScreen({ message = "Loading…" }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-black/10 p-10 text-center shadow-sm"
      style={{ backgroundColor: "var(--cust-surface)" }}
    >
      <Spinner size="lg" className="text-[var(--cust-primary)]" />
      <p className="text-sm font-medium opacity-75">{message}</p>
    </div>
  );
}
