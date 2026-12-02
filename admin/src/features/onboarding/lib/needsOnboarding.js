/**
 * True when a signed-in owner still has to finish onboarding.
 * Payloads without an `onboarding` object (older sessions) are treated as done.
 */
export default function needsOnboarding(user) {
  return Boolean(user?.onboarding) && user.onboarding.isComplete !== true;
}
