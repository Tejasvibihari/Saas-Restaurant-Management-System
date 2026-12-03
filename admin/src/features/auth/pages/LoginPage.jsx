import { useId, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Button from "../../../components/ui/Button";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import cx from "../../../lib/cx";
import { resolveRedirectPath } from "../authRedirect";
import AuthShell from "../components/AuthShell";
import GoogleAuthButton from "../components/GoogleAuthButton";
import useAuth from "../hooks/useAuth";

export default function LoginPage() {
  const { login, staffLogin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const emailId = useId();
  const passwordId = useId();
  const phoneId = useId();
  const pinId = useId();

  const [mode, setMode] = useState("owner"); // owner | staff
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(() => searchParams.get("error") ?? "");

  const redirectTo = resolveRedirectPath(location);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "staff") {
      const cleanedPhone = phone.trim();
      const cleanedPin = pin.trim();
      if (!cleanedPhone || !/^\d{6}$/.test(cleanedPin)) {
        setError("Enter your mobile number and 6-digit PIN.");
        return;
      }
      setSubmitting(true);
      try {
        await staffLogin({ phone: cleanedPhone, pin: cleanedPin });
        navigate(redirectTo, { replace: true });
      } catch (err) {
        setError(err?.message || "Invalid mobile number or PIN.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: trimmedEmail, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err?.message || "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      titleId="admin-login-title"
      title="Welcome back"
      subtitle={
        mode === "staff"
          ? "Sign in with your registered mobile number and 6-digit PIN."
          : "Sign in to manage your restaurant branches, menu, and settings."
      }
    >
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-subtle bg-card-2 p-1">
        <button
          type="button"
          onClick={() => {
            setError("");
            setMode("owner");
          }}
          className={cx(
            "rounded-lg py-2 text-xs font-semibold transition-colors",
            mode === "owner" ? "bg-elevated text-primary shadow-sm" : "text-secondary",
          )}
        >
          Owner
        </button>
        <button
          type="button"
          onClick={() => {
            setError("");
            setMode("staff");
          }}
          className={cx(
            "rounded-lg py-2 text-xs font-semibold transition-colors",
            mode === "staff" ? "bg-elevated text-primary shadow-sm" : "text-secondary",
          )}
        >
          Staff / Manager (PIN)
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-[13px] text-error"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        {mode === "owner" ? (
          <>
            <div>
              <label
                htmlFor={emailId}
                className="mb-1.5 block text-[13px] font-medium text-primary"
              >
                Email address
              </label>
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                placeholder="owner@restaurant.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor={passwordId}
                  className="text-[13px] font-medium text-primary"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="text-xs font-medium text-secondary transition-colors hover:text-primary"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id={passwordId}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label
                htmlFor={phoneId}
                className="mb-1.5 block text-[13px] font-medium text-primary"
              >
                Mobile number
              </label>
              <input
                id={phoneId}
                type="tel"
                autoComplete="tel"
                placeholder="+91 98765 00000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              />
            </div>

            <div>
              <label
                htmlFor={pinId}
                className="mb-1.5 block text-[13px] font-medium text-primary"
              >
                6-digit PIN
              </label>
              <input
                id={pinId}
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="801109"
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className={cx(
                  inputBase,
                  inputState(false),
                  "h-11 px-3.5 font-mono tracking-[0.25em]",
                )}
              />
            </div>
          </>
        )}

        <Button
          type="submit"
          fullWidth
          loading={submitting}
          loadingText={["Signing in…", "Checking credentials…"]}
          className="mt-1"
        >
          {mode === "staff" ? "Sign in with PIN" : "Sign in"}
        </Button>
      </form>

      {mode === "owner" && (
        <>
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-subtle" />
            <span className="text-xs uppercase tracking-wider text-secondary">
              or
            </span>
            <span className="h-px flex-1 bg-subtle" />
          </div>

          <GoogleAuthButton label="Continue with Google" onError={setError} />

          <p className="mt-6 text-center text-[13px] text-secondary">
            New restaurant owner?{" "}
            <Link
              to="/signup"
              state={{ from: location.state?.from }}
              className="font-semibold text-accent hover:underline"
            >
              Create an account
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
