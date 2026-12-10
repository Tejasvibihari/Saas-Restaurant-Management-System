import { useRef } from "react";
import cx from "../../../lib/cx";

/**
 * Segmented one-time-code input. Supports typing, backspace, arrow keys and
 * pasting a full code. `value` is always a contiguous digit string.
 */
export default function OtpInput({
  value,
  onChange,
  length = 6,
  invalid = false,
  disabled = false,
  autoFocus = false,
  label = "Verification code",
  masked = false,
}) {
  const refs = useRef([]);
  const focusAt = (i) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const handleInput = (i, raw) => {
    if (disabled) return;
    const digit = raw.replace(/\D/g, "").slice(-1);
    if (!digit) return;
    // Never leave a gap: a digit typed past the end lands in the first empty box.
    const pos = Math.min(i, value.length);
    onChange((value.slice(0, pos) + digit + value.slice(pos + 1)).slice(0, length));
    focusAt(pos + 1);
  };

  const handleKeyDown = (i, e) => {
    if (disabled && e.key === "Backspace") return e.preventDefault();
    if (e.key === "Backspace") {
      e.preventDefault();
      if (value[i]) {
        onChange(value.slice(0, i) + value.slice(i + 1));
      } else if (i > 0) {
        onChange(value.slice(0, i - 1) + value.slice(i));
        focusAt(i - 1);
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusAt(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusAt(i + 1);
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    if (disabled) return;
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    onChange(pasted);
    focusAt(pasted.length);
  };

  return (
    <div role="group" aria-label={label} className="flex justify-between gap-2 sm:gap-2.5">
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type={masked ? "password" : "text"}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={!masked && i === 0 ? "one-time-code" : "off"}
          autoFocus={autoFocus && i === 0}
          readOnly={disabled}
          value={value[i] ?? ""}
          aria-label={`Digit ${i + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          onFocus={(e) => e.target.select()}
          onChange={(e) => handleInput(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          className={cx(
            "h-12 min-w-0 flex-1 rounded-xl border bg-card-2 text-center text-lg font-semibold text-primary outline-none sm:h-14 sm:text-xl",
            "transition-[border-color,box-shadow] duration-150 read-only:opacity-60",
            invalid
              ? "border-error/70 focus:border-error focus:ring-2 focus:ring-error/20"
              : "border-subtle focus:border-accent focus:ring-2 focus:ring-accent/20",
          )}
        />
      ))}
    </div>
  );
}
