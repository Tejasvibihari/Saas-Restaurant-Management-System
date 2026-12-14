import cx from "../../../lib/cx";

/* Small, dependency-free form controls used by the QR Print Studio panels. */

export function Section({ title, children, right }) {
  return (
    <section className="border-b border-subtle px-4 py-3.5 last:border-b-0">
      {(title || right) && (
        <div className="mb-2.5 flex items-center justify-between gap-2">
          {title && (
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-secondary">{title}</h4>
          )}
          {right}
        </div>
      )}
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-secondary">{label}</span>
      {children}
      {hint && <span className="text-[10px] text-secondary/80">{hint}</span>}
    </label>
  );
}

export function Row({ children, className = "" }) {
  return <div className={cx("grid grid-cols-2 gap-2", className)}>{children}</div>;
}

const inputCls =
  "h-8 w-full rounded-lg border border-subtle bg-card-2 px-2 text-xs text-primary outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

export function NumberInput({ value, onChange, min, max, step = 1, suffix }) {
  return (
    <div className="relative">
      <input
        type="number"
        value={Number.isFinite(Number(value)) ? value : ""}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (e.target.value === "" || !Number.isFinite(n)) return;
          onChange(n);
        }}
        className={cx(inputCls, suffix && "pr-8")}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-secondary">
          {suffix}
        </span>
      )}
    </div>
  );
}

export function Select({ value, onChange, options }) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-card text-primary">
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.01, format }) {
  const v = Number(value ?? 0);
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center justify-between text-[11px] font-medium text-secondary">
        <span>{label}</span>
        <span className="tabular-nums text-primary">{format ? format(v) : v}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--color-accent)]"
      />
    </label>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

export function ColorInput({ label, value, onChange, allowNone = false, noneLabel = "None" }) {
  const isNone = !value || value === "transparent";
  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-[11px] font-medium text-secondary">{label}</span>}
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={HEX.test(value || "") ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className={cx(
            "size-8 shrink-0 cursor-pointer rounded-lg border border-subtle bg-card-2 p-0.5",
            isNone && "opacity-40",
          )}
          aria-label={label || "Colour"}
        />
        <input
          type="text"
          value={isNone ? "" : value}
          placeholder={isNone ? noneLabel : "#000000"}
          onChange={(e) => {
            const v = e.target.value.trim();
            if (HEX.test(v)) onChange(v.toLowerCase());
          }}
          onBlur={(e) => {
            if (!HEX.test(e.target.value.trim())) e.target.value = isNone ? "" : value;
          }}
          className={cx(inputCls, "min-w-0 font-mono uppercase")}
        />
        {allowNone && (
          <button
            type="button"
            onClick={() => onChange("")}
            title={noneLabel}
            className={cx(
              "h-8 shrink-0 rounded-lg border px-2 text-[10px] font-semibold",
              isNone ? "border-accent bg-accent/15 text-accent" : "border-subtle text-secondary hover:text-primary",
            )}
          >
            {noneLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-primary">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-[var(--color-accent)]"
      />
    </label>
  );
}

export function Segmented({ value, onChange, options, size = "sm" }) {
  return (
    <div className="flex rounded-lg border border-subtle bg-card-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title || (typeof o.label === "string" ? o.label : undefined)}
          onClick={() => onChange(o.value)}
          className={cx(
            "flex flex-1 items-center justify-center gap-1 rounded-md font-semibold transition-colors",
            size === "sm" ? "h-7 px-2 text-[11px]" : "h-8 px-3 text-xs",
            value === o.value ? "bg-card text-primary shadow-sm" : "text-secondary hover:text-primary",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SmallButton({ children, onClick, title, danger = false, active = false, disabled = false, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={cx(
        "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        danger
          ? "border-error/30 bg-error/10 text-error hover:bg-error/15"
          : active
            ? "border-accent bg-accent/15 text-accent"
            : "border-subtle bg-card-2 text-primary hover:bg-elevated",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function UploadButton({ label = "Upload image", onFile, className = "" }) {
  return (
    <label
      className={cx(
        "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-subtle bg-card-2 px-3 text-[11px] font-semibold text-primary hover:border-accent hover:text-accent",
        className,
      )}
    >
      {label}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
