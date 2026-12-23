import { useState } from "react";
import cx from "../../lib/cx";
import Icon from "./Icon";

/**
 * Password / PIN input with an eye button to show or hide what was typed.
 * Takes every normal <input> prop; `className` styles the input itself.
 */
export default function PasswordInput({ className, wrapperClassName, ...input }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={cx("relative", wrapperClassName)}>
      <input
        {...input}
        type={visible ? "text" : "password"}
        className={cx(className, "pr-11")}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-secondary transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Icon name={visible ? "eyeOff" : "eye"} className="size-[18px]" />
      </button>
    </div>
  );
}
