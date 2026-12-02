import cx from "../../lib/cx";
import Pressable from "./Pressable";
import Spinner from "./Spinner";

function Track({ on, busy }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "relative block h-6 w-11 shrink-0 rounded-full transition-colors duration-200",
        on ? "bg-accent" : "bg-secondary/35",
      )}
    >
      <span
        className={cx(
          "absolute left-0.5 top-0.5 flex size-5 items-center justify-center rounded-full bg-white text-accent shadow-sm transition-transform duration-200",
          on ? "translate-x-5" : "translate-x-0",
        )}
      >
        {busy && <Spinner size="sm" />}
      </span>
    </span>
  );
}

/**
 * On / off switch with the click wave.
 *
 *   <Switch checked={on} onChange={setOn} aria-label="Active" />          compact
 *   <Switch checked={on} onChange={setOn} label="Active" hint="..." />    full row
 *
 * `busy` shows a spinner in the knob and ignores clicks (request running).
 */
export default function Switch({
  checked,
  onChange,
  label,
  hint,
  busy = false,
  disabled = false,
  className = "",
  ...rest
}) {
  const inactive = disabled || busy;
  const toggle = () => {
    if (!inactive) onChange?.(!checked);
  };

  if (!label) {
    return (
      <Pressable
        role="switch"
        aria-checked={checked}
        aria-busy={busy || undefined}
        disabled={disabled}
        burst={inactive ? false : { opacity: 0.55 }}
        onClick={toggle}
        className={cx(
          "inline-flex shrink-0 items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card",
          "disabled:cursor-not-allowed disabled:opacity-50",
          busy && "cursor-progress",
          className,
        )}
        {...rest}
      >
        <Track on={checked} busy={busy} />
      </Pressable>
    );
  }

  return (
    <Pressable
      role="switch"
      aria-checked={checked}
      aria-busy={busy || undefined}
      disabled={disabled}
      burst={inactive ? false : true}
      onClick={toggle}
      className={cx(
        "flex w-full items-center justify-between gap-4 rounded-xl border bg-card-2 px-3.5 py-3 text-left",
        "transition-colors duration-150 hover:bg-elevated",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "border-accent/40" : "border-subtle",
        className,
      )}
      {...rest}
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-primary">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-secondary">{hint}</span>}
      </span>
      <Track on={checked} busy={busy} />
    </Pressable>
  );
}
