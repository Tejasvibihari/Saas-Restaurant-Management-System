import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import cx from "../../../lib/cx";
import GoogleAuthButton from "../../auth/components/GoogleAuthButton";
import onboardingApi, { IS_MOCK, MOCK_OTP } from "../api/onboardingApi";
import { FormError, TextField } from "../components/Field";
import OtpInput from "../components/OtpInput";
import StepActions from "../components/StepActions";
import StepFrame from "../components/StepFrame";
import { parseIdentifier, passwordStrength, validatePassword } from "../lib/validators";

const OTP_LENGTH = 6;

function maskIdentifier({ type, value }) {
  if (type === "email") {
    const [local, domain] = value.split("@");
    return `${local.slice(0, 1)}${"•".repeat(Math.max(local.length - 1, 2))}@${domain}`;
  }
  return `${value.slice(0, value.startsWith("+") ? 3 : 0)}${"•".repeat(Math.max(value.length - 6, 3))}${value.slice(-3)}`;
}

const STRENGTH_COLORS = ["bg-subtle", "bg-error", "bg-warning", "bg-success/80", "bg-success"];

/**
 * Step 1: sign up with email or mobile, verify OTP, create password.
 * Three phases inside one step: details -> otp -> password.
 */
export default function AccountStep({ flow }) {
  const [phase, setPhase] = useState("details");
  const [name, setName] = useState("");
  const [identifierInput, setIdentifierInput] = useState("");
  const [identifier, setIdentifier] = useState(null); // parsed { type, value }
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const clear = (key) => setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const run = async (task, fallback) => {
    setFormError("");
    setBusy(true);
    try {
      await task();
    } catch (err) {
      setFormError(err?.message || fallback);
    } finally {
      setBusy(false);
    }
  };

  /* Phase 1 — details */
  const submitDetails = (e) => {
    e.preventDefault();
    const parsed = parseIdentifier(identifierInput);
    const next = {};
    if (!name.trim()) next.name = "Enter your full name.";
    if (parsed.error) next.identifier = parsed.error;
    setErrors(next);
    if (Object.keys(next).length) return;

    run(async () => {
      const res = await onboardingApi.requestOtp({ name: name.trim(), identifier: parsed });
      setIdentifier(parsed);
      setCode("");
      setResendIn(res?.resendInSeconds ?? 30);
      setPhase("otp");
    }, "Could not send the verification code.");
  };

  /* Phase 2 — OTP */
  const submitOtp = (e) => {
    e.preventDefault();
    if (code.length < OTP_LENGTH) {
      setErrors({ code: "Enter the 6-digit code." });
      return;
    }
    setErrors({});
    run(async () => {
      const res = await onboardingApi.verifyOtp({ identifier, code });
      setToken(res?.verificationToken ?? "");
      setPhase("password");
    }, "Could not verify the code.");
  };

  const resend = () => {
    if (resendIn > 0 || busy) return;
    run(async () => {
      const res = await onboardingApi.requestOtp({ name: name.trim(), identifier });
      setCode("");
      setResendIn(res?.resendInSeconds ?? 30);
    }, "Could not resend the code.");
  };

  /* Phase 3 — password */
  const submitPassword = (e) => {
    e.preventDefault();
    const problem = validatePassword(password);
    setErrors(problem ? { password: problem } : {});
    if (problem) return;

    run(async () => {
      const res = await onboardingApi.createAccount({
        name: name.trim(),
        identifier,
        verificationToken: token,
        password,
      });
      // Session is now active; guards move the owner on to the next step.
      flow.applyUser(res.user);
    }, "Could not create your account.");
  };

  const strength = passwordStrength(password);
  const titles = {
    details: ["Create your account", "Sign up with your email or mobile number. This creates your Owner account."],
    otp: [
      identifier?.type === "email" ? "Verify your email" : "Verify your mobile number",
      `Enter the ${OTP_LENGTH}-digit code we sent to ${identifier ? maskIdentifier(identifier) : "you"}.`,
    ],
    password: ["Create a password", "You'll use it with your email or mobile number to sign in."],
  };
  const [title, subtitle] = titles[phase];

  return (
    <StepFrame stepKey="account" titleId="onboarding-account-title" title={title} subtitle={subtitle}>
      <FormError>{formError}</FormError>

      {phase === "details" && (
        <>
          <form onSubmit={submitDetails} className="flex flex-col gap-4" noValidate>
            <TextField
              label="Full name"
              autoComplete="name"
              placeholder="Tejasvi Bihari"
              value={name}
              error={errors.name}
              onChange={(e) => {
                setName(e.target.value);
                clear("name");
              }}
              autoFocus
            />
            <TextField
              label="Email or mobile number"
              autoComplete="username"
              inputMode="email"
              placeholder="owner@restaurant.com or +91 98765 43210"
              value={identifierInput}
              error={errors.identifier}
              hint="We'll send a one-time code to verify it."
              onChange={(e) => {
                setIdentifierInput(e.target.value);
                clear("identifier");
              }}
            />
            <StepActions
              primaryLabel="Send verification code"
              loading={busy}
              loadingText={["Sending code…"]}
            />
          </form>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-subtle" />
            <span className="text-xs uppercase tracking-wider text-secondary">or</span>
            <span className="h-px flex-1 bg-subtle" />
          </div>
          <GoogleAuthButton label="Sign up with Google" onError={setFormError} />

          <p className="mt-6 text-center text-[13px] text-secondary">
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-accent hover:underline">
              Sign in
            </Link>
          </p>
        </>
      )}

      {phase === "otp" && (
        <form onSubmit={submitOtp} className="flex flex-col gap-4" noValidate>
          <div>
            <OtpInput
              value={code}
              onChange={(v) => {
                setCode(v);
                setErrors({});
                setFormError("");
              }}
              length={OTP_LENGTH}
              invalid={!!errors.code || !!formError}
              disabled={busy}
              autoFocus
            />
            {errors.code && (
              <p role="alert" className="mt-2 text-xs text-error">
                {errors.code}
              </p>
            )}
            {IS_MOCK && (
              <p className="mt-3 rounded-lg border border-subtle bg-card-2 px-3 py-2 text-xs text-secondary">
                Demo mode: use code <span className="font-semibold text-primary">{MOCK_OTP}</span>
              </p>
            )}
          </div>

          <div className="flex items-center justify-between text-[13px] text-secondary">
            <button
              type="button"
              onClick={() => {
                setPhase("details");
                setFormError("");
                setErrors({});
              }}
              className="font-medium transition-colors hover:text-primary"
            >
              Change {identifier?.type === "email" ? "email" : "number"}
            </button>
            <button
              type="button"
              onClick={resend}
              disabled={resendIn > 0 || busy}
              className={cx(
                "font-medium transition-colors",
                resendIn > 0 ? "cursor-not-allowed opacity-60" : "text-accent hover:underline",
              )}
            >
              {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
            </button>
          </div>

          <StepActions
            primaryLabel="Verify"
            loading={busy}
            loadingText={["Verifying…"]}
            disabled={code.length < OTP_LENGTH}
          />
        </form>
      )}

      {phase === "password" && (
        <form onSubmit={submitPassword} className="flex flex-col gap-4" noValidate>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="onboarding-password" className="text-[13px] font-medium text-primary">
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
              id="onboarding-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              autoFocus
              aria-invalid={errors.password ? true : undefined}
              onChange={(e) => {
                setPassword(e.target.value);
                clear("password");
              }}
              className={cx(
                "h-11 w-full rounded-xl border bg-card-2 px-3.5 text-sm text-primary outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-secondary/70",
                errors.password
                  ? "border-error/70 focus:border-error focus:ring-2 focus:ring-error/20"
                  : "border-subtle focus:border-accent focus:ring-2 focus:ring-accent/20",
              )}
            />
            <div className="mt-2.5 flex items-center gap-3" aria-live="polite">
              <div className="flex flex-1 gap-1.5">
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={cx(
                      "h-1 flex-1 rounded-full transition-colors duration-200",
                      strength.score >= n ? STRENGTH_COLORS[strength.score] : "bg-subtle",
                    )}
                  />
                ))}
              </div>
              <span className="w-16 text-right text-xs text-secondary">{strength.label}</span>
            </div>
            {errors.password ? (
              <p role="alert" className="mt-1.5 text-xs text-error">
                {errors.password}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-secondary">
                Use 8+ characters. Mix letters, numbers and symbols for a stronger password.
              </p>
            )}
          </div>

          <StepActions
            primaryLabel="Create account"
            loading={busy}
            loadingText={["Creating account…", "Setting up your workspace…"]}
          />
        </form>
      )}
    </StepFrame>
  );
}

