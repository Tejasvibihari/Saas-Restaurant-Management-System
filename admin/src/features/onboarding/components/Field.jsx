import { useId } from "react";
import Icon from "../../../components/ui/Icon";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";
import { controlClass } from "./fieldStyles";

/**
 * Label + control + hint/error. `children` is a render function that receives
 * the a11y props (id, aria-*) so the control stays properly labelled.
 */
export function Field({ label, hint, error, optional, className, children }) {
  const id = useId();
  const msgId = `${id}-msg`;
  const aria = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hint ? msgId : undefined,
  };

  return (
    <div className={cx("min-w-0", className)}>
      <label
        htmlFor={id}
        className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px] font-medium text-primary"
      >
        <span>{label}</span>
        {optional && <span className="text-xs font-normal text-secondary">Optional</span>}
      </label>
      {children(aria)}
      {error ? (
        <p id={msgId} role="alert" className="mt-1.5 text-xs text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="mt-1.5 text-xs leading-relaxed text-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ label, hint, error, optional, className, ...input }) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={className}>
      {(aria) => (
        <input
          {...aria}
          spellCheck={false}
          {...input}
          className={controlClass(!!error)}
        />
      )}
    </Field>
  );
}

export function TextAreaField({ label, hint, error, optional, className, rows = 3, ...input }) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={className}>
      {(aria) => (
        <textarea
          {...aria}
          rows={rows}
          {...input}
          className={controlClass(!!error, "min-h-[88px] resize-y px-3.5 py-3 leading-relaxed")}
        />
      )}
    </Field>
  );
}

export function SelectField({ label, hint, error, optional, className, options, ...select }) {
  const { isDark } = useTheme();
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={className}>
      {(aria) => (
        <div className="relative">
          <select
            {...aria}
            {...select}
            style={{ colorScheme: isDark ? "dark" : "light" }}
            className={cx(controlClass(!!error), "cursor-pointer appearance-none pr-10")}
          >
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
      )}
    </Field>
  );
}

/** Inline form-level error banner (matches the login/signup alert style). */
export function FormError({ children }) {
  if (!children) return null;
  return (
    <div
      role="alert"
      className="mb-5 rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-[13px] text-error"
    >
      {children}
    </div>
  );
}
