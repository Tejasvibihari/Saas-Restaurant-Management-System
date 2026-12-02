import { useCallback, useEffect, useMemo, useState } from "react";
import useAuth from "../../auth/hooks/useAuth";
import onboardingApi from "../api/onboardingApi";
import { getBusinessType, STEP_KEYS } from "../config/onboardingConfig";

/**
 * Drives the onboarding wizard.
 *
 * - Signed out            -> "account" (sign-up with OTP).
 * - Signed in, unfinished -> resumes at `user.onboarding.currentStep`
 *                            (an already-created account skips "account").
 * - Back/Continue override the resume step locally; every step endpoint is an
 *   idempotent upsert, so revisiting a step just re-saves it.
 */
export default function useOnboardingFlow() {
  const { user, applyUser, logout } = useAuth();

  const serverStep = useMemo(() => {
    if (!user) return "account";
    const key = user.onboarding?.currentStep;
    if (!key || key === "account") return "restaurant";
    return STEP_KEYS.includes(key) ? key : "restaurant";
  }, [user]);

  const [viewStep, setViewStep] = useState(null);
  const step = viewStep ?? serverStep;

  // Data the user object doesn't carry (needed to prefill / summarise).
  const [extra, setExtra] = useState({ branch: null, manager: null, themeLabel: "" });
  const signedIn = Boolean(user);

  useEffect(() => {
    if (!signedIn) return undefined;
    let cancelled = false;
    onboardingApi
      .getState()
      .then((data) => {
        if (cancelled || !data) return;
        setExtra((prev) => ({
          ...prev,
          branch: data.branch ?? prev.branch,
          manager: data.manager ?? prev.manager,
        }));
      })
      .catch(() => {
        /* resume data is a nicety; the flow works without it */
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  const remember = useCallback((patch) => setExtra((prev) => ({ ...prev, ...patch })), []);

  const goTo = useCallback((key) => setViewStep(key), []);
  const goNext = useCallback(() => {
    const i = STEP_KEYS.indexOf(step);
    setViewStep(STEP_KEYS[Math.min(i + 1, STEP_KEYS.length - 1)]);
  }, [step]);
  const goBack = useCallback(() => {
    const i = STEP_KEYS.indexOf(step);
    // The account step is finished once signed in, so Back stops at "restaurant".
    const floor = signedIn ? 1 : 0;
    setViewStep(STEP_KEYS[Math.max(i - 1, floor)]);
  }, [step, signedIn]);

  const [exiting, setExiting] = useState(false);
  const saveAndExit = useCallback(async () => {
    setExiting(true);
    try {
      await logout();
    } catch {
      /* session is cleared client-side regardless */
    } finally {
      setExiting(false);
    }
  }, [logout]);

  const businessType = getBusinessType(user?.restaurant?.category);

  return {
    user,
    step,
    applyUser,
    businessType,
    branch: extra.branch,
    manager: extra.manager,
    themeLabel: extra.themeLabel,
    remember,
    goTo,
    goNext,
    goBack,
    saveAndExit,
    exiting,
    canGoBack: signedIn ? STEP_KEYS.indexOf(step) > 1 : false,
  };
}
