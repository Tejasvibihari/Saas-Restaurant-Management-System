import { useState } from "react";
import { EMAIL_REGEX, PIN_LENGTH } from "../constants";

const emptyPin = () => Array(PIN_LENGTH).fill("");

/**
 * All state, validation and submit logic for the login form.
 * The component only renders what this hook returns.
 *
 * @param {{ onSubmit: (credentials: {email: string, password: string, pin: string}) => Promise<void> }} options
 *   onSubmit should throw an Error with a user-friendly message on failure.
 */
export default function useLoginForm({ onSubmit }) {
  const [email, setEmailValue] = useState("");
  const [password, setPasswordValue] = useState("");
  const [pin, setPinValue] = useState(emptyPin);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  const clearError = (key) => {
    setServerError("");
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const setEmail = (value) => {
    setEmailValue(value);
    clearError("email");
  };

  const setPassword = (value) => {
    setPasswordValue(value);
    clearError("password");
  };

  const setPin = (value) => {
    setPinValue(value);
    clearError("pin");
  };

  const toggleShowPassword = () => setShowPassword((s) => !s);

  const validate = () => {
    const next = {};

    if (!email.trim()) next.email = "Enter your email address.";
    else if (!EMAIL_REGEX.test(email.trim()))
      next.email = "Enter a valid email address.";

    if (!password) next.password = "Enter your password.";

    if (pin.join("").length < PIN_LENGTH)
      next.pin = `Enter your ${PIN_LENGTH}-digit PIN.`;

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || !validate()) return;

    setLoading(true);
    setServerError("");
    try {
      await onSubmit({
        email: email.trim(),
        password,
        pin: pin.join(""),
      });
    } catch (err) {
      setServerError(
        err?.message ||
          "We couldn't sign you in. Check your details and try again.",
      );
      setPinValue(emptyPin());
    } finally {
      setLoading(false);
    }
  };

  return {
    values: { email, password, pin },
    errors,
    serverError,
    loading,
    showPassword,
    setEmail,
    setPassword,
    setPin,
    toggleShowPassword,
    handleSubmit,
  };
}
