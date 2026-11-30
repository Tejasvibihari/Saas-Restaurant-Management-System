import { useId, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Button from "../../../components/ui/Button";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import cx from "../../../lib/cx";
import { resolveRedirectPath } from "../authRedirect";
import AuthShell from "../components/AuthShell";
import GoogleAuthButton from "../components/GoogleAuthButton";
import useAuth from "../hooks/useAuth";

export default function SignupPage() {
  const { signup } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const confirmId = useId();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const redirectTo = resolveRedirectPath(location);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError("Please enter your full name.");
      return;
    }
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await signup({ name: trimmedName, email: trimmedEmail, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err?.message || "Could not create account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      titleId="admin-signup-title"
      title="Create owner account"
      subtitle="Start managing your restaurant branches, menu, and staff in one place."
    >
      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-[13px] text-error"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div>
          <label
            htmlFor={nameId}
            className="mb-1.5 block text-[13px] font-medium text-primary"
          >
            Full name
          </label>
          <input
            id={nameId}
            type="text"
            autoComplete="name"
            placeholder="Tejasvi Bihari"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
        </div>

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
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
        </div>

        <div>
          <label
            htmlFor={confirmId}
            className="mb-1.5 block text-[13px] font-medium text-primary"
          >
            Confirm password
          </label>
          <input
            id={confirmId}
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
        </div>

        <Button
          type="submit"
          fullWidth
          loading={submitting}
          loadingText={["Creating account…", "Setting up your workspace…"]}
          className="mt-1"
        >
          Create account
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-subtle" />
        <span className="text-xs uppercase tracking-wider text-secondary">or</span>
        <span className="h-px flex-1 bg-subtle" />
      </div>

      <GoogleAuthButton label="Sign up with Google" onError={setError} />

      <p className="mt-6 text-center text-[13px] text-secondary">
        Already have an account?{" "}
        <Link
          to="/login"
          state={{ from: location.state?.from }}
          className="font-semibold text-accent hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
