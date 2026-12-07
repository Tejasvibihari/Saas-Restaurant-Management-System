import { useId, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Button from "../../../components/ui/Button";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import { resolveRedirectPath } from "../authRedirect";
import AuthShell from "../components/AuthShell";
import GoogleAuthButton from "../components/GoogleAuthButton";
import useAuth from "../hooks/useAuth";

export default function LoginPage() {
  const { login, staffLogin, applyUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const emailId = useId();
  const passwordId = useId();
  const phoneId = useId();
  const pinId = useId();

  const [mode, setMode] = useState("owner"); // owner | staff
  const [subFlow, setSubFlow] = useState("none"); // none | verify_email | forgot_password | forgot_pin
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newSecret, setNewSecret] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(() => searchParams.get("error") ?? "");

  const redirectTo = resolveRedirectPath(location);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    if (subFlow === "verify_email") {
      if (!/^\d{6}$/.test(otpCode.trim())) {
        setError("Enter the 6-digit verification code sent to your email.");
        return;
      }
      setSubmitting(true);
      try {
        const data = await apiClient.post("/api/v1/admin/auth/verify-email", {
          email: email.trim(),
          code: otpCode.trim(),
        });
        if (data?.user) applyUser(data.user);
        navigate(redirectTo, { replace: true });
      } catch (err) {
        setError(err?.message || "Verification failed.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (subFlow === "forgot_password") {
      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        setError("Enter your registered email address.");
        return;
      }
      setSubmitting(true);
      try {
        if (!otpSent) {
          const data = await apiClient.post("/api/v1/admin/auth/forgot-password", {
            email: trimmedEmail,
          });
          setOtpSent(true);
          setNotice(data?.message || "Reset code sent to your email.");
        } else {
          if (!/^\d{6}$/.test(otpCode.trim()) || newSecret.length < 8) {
            setError("Enter the 6-digit code and a new password (at least 8 characters).");
            return;
          }
          const data = await apiClient.post("/api/v1/admin/auth/reset-password", {
            email: trimmedEmail,
            code: otpCode.trim(),
            newPassword: newSecret,
          });
          setSubFlow("none");
          setOtpSent(false);
          setOtpCode("");
          setNewSecret("");
          setNotice(data?.message || "Password reset successfully. Sign in now.");
        }
      } catch (err) {
        setError(err?.message || "Couldn't reset password.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (subFlow === "forgot_pin") {
      const cleanedPhone = phone.trim();
      if (!cleanedPhone) {
        setError("Enter your registered mobile number.");
        return;
      }
      setSubmitting(true);
      try {
        if (!otpSent) {
          const data = await apiClient.post("/api/v1/admin/auth/staff-forgot-pin", {
            phone: cleanedPhone,
          });
          setOtpSent(true);
          setNotice(data?.message || "Reset code sent if an email is linked.");
        } else {
          if (!/^\d{6}$/.test(otpCode.trim()) || !/^\d{6}$/.test(newSecret.trim())) {
            setError("Enter the 6-digit email code and a new 6-digit PIN.");
            return;
          }
          const data = await apiClient.post("/api/v1/admin/auth/staff-reset-pin", {
            phone: cleanedPhone,
            code: otpCode.trim(),
            newPin: newSecret.trim(),
          });
          setSubFlow("none");
          setOtpSent(false);
          setOtpCode("");
          setNewSecret("");
          setNotice(data?.message || "PIN reset successfully. Sign in now.");
        }
      } catch (err) {
        setError(err?.message || "Couldn't reset PIN.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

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
      if (err?.data?.code === "EMAIL_NOT_VERIFIED") {
        setEmail(err.data.email || trimmedEmail);
        setSubFlow("verify_email");
        setOtpCode("");
        setNotice(err.message);
      } else {
        setError(err?.message || "Sign in failed.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setError("");
    setNotice("");
    try {
      await apiClient.post("/api/v1/admin/auth/resend-verification", { email: email.trim() });
      setNotice("A fresh 6-digit verification code has been sent to your email.");
    } catch (err) {
      setError(err?.message || "Couldn't resend code.");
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
            setNotice("");
            setSubFlow("none");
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
            setNotice("");
            setSubFlow("none");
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

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-accent/30 bg-accent/10 px-3.5 py-2.5 text-[13px] text-primary"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-[13px] text-error"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        {subFlow === "verify_email" ? (
          <>
            <p className="text-xs text-secondary">
              Verifying <strong className="text-primary">{email}</strong>
            </p>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-primary">
                6-digit Email Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={cx(inputBase, inputState(false), "h-11 px-3.5 font-mono tracking-[0.25em]")}
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <button type="button" onClick={handleResendVerification} className="font-semibold text-accent hover:underline">
                Resend code
              </button>
              <button
                type="button"
                onClick={() => { setSubFlow("none"); setError(""); setNotice(""); }}
                className="text-secondary hover:text-primary"
              >
                Back to sign in
              </button>
            </div>
          </>
        ) : subFlow === "forgot_password" ? (
          <>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-primary">
                Registered Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@restaurant.com"
                disabled={otpSent}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              />
            </div>
            {otpSent && (
              <>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-primary">
                    6-digit Reset Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    className={cx(inputBase, inputState(false), "h-11 px-3.5 font-mono tracking-[0.25em]")}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-primary">
                    New Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    value={newSecret}
                    onChange={(e) => setNewSecret(e.target.value)}
                    placeholder="Enter new strong password"
                    className={cx(inputBase, inputState(false), "h-11 px-3.5")}
                  />
                </div>
              </>
            )}
            <button
              type="button"
              onClick={() => { setSubFlow("none"); setOtpSent(false); setOtpCode(""); setNewSecret(""); setError(""); setNotice(""); }}
              className="self-start text-xs font-semibold text-secondary hover:text-primary"
            >
              ← Back to sign in
            </button>
          </>
        ) : subFlow === "forgot_pin" ? (
          <>
            <p className="text-xs text-secondary">
              Enter your mobile number to receive a reset code on your registered email, or ask your Owner / Branch Manager to override your PIN.
            </p>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-primary">
                Registered Mobile Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 00000"
                disabled={otpSent}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              />
            </div>
            {otpSent && (
              <>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-primary">
                    6-digit Email Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    className={cx(inputBase, inputState(false), "h-11 px-3.5 font-mono tracking-[0.25em]")}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-primary">
                    New 6-digit PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={newSecret}
                    onChange={(e) => setNewSecret(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="••••••"
                    className={cx(inputBase, inputState(false), "h-11 px-3.5 font-mono tracking-[0.25em]")}
                  />
                </div>
              </>
            )}
            <button
              type="button"
              onClick={() => { setSubFlow("none"); setOtpSent(false); setOtpCode(""); setNewSecret(""); setError(""); setNotice(""); }}
              className="self-start text-xs font-semibold text-secondary hover:text-primary"
            >
              ← Back to PIN login
            </button>
          </>
        ) : mode === "owner" ? (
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
              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => { setSubFlow("forgot_pin"); setOtpSent(false); setOtpCode(""); setNewSecret(""); setError(""); setNotice(""); }}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  Forgot PIN?
                </button>
              </div>
            </div>
          </>
        )}

        {subFlow === "none" && mode === "owner" && (
          <div className="-mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => { setSubFlow("forgot_password"); setOtpSent(false); setOtpCode(""); setNewSecret(""); setError(""); setNotice(""); }}
              className="text-xs font-semibold text-accent hover:underline"
            >
              Forgot password?
            </button>
          </div>
        )}

        <Button
          type="submit"
          fullWidth
          loading={submitting}
          loadingText={["Please wait…", "Processing…"]}
          className="mt-1"
        >
          {subFlow === "verify_email"
            ? "Verify & Sign in"
            : subFlow === "forgot_password"
              ? otpSent
                ? "Reset Password"
                : "Send Reset Code"
              : subFlow === "forgot_pin"
                ? otpSent
                  ? "Reset PIN"
                  : "Send PIN Reset Code"
                : mode === "staff"
                  ? "Sign in with PIN"
                  : "Sign in"}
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
