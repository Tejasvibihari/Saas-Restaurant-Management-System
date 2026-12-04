import cx from "../../lib/cx";
import Icon from "./Icon";

const TONES = {
  info: {
    box: "border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-200",
    icon: "info",
  },
  success: {
    box: "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
    icon: "check",
  },
  warning: {
    box: "border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200",
    icon: "alert",
  },
  error: {
    box: "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300",
    icon: "alert",
  },
};

export default function Alert({
  tone = "info",
  title = "",
  message = "",
  action = null,
  className = "",
}) {
  const style = TONES[tone] ?? TONES.info;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs",
        style.box,
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon name={style.icon} className="mt-0.5 size-4" />
        <div className="space-y-0.5">
          {title && <p className="font-semibold">{title}</p>}
          {message && <p className="opacity-90">{message}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
