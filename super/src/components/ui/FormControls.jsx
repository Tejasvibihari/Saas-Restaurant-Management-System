import { useId } from "react";
import useTheme from "../../hooks/useTheme";
import cx from "../../lib/cx";
import Icon from "./Icon";
import { inputBase, inputState } from "./inputStyles";

/**
 * Stand-alone form controls (no form-state hook needed):
 *
 *   <Field label="Name" error={errors.name} hint="...">
 *     {(props) => <TextInput {...props} value={name} onChange={setName} />}
 *   </Field>
 *
 * `Field` creates the label + message and hands the input its id and aria
 * props through the render function, so labels and errors are always wired.
 */

const CONTROL = "h-11 px-3.5";

function useControlScheme() {
  const { isDark } = useTheme();
  return { colorScheme: isDark ? "dark" : "light" };
}

export function Field({ label, hint, error, counter, className = "", children }) {
  const id = useId();
  const messageId = `${id}-msg`;
  const message = error || hint;

  return (
    <div className={cx("min-w-0", className)}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-primary">
          {label}
        </label>
        {counter && <span className="text-[11px] tabular-nums text-secondary">{counter}</span>}
      </div>
      {children({
        id,
        invalid: !!error,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": message ? messageId : undefined,
      })}
      {message && (
        <p
          id={messageId}
          role={error ? "alert" : undefined}
          className={cx("mt-1.5 text-xs leading-relaxed", error ? "text-error" : "text-secondary")}
        >
          {message}
        </p>
      )}
    </div>
  );
}

export function TextInput({
  value,
  onChange,
  invalid = false,
  mono = false,
  className = "",
  ref,
  ...rest
}) {
  const scheme = useControlScheme();
  return (
    <input
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoComplete="off"
      spellCheck={false}
      style={scheme}
      className={cx(inputBase, inputState(invalid), CONTROL, mono && "font-mono text-[13px]", className)}
      {...rest}
    />
  );
}

export function NumberInput({ value, onChange, invalid = false, className = "", ...rest }) {
  const scheme = useControlScheme();
  return (
    <input
      type="number"
      inputMode="numeric"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={scheme}
      className={cx(inputBase, inputState(invalid), CONTROL, className)}
      {...rest}
    />
  );
}

export function TextArea({ value, onChange, invalid = false, rows = 3, className = "", ...rest }) {
  const scheme = useControlScheme();
  return (
    <textarea
      rows={rows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={scheme}
      className={cx(inputBase, inputState(invalid), "resize-none px-3.5 py-3 leading-relaxed", className)}
      {...rest}
    />
  );
}

export function SelectInput({ value, onChange, options, invalid = false, className = "", ...rest }) {
  const scheme = useControlScheme();
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={scheme}
        className={cx(
          inputBase,
          inputState(invalid),
          CONTROL,
          "cursor-pointer appearance-none pr-10",
          className,
        )}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-card text-primary">
            {option.label}
          </option>
        ))}
      </select>
      <Icon
        name="chevronDown"
        className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
      />
    </div>
  );
}
