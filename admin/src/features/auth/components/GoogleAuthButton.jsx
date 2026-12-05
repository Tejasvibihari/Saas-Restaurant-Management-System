import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Button from "../../../components/ui/Button";
import { BASE_URL as API_BASE } from "../../../lib/apiClient";
import { resolveRedirectPath } from "../authRedirect";
import useAuth from "../hooks/useAuth";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";

function GoogleMark() {
  return (
    <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.1A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.28A11.99 11.99 0 0 0 0 12c0 1.93.46 3.76 1.28 5.38l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.28 6.62l4 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
      />
    </svg>
  );
}

function loadGoogleScript() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-google-gsi="1"]');
    if (existing) {
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", reject, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.dataset.googleGsi = "1";
    script.onload = resolve;
    script.onerror = () => reject(new Error("Failed to load Google Sign-In."));
    document.head.appendChild(script);
  });
}

export default function GoogleAuthButton({ label = "Continue with Google", onError }) {
  const { loginWithGoogle } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const redirectTo = resolveRedirectPath(location);

  const handleClick = async () => {
    onError?.("");
    if (!GOOGLE_CLIENT_ID) {
      // Server-side OAuth2 redirect flow
      window.location.assign(
        `${API_BASE}/api/v1/admin/auth/google?redirect=${encodeURIComponent(redirectTo)}`,
      );
      return;
    }

    setBusy(true);
    try {
      await loadGoogleScript();
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: "openid email profile",
        callback: async (tokenResponse) => {
          if (tokenResponse?.error || !tokenResponse?.access_token) {
            setBusy(false);
            onError?.("Google sign-in was cancelled.");
            return;
          }
          try {
            await loginWithGoogle({ accessToken: tokenResponse.access_token });
            navigate(redirectTo, { replace: true });
          } catch (err) {
            onError?.(err?.message || "Google sign-in failed.");
          } finally {
            setBusy(false);
          }
        },
      });
      client.requestAccessToken({ prompt: "select_account" });
    } catch (err) {
      setBusy(false);
      onError?.(err?.message || "Unable to start Google sign-in.");
    }
  };

  return (
    <Button
      type="button"
      variant="secondary"
      fullWidth
      loading={busy}
      loadingText="Connecting to Google…"
      leftIcon={<GoogleMark />}
      onClick={handleClick}
    >
      {label}
    </Button>
  );
}
