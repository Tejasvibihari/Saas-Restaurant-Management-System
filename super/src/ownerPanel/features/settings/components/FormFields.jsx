import { useId, useState } from "react";
import ImageUpload from "../../../components/ui/ImageUpload";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Icon from "../../../components/ui/Icon";
import Pressable from "../../../../components/ui/Pressable";
import useTheme from "../../../../hooks/useTheme";
import cx from "../../../lib/cx";

const CONTROL = "h-11 px-3.5";

function useControlScheme() {
  const { isDark } = useTheme();
  return { colorScheme: isDark ? "dark" : "light" };
}

function useBound(form, path) {
  return {
    value: form.get(path),
    error: form.errors[path],
    changed: form.isChanged(path),
    onValue: (next) => form.set(path, next),
  };
}

export function FieldGrid({ children, className = "" }) {
  return <div className={cx("grid gap-4 @lg:grid-cols-2", className)}>{children}</div>;
}

export function ToggleGrid({ children, className = "" }) {
  return <div className={cx("grid gap-2.5 @lg:grid-cols-2", className)}>{children}</div>;
}

export function SubHeading({ children, className = "" }) {
  return (
    <h3
      className={cx(
        "text-[11px] font-semibold uppercase tracking-wider text-secondary",
        className,
      )}
    >
      {children}
    </h3>
  );
}

function Shell({ id, label, hint, error, changed, className, children }) {
  return (
    <div className={cx("min-w-0", className)}>
      <label
        htmlFor={id}
        className="mb-1.5 flex items-center gap-2 text-[13px] font-medium text-primary"
      >
        {label}
        {changed && (
          <span
            className="size-1.5 rounded-full bg-accent"
            title="Unsaved change"
            aria-label="Unsaved change"
          />
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} role="alert" className="mt-1.5 text-xs text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-msg`} className="mt-1.5 text-xs leading-relaxed text-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({
  form,
  path,
  label,
  hint,
  type = "text",
  placeholder,
  autoComplete = "off",
  className,
}) {
  const id = useId();
  const scheme = useControlScheme();
  const { value, error, changed, onValue } = useBound(form, path);

  return (
    <Shell id={id} label={label} hint={hint} error={error} changed={changed} className={className}>
      <input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        onChange={(e) => onValue(e.target.value)}
        style={scheme}
        className={cx(inputBase, inputState(!!error), CONTROL)}
      />
    </Shell>
  );
}

export function TextAreaField({ form, path, label, hint, rows = 3, placeholder, className }) {
  const id = useId();
  const { value, error, changed, onValue } = useBound(form, path);

  return (
    <Shell id={id} label={label} hint={hint} error={error} changed={changed} className={className}>
      <textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        onChange={(e) => onValue(e.target.value)}
        className={cx(inputBase, inputState(!!error), "min-h-20 resize-y px-3.5 py-3 leading-relaxed")}
      />
    </Shell>
  );
}

export function NumberField({ form, path, label, hint, min, max, step = 1, suffix, className }) {
  const id = useId();
  const scheme = useControlScheme();
  const { value, error, changed, onValue } = useBound(form, path);

  return (
    <Shell id={id} label={label} hint={hint} error={error} changed={changed} className={className}>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={value}
          min={min}
          max={max}
          step={step}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          onChange={(e) => onValue(e.target.value === "" ? "" : Number(e.target.value))}
          style={scheme}
          className={cx(inputBase, inputState(!!error), CONTROL, suffix && "pr-16")}
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs text-secondary">
            {suffix}
          </span>
        )}
      </div>
    </Shell>
  );
}

export function SelectField({ form, path, label, hint, options, numeric = false, className }) {
  const id = useId();
  const scheme = useControlScheme();
  const { value, error, changed, onValue } = useBound(form, path);
  const known = options.some((o) => o.value === value);

  return (
    <Shell id={id} label={label} hint={hint} error={error} changed={changed} className={className}>
      <div className="relative">
        <select
          id={id}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          onChange={(e) => onValue(numeric ? Number(e.target.value) : e.target.value)}
          style={scheme}
          className={cx(inputBase, inputState(!!error), CONTROL, "cursor-pointer appearance-none pr-10")}
        >
          {!known && value !== "" && <option value={value}>{String(value)}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value} className="bg-card text-primary">
              {o.label}
            </option>
          ))}
        </select>
        <Icon
          name="chevronDown"
          className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
        />
      </div>
    </Shell>
  );
}

