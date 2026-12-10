import { useRef } from "react";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import { PIN_LENGTH } from "../constants";

/* Segmented, masked PIN input: auto-advance, backspace, arrows, paste.
   `value` is an array of `length` single-character strings (default PIN_LENGTH). */
export default function PinInput({
  id,
  value,
  onChange,
  disabled,
  invalid,
  length = PIN_LENGTH,
}) {
  const refs = useRef([]);

  const focusAt = (i) => {
    const el = refs.current[Math.max(0, Math.min(length - 1, i))];
    el?.focus();
  };

  const handleChange = (i, e) => {
    const typed = e.target.value.replace(/\D/g, "");
    if (!typed) return;

    const next = [...value];
    // If a box already had a digit, the newest typed character is last.
    const chars = typed.length > 1 && value[i] ? typed.slice(-1) : typed;
    chars.split("").forEach((c, k) => {
      if (i + k < length) next[i + k] = c;
    });
    onChange(next);
    focusAt(i + chars.length);
  };

  const handleKeyDown = (i, e) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const next = [...value];
      if (next[i]) {
        next[i] = "";
        onChange(next);
      } else if (i > 0) {
        next[i - 1] = "";
        onChange(next);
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
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, length);
    if (!pasted) return;
    const next = Array(length).fill("");
    pasted.split("").forEach((c, k) => (next[k] = c));
    onChange(next);
    focusAt(pasted.length);
  };

  return (
    <div
      id={id}
      role="group"
      aria-labelledby={`${id}-label`}
      className="flex gap-3"
    >
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          aria-label={`PIN digit ${i + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          value={value[i]}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={`${inputBase} ${inputState(invalid)} h-12 min-w-0 flex-1 text-center text-lg font-semibold`}
        />
      ))}
    </div>
  );
}
