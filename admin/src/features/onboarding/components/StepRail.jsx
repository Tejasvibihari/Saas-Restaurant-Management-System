import Icon from "../../../components/ui/Icon";
import cx from "../../../lib/cx";
import { STEPS } from "../config/onboardingConfig";

/** Vertical progress rail (desktop). */
export function StepRail({ currentKey }) {
  const current = STEPS.findIndex((s) => s.key === currentKey);

  return (
    <nav aria-label="Onboarding progress" className="hidden lg:block">
      <ol className="flex flex-col">
        {STEPS.map((step, i) => {
          const done = i < current;
          const active = i === current;
          const last = i === STEPS.length - 1;
          return (
            <li key={step.key} className="relative flex gap-3.5 pb-7 last:pb-0" aria-current={active ? "step" : undefined}>
              {!last && (
                <span
                  aria-hidden="true"
                  className={cx(
                    "absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px transition-colors duration-300",
                    done ? "bg-accent/50" : "bg-subtle",
                  )}
                />
              )}
              <span
                className={cx(
                  "relative flex size-8 shrink-0 items-center justify-center rounded-full border text-[13px] font-semibold transition-all duration-300",
                  done && "border-accent/40 bg-accent/15 text-accent",
                  active && "border-accent bg-accent text-app shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-accent)_18%,transparent)]",
                  !done && !active && "border-subtle bg-card-2 text-secondary",
                )}
              >
                {done ? <Icon name="check" className="size-4" strokeWidth={2.4} /> : i + 1}
              </span>
              <span className="pt-0.5">
                <span className={cx("block text-sm font-semibold", active || done ? "text-primary" : "text-secondary")}>
                  {step.label}
                </span>
                <span className="block text-xs text-secondary">{step.hint}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Compact segmented progress bar (mobile / tablet). */
export function StepBar({ currentKey }) {
  const current = STEPS.findIndex((s) => s.key === currentKey);
  return (
    <div
      className="lg:hidden"
      role="progressbar"
      aria-label="Onboarding progress"
      aria-valuemin={1}
      aria-valuemax={STEPS.length}
      aria-valuenow={current + 1}
      aria-valuetext={`Step ${current + 1} of ${STEPS.length}: ${STEPS[current]?.label}`}
    >
      <div className="flex gap-1.5">
        {STEPS.map((step, i) => (
          <span
            key={step.key}
            className={cx(
              "h-1 flex-1 rounded-full transition-colors duration-300",
              i <= current ? "bg-accent" : "bg-subtle",
            )}
          />
        ))}
      </div>
    </div>
  );
}
