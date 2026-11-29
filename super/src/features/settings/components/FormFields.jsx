import { useId, useState } from "react";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Icon from "../../../components/ui/Icon";
import Pressable from "../../../components/ui/Pressable";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";
import SettingsIcon from "./SettingsIcon";

/**
 * Form controls for the settings page. Each one is bound to the form from
 * useSettingsForm through `form` + `path`, so a section only declares WHAT
 * to edit:
 *
 *   <TextField form={form} path="general.platformName" label="Platform name" />
 *
 * Every control uses only design tokens, so it follows the dark / light
 * theme automatically, and shows a dot while its value is unsaved.
 */

const CONTROL = "h-11 px-3.5";

/** Native pickers (select popup, date picker) must follow the app theme. */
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

/* ---------------------------------------------------------------- */
/* Layout helpers                                                    */
/* ---------------------------------------------------------------- */

/** Two columns when the CARD is wide enough (container query, not viewport). */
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

/* ---------------------------------------------------------------- */
/* Text, number, select, textarea                                    */
/* ---------------------------------------------------------------- */

export function TextField({
  form,
  path,
  label,
  hint,
  type = "text",
  placeholder,
  suggestions,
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
        list={suggestions ? `${id}-list` : undefined}
        placeholder={placeholder}
        autoComplete={autoComplete}
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        onChange={(e) => onValue(e.target.value)}
        style={scheme}
        className={cx(inputBase, inputState(!!error), CONTROL)}
      />
      {suggestions && (
        <datalist id={`${id}-list`}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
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

/** options: [{ value, label }]. Unknown stored values are kept selectable. */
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

/* ---------------------------------------------------------------- */
/* Switch                                                            */
/* ---------------------------------------------------------------- */

/** Whole row is the switch, and it makes the click wave. */
export function SwitchField({ form, path, label, hint, className }) {
  const { value, changed, onValue } = useBound(form, path);
  const on = value === true;

  return (
    <Pressable
      role="switch"
      aria-checked={on}
      onClick={() => onValue(!on)}
      className={cx(
        "flex w-full items-center justify-between gap-4 rounded-xl border bg-card-2 px-3.5 py-3 text-left",
        "transition-colors duration-150 hover:bg-elevated",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        on ? "border-accent/40" : "border-subtle",
        className,
      )}
    >
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-[13px] font-medium text-primary">
          {label}
          {changed && <span className="size-1.5 rounded-full bg-accent" title="Unsaved change" />}
        </span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-secondary">{hint}</span>}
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

/* ---------------------------------------------------------------- */
/* Tag list (arrays of strings or numbers)                           */
/* ---------------------------------------------------------------- */

/**
 * Chips with an input: Enter or comma adds, Backspace on an empty input
 * removes the last chip. `kind="number"` stores numbers.
 */
export function ListField({
  form,
  path,
  label,
  hint,
  placeholder = "Type and press Enter",
  kind = "text",
  className,
}) {
  const id = useId();
  const { value, error, changed, onValue } = useBound(form, path);
  const items = Array.isArray(value) ? value : [];
  const [text, setText] = useState("");

  const commit = (raw) => {
    const pieces = raw
      .split(/[,\s]+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => (kind === "number" ? Number(p) : p));
    if (pieces.length === 0) return;
    const next = [...items];
    for (const piece of pieces) if (!next.includes(piece)) next.push(piece);
    onValue(next);
    setText("");
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commit(text);
    } else if (e.key === "Backspace" && text === "" && items.length > 0) {
      onValue(items.slice(0, -1));
    }
  };

  return (
    <Shell id={id} label={label} hint={hint} error={error} changed={changed} className={className}>
      <div
        className={cx(
          "flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border bg-card-2 px-2 py-1.5",
          "transition-[border-color,box-shadow] duration-150",
          error
            ? "border-error/70 focus-within:ring-2 focus-within:ring-error/20"
            : "border-subtle focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20",
        )}
      >
        {items.map((item) => (
          <span
            key={String(item)}
            className="inline-flex max-w-full items-center gap-1 rounded-lg border border-subtle bg-elevated py-1 pl-2.5 pr-1 text-xs text-primary"
          >
            <span className="truncate">{String(item)}</span>
            <button
              type="button"
              aria-label={`Remove ${item}`}
              onClick={() => onValue(items.filter((i) => i !== item))}
              className="flex size-5 items-center justify-center rounded-md text-secondary transition-colors hover:bg-card-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <SettingsIcon name="x" className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          placeholder={items.length === 0 ? placeholder : "Add more…"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => commit(text)}
          className="h-8 min-w-24 flex-1 bg-transparent px-1.5 text-sm text-primary outline-none placeholder:text-secondary/70"
        />
      </div>
    </Shell>
  );
}