export function SwitchField({
  form,
  path,
  label,
  hint,
  locked = false,
  disabled = false,
  className,
}) {
  const { value, changed, onValue } = useBound(form, path);
  const on = value === true && !locked;
  const isDisabled = disabled || locked;

  return (
    <Pressable
      role="switch"
      aria-checked={on}
      aria-disabled={isDisabled || undefined}
      disabled={isDisabled}
      onClick={() => {
        if (!isDisabled) onValue(!on);
      }}
      className={cx(
        "flex w-full items-center justify-between gap-4 rounded-xl border bg-card-2 px-3.5 py-3 text-left",
        "transition-colors duration-150",
        isDisabled ? "cursor-not-allowed opacity-65" : "hover:bg-elevated",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        on ? "border-accent/40" : "border-subtle",
        className,
      )}
    >
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-[13px] font-medium text-primary">
          {locked && (
            <Icon name="lock" className="size-3.5 shrink-0 text-warning" />
          )}
          {label}
          {changed && !locked && (
            <span className="size-1.5 rounded-full bg-accent" title="Unsaved change" />
          )}
        </span>
        {(locked || hint) && (
          <span className="mt-0.5 block text-xs leading-relaxed text-secondary">
            {locked ? "Turned off in platform settings" : hint}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={cx(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200",
          on ? "bg-accent" : "bg-secondary/35",
        )}
      >
        <span
          className={cx(
            "absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-200",
            on ? "translate-x-5" : "translate-x-0",
          )}
        />
      </span>
    </Pressable>
  );
}

export function SegmentedField({ form, path, label, hint, options, className }) {
  const id = useId();
  const { value, error, changed, onValue } = useBound(form, path);

  return (
    <Shell id={id} label={label} hint={hint} error={error} changed={changed} className={className}>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="inline-flex w-full rounded-xl border border-subtle bg-card-2 p-1"
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onValue(opt.value)}
              className={cx(
                "flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                active
                  ? "bg-elevated text-primary shadow-sm"
                  : "text-secondary hover:text-primary",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </Shell>
  );
}

export function ColorField({ form, path, label, hint, presets = [], className }) {
  const id = useId();
  const { value, error, changed, onValue } = useBound(form, path);
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(String(value)) ? value : "#165823";

  return (
    <Shell id={id} label={label} hint={hint} error={error} changed={changed} className={className}>
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2.5">
          <label
            aria-label={`${label} color picker`}
            className="relative flex size-11 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-subtle bg-card-2"
          >
            <input
              type="color"
              value={safeHex}
              onChange={(e) => onValue(e.target.value)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span
              className="size-7 rounded-lg border border-subtle shadow-sm"
              style={{ backgroundColor: safeHex }}
            />
          </label>
          <input
            id={id}
            type="text"
            value={value}
            spellCheck={false}
            placeholder="#8ab4ff"
            aria-invalid={error ? true : undefined}
            aria-describedby={error || hint ? `${id}-msg` : undefined}
            onChange={(e) => onValue(e.target.value)}
            className={cx(inputBase, inputState(!!error), CONTROL, "font-mono")}
          />
        </div>

        {presets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {presets.map((hex) => {
              const selected = String(value).toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  aria-label={`Select color ${hex}`}
                  onClick={() => onValue(hex)}
                  className={cx(
                    "size-6 rounded-full border transition-transform hover:scale-110",
                    selected
                      ? "border-primary ring-2 ring-accent/50"
                      : "border-subtle",
                  )}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        )}
      </div>
    </Shell>
  );
}

export function WaveGradientField({ form, className }) {
  const id = useId();
  const colors = form.get("appearance.waveGradient.colors", ["#8ab4ff", "#a78bfa"]);
  const angle = form.get("appearance.waveGradient.angle", 135);
  const changed =
    form.isChanged("appearance.waveGradient.colors") ||
    form.isChanged("appearance.waveGradient.angle");

  const startColor = colors[0] ?? "#8ab4ff";
  const endColor = colors[1] ?? "#a78bfa";

  const setStop = (idx, hex) => {
    const next = [startColor, endColor];
    next[idx] = hex;
    form.set("appearance.waveGradient.colors", next);
  };

  return (
    <Shell
      id={id}
      label="Wave gradient stops"
      hint="Two colors blended across the click wave ripple."
      changed={changed}
      className={className}
    >
      <div className="flex flex-col gap-3 rounded-xl border border-subtle bg-card-2 p-3">
        <div
          className="h-8 w-full rounded-lg border border-subtle"
          style={{
            background: `linear-gradient(${angle}deg, ${startColor}, ${endColor})`,
          }}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Gradient start color"
              value={/^#[0-9a-fA-F]{6}$/.test(startColor) ? startColor : "#8ab4ff"}
              onChange={(e) => setStop(0, e.target.value)}
              className="size-9 shrink-0 cursor-pointer rounded-lg border border-subtle bg-transparent"
            />
            <input
              type="text"
              value={startColor}
              onChange={(e) => setStop(0, e.target.value)}
              className={cx(inputBase, inputState(false), "h-9 px-2.5 font-mono text-xs")}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Gradient end color"
              value={/^#[0-9a-fA-F]{6}$/.test(endColor) ? endColor : "#a78bfa"}
              onChange={(e) => setStop(1, e.target.value)}
              className="size-9 shrink-0 cursor-pointer rounded-lg border border-subtle bg-transparent"
            />
            <input
              type="text"
              value={endColor}
              onChange={(e) => setStop(1, e.target.value)}
              className={cx(inputBase, inputState(false), "h-9 px-2.5 font-mono text-xs")}
            />
          </div>
          <div className="relative">
            <input
              type="number"
              min={0}
              max={360}
              value={angle}
              aria-label="Gradient angle"
              onChange={(e) =>
                form.set(
                  "appearance.waveGradient.angle",
                  e.target.value === "" ? 0 : Number(e.target.value),
                )
              }
              className={cx(inputBase, inputState(false), "h-9 px-2.5 pr-9 text-xs")}
            />
            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-secondary">
              deg
            </span>
          </div>
        </div>
      </div>
    </Shell>
  );
}

/**
 * Settings-bound wrapper around the reusable <ImageUpload /> cropper component.
 */
export function LogoField({
  form,
  path,
  label,
  hint,
  ratio = "1:1",
  outputSize = 800,
  className,
}) {
  const id = useId();
  const { value, error, changed, onValue } = useBound(form, path);
  const [uploadError, setUploadError] = useState("");
  const displayError = uploadError || error;

  return (
    <Shell
      id={id}
      label={label}
      hint={hint}
      error={displayError}
      changed={changed}
      className={className}
    >
      <ImageUpload
        id={id}
        value={value}
        onChange={onValue}
        ratio={ratio}
        label={label}
        outputSize={outputSize}
        invalid={Boolean(displayError)}
        onError={setUploadError}
      />
    </Shell>
  );
}
