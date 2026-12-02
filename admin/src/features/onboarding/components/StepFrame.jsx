import { STEPS } from "../config/onboardingConfig";

/** Heading block shared by every step: eyebrow, title, subtitle, then content. */
export default function StepFrame({ stepKey, title, subtitle, titleId, children }) {
  const index = STEPS.findIndex((s) => s.key === stepKey);
  return (
    <section aria-labelledby={titleId}>
      <header className="mb-6 space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">
          Step {index + 1} of {STEPS.length}
          <span className="text-secondary"> · {STEPS[index]?.label}</span>
        </p>
        <h1 id={titleId} className="text-[24px] font-semibold leading-tight text-primary sm:text-[26px]">
          {title}
        </h1>
        {subtitle && <p className="text-sm leading-relaxed text-secondary">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}
