import cx from "../../lib/cx";
import Pressable from "./Pressable";

/**
 * Pill-shaped choice between a few options, with the click wave.
 *
 *   <Segmented
 *     label="Type"
 *     value={type}
 *     onChange={setType}
 *     options={[{ value: "all", label: "All" }, { value: "limit", label: "Limit" }]}
 *   />
 *
 * `fullWidth` makes the options share the row equally (good in forms).
 */
export default function Segmented({
  label,
  value,
  onChange,
  options,
  disabled = false,
  fullWidth = false,
  className = "",
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx(
        "inline-flex items-center gap-1 rounded-full border border-subtle bg-card-2 p-1",
        fullWidth && "flex w-full",
        disabled && "opacity-60",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            burst={{ opacity: 0.45 }}
            onClick={() => onChange(option.value)}
            className={cx(
              "h-8 rounded-full px-3.5 text-[13px] font-medium transition-colors duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              "disabled:cursor-not-allowed",
              fullWidth && "flex-1",
              selected
                ? "bg-card text-primary shadow-sm"
                : "text-secondary hover:text-primary",
            )}
          >
            {option.label}
          </Pressable>
        );
      })}
    </div>
  );
}
