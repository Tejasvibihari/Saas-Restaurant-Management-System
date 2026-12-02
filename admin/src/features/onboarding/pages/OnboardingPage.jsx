import { useEffect } from "react";
import OnboardingShell from "../components/OnboardingShell";
import useOnboardingFlow from "../hooks/useOnboardingFlow";
import AccountStep from "../steps/AccountStep";
import BranchStep from "../steps/BranchStep";
import FinishStep from "../steps/FinishStep";
import ManagerStep from "../steps/ManagerStep";
import MenuStep from "../steps/MenuStep";
import RestaurantStep from "../steps/RestaurantStep";
import ThemeStep from "../steps/ThemeStep";

const STEP_COMPONENTS = {
  account: AccountStep,
  restaurant: RestaurantStep,
  branch: BranchStep,
  manager: ManagerStep,
  menu: MenuStep,
  theme: ThemeStep,
  completed: FinishStep,
};

/**
 * Owner onboarding wizard.
 *   /signup      – signed out: starts at "account" (email/mobile + OTP + password)
 *   /onboarding  – signed in with unfinished setup: resumes where they left off
 */
export default function OnboardingPage() {
  const flow = useOnboardingFlow();
  const Step = STEP_COMPONENTS[flow.step] ?? AccountStep;

  // Scroll to top whenever the step changes.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [flow.step]);

  return (
    <OnboardingShell
      stepKey={flow.step}
      onExit={flow.user ? flow.saveAndExit : undefined}
      exiting={flow.exiting}
    >
      <Step flow={flow} />
    </OnboardingShell>
  );
}
