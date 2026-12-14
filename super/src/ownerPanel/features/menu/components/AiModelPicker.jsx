import { useState } from "react";
import OtpInput from "../../onboarding/components/OtpInput";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import cx from "../../../lib/cx";

const FALLBACK_MODELS = [
  { id: "gemini", label: "Gemini", premium: false, available: true, requiresPin: false },
  { id: "openai", label: "ChatGPT (OpenAI)", premium: true, available: false, requiresPin: true },
];

const DESCRIPTIONS = {
  gemini: "Fast and included. Works well for most menus.",
  openai: "Premium model for hard-to-read menus. Needs a PIN.",
};

/** Small mark for each model, so the cards are easy to tell apart. */
function ModelMark({ id }) {
  if (id === "gemini") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
        <defs>
          <linearGradient id="ai-mark-gemini" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4f8cff" />
            <stop offset="1" stopColor="#a77bff" />
          </linearGradient>
        </defs>
        <path
          fill="url(#ai-mark-gemini)"
          d="M12 2c.6 5.3 4.7 9.4 10 10-5.3.6-9.4 4.7-10 10-.6-5.3-4.7-9.4-10-10 5.3-.6 9.4-4.7 10-10Z"
        />
      </svg>
    );
  }
  if (id === "openai") {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-5 text-primary"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      >
        {[0, 60, 120].map((deg) => (
          <ellipse key={deg} cx="12" cy="12" rx="9" ry="4" transform={`rotate(${deg} 12 12)`} />
        ))}
        <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return <Icon name="sparkles" className="size-5 text-accent" />;
}

/**
 * Lets the restaurant choose which AI reads the menu. Gemini is the default;
 * ChatGPT is premium and asks for the 6-digit PIN set by the Super Admin
 * before it can be selected.
 */
export default function AiModelPicker({
  models,
  value,
  onChange,
  unlocked,
  onUnlock,
  pinLength = 6,
  disabled = false,
}) {
  const list = models?.length ? models : FALLBACK_MODELS;
  const [pinFor, setPinFor] = useState(null); // model id waiting for a PIN
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [checking, setChecking] = useState(false);

  const choose = (model) => {
    if (disabled || model.id === value) return;
    if (!model.available) return;
    if (model.requiresPin && !unlocked) {
      setPinFor(model.id);
      setPin("");
      setPinError("");
      return;
    }
    setPinFor(null);
    onChange(model.id);
  };

  const submitPin = async (e) => {
    e?.preventDefault();
    if (pin.length !== pinLength) {
      setPinError(`Enter all ${pinLength} digits.`);
      return;
    }
    setChecking(true);
    setPinError("");
    try {
      await onUnlock(pin);
      onChange(pinFor);
      setPinFor(null);
      setPin("");
    } catch (err) {
      setPinError(err?.message || "Incorrect PIN.");
      setPin("");
    } finally {
      setChecking(false);
    }
  };

  const pinModel = list.find((m) => m.id === pinFor);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-subtle bg-card-2 px-4 py-3">
      <div>
        <p className="text-xs font-semibold text-primary">AI model</p>
        <p className="text-[11px] text-secondary">Choose which AI reads your menu.</p>
      </div>

      <div role="radiogroup" aria-label="AI model" className="grid gap-2 sm:grid-cols-2">
        {list.map((model) => {
          const selected = model.id === value;
          const locked = model.requiresPin && !unlocked;
          const unavailable = !model.available;
          return (
            <button
              key={model.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled || unavailable}
              onClick={() => choose(model)}
              className={cx(
                "flex items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                selected
                  ? "border-accent/50 bg-accent/10"
                  : "border-subtle bg-card hover:border-accent/40",
                (disabled || unavailable) && "cursor-not-allowed opacity-60 hover:border-subtle",
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-subtle bg-elevated">
                <ModelMark id={model.id} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                  {model.label}
                  {model.id === "gemini" && (
                    <span className="rounded-full border border-subtle px-1.5 text-[10px] font-medium text-secondary">
                      Default
                    </span>
                  )}
                  {model.premium && (
                    <span
                      className={cx(
                        "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold",
                        locked
                          ? "border-warning/40 bg-warning/10 text-warning"
                          : "border-success/40 bg-success/10 text-success",
                      )}
                    >
                      <Icon name={locked ? "lock" : "check"} className="size-3" />
                      {locked ? "Locked" : "Unlocked"}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-[11px] text-secondary">
                  {unavailable
                    ? model.configured === false
                      ? "Not set up on the server yet."
                      : "Not enabled for your account yet."
                    : DESCRIPTIONS[model.id] ?? ""}
                </span>
              </span>
              <span
                className={cx(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                  selected ? "border-accent bg-accent" : "border-subtle",
                )}
              >
                {selected && <span className="size-1.5 rounded-full bg-white" />}
              </span>
            </button>
          );
        })}
      </div>

      {pinModel && (
        <form
          onSubmit={submitPin}
          className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-card p-3"
        >
          <div className="flex items-start gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 text-accent">
              <Icon name="lock" className="size-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-primary">Enter PIN to unlock {pinModel.label}</p>
              <p className="text-[11px] text-secondary">
                Ask your platform administrator for the {pinLength}-digit PIN.
              </p>
            </div>
          </div>
          <OtpInput
            value={pin}
            onChange={(next) => {
              setPin(next);
              if (pinError) setPinError("");
            }}
            length={pinLength}
            invalid={Boolean(pinError)}
            disabled={checking}
            autoFocus
            masked
            label="Premium AI PIN"
          />
          {pinError && (
            <p role="alert" className="text-[11px] font-medium text-error">
              {pinError}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" loading={checking} disabled={pin.length !== pinLength}>
              Unlock
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={checking}
              onClick={() => {
                setPinFor(null);
                setPin("");
                setPinError("");
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
