import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import cx from "../../../lib/cx";
import { categoryEmoji } from "../inventoryConfig";

/** Standard header used by every inventory modal. */
export function ModalHeader({ title, subtitle, onClose, disabled = false }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-subtle px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-primary">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-secondary">{subtitle}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        disabled={disabled}
        aria-label="Close"
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-secondary transition-colors hover:bg-card-2 hover:text-primary disabled:opacity-40"
      >
        <Icon name="close" className="size-4" />
      </button>
    </div>
  );
}

/** Inline success / error / info banner. */
export function Notice({ tone = "info", children, onClose, className = "" }) {
  const tones = {
    success: "border-success/30 bg-success/10 text-success",
    error: "border-error/30 bg-error/10 text-error",
    warning: "border-warning/30 bg-warning/10 text-warning",
    info: "border-subtle bg-card-2/70 text-secondary",
  };
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px]",
        tones[tone] ?? tones.info,
        className,
      )}
    >
      <Icon
        name={tone === "success" ? "check" : tone === "info" ? "info" : "alert"}
        className="mt-0.5 size-4 shrink-0"
      />
      <div className="min-w-0 flex-1">{children}</div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss"
          className="shrink-0 opacity-70 hover:opacity-100"
        >
          <Icon name="close" className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function FieldLabel({ children, hint, htmlFor }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block">
      <span className="text-[13px] font-medium text-primary">{children}</span>
      {hint && <span className="mt-0.5 block text-[11px] text-secondary">{hint}</span>}
    </label>
  );
}

export function TextInput({ invalid = false, className = "", ...props }) {
  return (
    <input
      {...props}
      className={cx(inputBase, inputState(invalid), "h-11 px-3.5", className)}
    />
  );
}

/** Tinted tile with the category emoji — the visual "face" of a stock item. */
export function ItemAvatar({ category, size = "md" }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex shrink-0 items-center justify-center rounded-xl border border-subtle bg-card-2",
        size === "sm" ? "size-9 text-base" : "size-11 text-xl",
      )}
    >
      {categoryEmoji(category)}
    </span>
  );
}

/**
 * Big, thumb-friendly quantity input: [ − ] [ 12 ] [ + ] plus quick-add chips.
 * Works without a keyboard — useful for staff who struggle with typing numbers.
 */
export function QuantityStepper({
  value,
  onChange,
  unit,
  step = 1,
  quickValues = [1, 5, 10],
  min = 0,
  autoFocus = false,
  id,
}) {
  const num = Number(value) || 0;
  const set = (n) => onChange(String(Math.max(min, Math.round(n * 1000) / 1000)));

  return (
    <div className="space-y-2.5">
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          onClick={() => set(num - step)}
          aria-label="Decrease"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-subtle bg-card-2 text-primary transition-colors hover:bg-elevated active:scale-95"
        >
          <Icon name="minus" className="size-5" />
        </button>
        <div className="relative flex-1">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={min}
            step="any"
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="0"
            className={cx(
              inputBase,
              inputState(false),
              "h-12 pr-14 text-center text-xl font-semibold tabular-nums",
            )}
          />
          {unit && (
            <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-secondary">
              {unit}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => set(num + step)}
          aria-label="Increase"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-subtle bg-card-2 text-primary transition-colors hover:bg-elevated active:scale-95"
        >
          <Icon name="plus" className="size-5" />
        </button>
      </div>
      {quickValues.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quickValues.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => set(num + q)}
              className="h-9 rounded-full border border-subtle bg-card-2 px-3.5 text-[13px] font-semibold text-secondary transition-colors hover:text-primary"
            >
              +{q}
            </button>
          ))}
          {num > 0 && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="h-9 rounded-full px-3 text-[13px] font-medium text-secondary hover:text-primary"
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Horizontal bar showing stock vs. its comfortable level. */
export function StockBar({ item }) {
  const target = Math.max(
    Number(item.parLevel) || 0,
    (Number(item.minStock) || 0) * 2,
    Number(item.currentStock) || 0,
    1,
  );
  const pct = Math.min(100, Math.round(((Number(item.currentStock) || 0) / target) * 100));
  const minPct = Math.min(100, Math.round(((Number(item.minStock) || 0) / target) * 100));
  const tone = item.isOutOfStock ? "bg-error" : item.isLowStock ? "bg-warning" : "bg-success";
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-card-2" aria-hidden="true">
      <div className={cx("h-full rounded-full transition-[width] duration-500", tone)} style={{ width: `${pct}%` }} />
      {minPct > 0 && minPct < 100 && (
        <span className="absolute inset-y-0 w-px bg-primary/40" style={{ left: `${minPct}%` }} />
      )}
    </div>
  );
}

export function EmptyState({ icon = "box", title, children, action }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl border border-subtle bg-card-2 text-secondary">
        <Icon name={icon} className="size-6" />
      </span>
      <p className="text-sm font-semibold text-primary">{title}</p>
      {children && <p className="max-w-sm text-[13px] text-secondary">{children}</p>}
      {action}
    </div>
  );
}
