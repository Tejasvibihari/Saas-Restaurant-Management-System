import { Navigate, Outlet, useLocation } from "react-router-dom";
import Spinner from "../../../components/ui/Spinner";
import needsOnboarding from "../../onboarding/lib/needsOnboarding";
import useAuth from "../hooks/useAuth";
import { canAccessPath } from "../permissions";

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-app text-secondary">
      <Spinner size="lg" />
    </div>
  );
}

/**
 * Guards private routes. If the user is not logged in, redirects to /login
 * while preserving the intended destination in `location.state.from` so
 * they return to that exact page (e.g. /settings) after signing in.
 * Owners who have not finished onboarding are sent to /onboarding first.
 */
export function ProtectedRoute() {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageSpinner />;

  if (status !== "authenticated") {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (needsOnboarding(user)) {
    return <Navigate to="/onboarding" replace />;
  }

  if (!canAccessPath(user, location.pathname)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

/**
 * Guards auth-only pages (/login, /signup). If the user is already logged in,
 * redirects to the dashboard (/), or to /onboarding when setup is unfinished.
 */
export function PublicOnlyRoute() {
  const { status, user } = useAuth();

  if (status === "loading") return <FullPageSpinner />;

  if (status === "authenticated") {
    return <Navigate to={needsOnboarding(user) ? "/onboarding" : "/"} replace />;
  }

  return <Outlet />;
}

/**
 * Guards /onboarding. Requires a session, and sends owners whose onboarding is
 * already complete straight to the dashboard.
 */
export function OnboardingRoute() {
  const { status, user } = useAuth();

  if (status === "loading") return <FullPageSpinner />;

  if (status !== "authenticated") {
    return <Navigate to="/login" replace />;
  }

  if (!needsOnboarding(user)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
