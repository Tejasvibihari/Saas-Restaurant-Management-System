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
              <span
                className={cx(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                  selected ? "border-accent bg-accent" : "border-subtle",
                )}
              >
                {selected && <span className="size-1.5 rounded-full bg-white" />}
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
                    <Icon
                      name={locked ? "lock" : "check"}
                      className={cx("size-3.5", locked ? "text-secondary" : "text-success")}
                    />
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
            <Icon name="lock" className="mt-0.5 size-4 text-accent" />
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
