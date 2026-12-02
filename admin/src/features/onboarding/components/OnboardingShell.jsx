import BrandLogo from "../../../components/ui/BrandLogo";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import ThemeToggle from "../../../components/ui/ThemeToggle";
import { APP_NAME } from "../../../config/brand";
import { StepBar, StepRail } from "./StepRail";

/**
 * Page chrome for onboarding: brand header, progress (rail on desktop, bar on
 * mobile) and the step card. `onExit` is shown only for signed-in owners.
 */
export default function OnboardingShell({ stepKey, onExit, exiting, children }) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-app px-4 pb-12 pt-5 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-22%] h-[520px] w-[860px] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
        style={{
          background:
            "radial-gradient(closest-side, color-mix(in srgb, var(--color-accent) 16%, transparent), transparent)",
        }}
      />

      <div className="relative mx-auto flex w-full max-w-[920px] flex-col gap-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo className="size-10" />
            <span className="text-[15px] font-semibold text-primary">{APP_NAME}</span>
          </div>
          <div className="flex items-center gap-2">
            {onExit && (
              <Button variant="ghost" size="sm" onClick={onExit} loading={exiting}>
                Save &amp; exit
              </Button>
            )}
            <ThemeToggle />
          </div>
        </header>

        <StepBar currentKey={stepKey} />

        <div className="grid items-start gap-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-12 lg:pt-4">
          <StepRail currentKey={stepKey} />
          <DashboardCard as="div" padding="lg" className="w-full max-w-[580px] lg:max-w-none">
            <div
              aria-hidden="true"
              className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-primary/20 to-transparent"
            />
            <div key={stepKey} className="animate-rise">
              {children}
            </div>
          </DashboardCard>
        </div>
      </div>
    </main>
  );
}
