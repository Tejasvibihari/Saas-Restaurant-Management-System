import { useId } from "react";
import Button from "../../../components/ui/Button";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import { LOGIN_LOADING_TEXTS, PIN_LENGTH } from "../constants";
import useLoginForm from "../hooks/useLoginForm";
import PinInput from "./PinInput";

function EyeIcon({ off }) {
  return (
    <svg
      className="size-[18px]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}

function Field({ label, error, htmlFor, children }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="block text-[13px] text-secondary">
        {label}
      </label>
      {children}
      {error && (
        <p
          id={`${htmlFor}-error`}
          className="animate-slide-in text-xs text-error"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Presentational login form. All logic lives in features/auth/hooks/useLoginForm.
 *
 * @param {{ onSubmit: (credentials: {email: string, password: string, pin: string}) => Promise<void> }} props
 */
export default function LoginForm({ onSubmit }) {
  const uid = useId();
  const emailId = `${uid}-email`;
  const passwordId = `${uid}-password`;
  const pinId = `${uid}-pin`;

  const {
    values,
    errors,
    serverError,
    loading,
    showPassword,
    setEmail,
    setPassword,
    setPin,
    toggleShowPassword,
    handleSubmit,
  } = useLoginForm({ onSubmit });

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {serverError && (
        <div
          role="alert"
          className="animate-slide-in rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-[13px] text-error"
        >
          {serverError}
        </div>
      )}

      <Field label="Email" htmlFor={emailId} error={errors.email}>
        <input
          id={emailId}
          type="email"
          autoComplete="email"
          placeholder="you@restaurant.com"
          value={values.email}
          disabled={loading}
          aria-invalid={!!errors.email || undefined}
          aria-describedby={errors.email ? `${emailId}-error` : undefined}
          onChange={(e) => setEmail(e.target.value)}
          className={`${inputBase} ${inputState(errors.email)} h-11 px-4`}
        />
      </Field>

      <Field label="Password" htmlFor={passwordId} error={errors.password}>
        <div className="relative">
          <input
            id={passwordId}
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={values.password}
            disabled={loading}
            aria-invalid={!!errors.password || undefined}
            aria-describedby={
              errors.password ? `${passwordId}-error` : undefined
            }
            onChange={(e) => setPassword(e.target.value)}
            className={`${inputBase} ${inputState(errors.password)} h-11 pl-4 pr-12`}
          />
          <button
            type="button"
            onClick={toggleShowPassword}
            disabled={loading}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-secondary transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <EyeIcon off={showPassword} />
          </button>
        </div>
      </Field>

      <div className="space-y-2">
        <span id={`${pinId}-label`} className="block text-[13px] text-secondary">
          {PIN_LENGTH}-digit PIN
        </span>
        <PinInput
          id={pinId}
          value={values.pin}
          disabled={loading}
          invalid={!!errors.pin}
          onChange={setPin}
        />
        {errors.pin && (
          <p className="animate-slide-in text-xs text-error" role="alert">
            {errors.pin}
          </p>
        )}
      </div>

      <Button
        type="submit"
        fullWidth
        className="mt-2"
        loading={loading}
        loadingText={LOGIN_LOADING_TEXTS}
      >
        Sign in
      </Button>
    </form>
  );
}
