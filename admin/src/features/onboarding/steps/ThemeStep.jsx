import { useEffect, useState } from "react";
import Icon from "../../../components/ui/Icon";
import Pressable from "../../../components/ui/Pressable";
import cx from "../../../lib/cx";
import onboardingApi from "../api/onboardingApi";
import { FormError } from "../components/Field";
import StepActions from "../components/StepActions";
import StepFrame from "../components/StepFrame";
import { CUSTOM_COLOR_PRESETS, suggestTheme, THEME_PRESETS } from "../config/onboardingConfig";

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Step 7: theme. Cuisine seeds the suggestion; everything stays editable later. */
export default function ThemeStep({ flow }) {
  const suggested = suggestTheme(flow.user?.restaurant?.cuisine);
  const [theme, setTheme] = useState(suggested);
  const [customColor, setCustomColor] = useState("#a78bfa");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const preset = THEME_PRESETS.find((t) => t.value === theme);
  const accent = theme === "custom" ? (HEX.test(customColor) ? customColor : "#a78bfa") : preset.accent;

  // Live-preview the accent across the whole page while choosing.
  useEffect(() => {
    document.documentElement.style.setProperty("--color-accent", accent);
  }, [accent]);

  const submit = async (e) => {
    e.preventDefault();
    if (theme === "custom" && !HEX.test(customColor)) {
      setFormError("Enter a valid color like #8ab4ff.");
      return;
    }
    setFormError("");
    setBusy(true);
    try {
      const res = await onboardingApi.saveTheme({ cuisineTheme: theme, primaryColor: accent });
      flow.applyUser(res.user);
      flow.remember({ themeLabel: preset.label });
      flow.goNext();
    } catch (err) {
      setFormError(err?.message || "Could not save your theme.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepFrame
      stepKey="theme"
      titleId="onboarding-theme-title"
      title={`Choose your ${flow.businessType.noun} theme`}
      subtitle="We picked a starting point from your cuisine. It's just a suggestion — change it any time in Settings."
    >
      <FormError>{formError}</FormError>
      <form onSubmit={submit} noValidate>
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {THEME_PRESETS.map((t) => {
            const active = t.value === theme;
            const swatch = t.value === "custom" ? customColor : t.accent;
            return (
              <Pressable
                key={t.value}
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(t.value)}
                className={cx(
                  "flex flex-col items-start gap-3 rounded-2xl border p-3.5 text-left transition-[border-color,background-color] duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  active
                    ? "border-accent/60 bg-accent/[0.07]"
                    : "border-subtle bg-card-2 hover:border-hairline hover:bg-elevated",
                )}
              >
                <span className="flex w-full items-center justify-between">
                  <span
                    className="size-8 rounded-full border border-subtle shadow-sm"
                    style={{
                      background:
                        t.value === "custom" && !HEX.test(swatch)
                          ? "conic-gradient(#ef4f5a,#f0a43a,#9acd4f,#2fb8a7,#8ab4ff,#a78bfa,#ef4f5a)"
                          : `linear-gradient(135deg, ${swatch}, color-mix(in srgb, ${swatch} 55%, #000))`,
                    }}
                  />
                  {active && (
                    <span className="flex size-5 items-center justify-center rounded-full bg-accent text-app">
                      <Icon name="check" className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-primary">{t.label}</span>
                  <span className="block text-xs text-secondary">{t.note}</span>
                  {t.value === suggested && suggested !== "custom" && (
                    <span className="mt-1.5 inline-block rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">
                      Suggested
                    </span>
                  )}
                </span>
              </Pressable>
            );
          })}
        </div>

        {theme === "custom" && (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-subtle bg-card-2 p-3.5 animate-fade-in">
            <div className="flex items-center gap-2.5">
              <label
                aria-label="Pick a custom color"
                className="relative flex size-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-subtle bg-card"
              >
                <input
                  type="color"
                  value={HEX.test(customColor) ? customColor : "#a78bfa"}
                  onChange={(e) => setCustomColor(e.target.value)}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
                <span className="size-6 rounded-lg border border-subtle" style={{ backgroundColor: accent }} />
              </label>
              <input
                aria-label="Custom color hex"
                value={customColor}
                spellCheck={false}
                onChange={(e) => setCustomColor(e.target.value)}
                className={cx(
                  "h-10 w-full rounded-xl border bg-card px-3 font-mono text-sm text-primary outline-none transition-[border-color,box-shadow] duration-150",
                  HEX.test(customColor)
                    ? "border-subtle focus:border-accent focus:ring-2 focus:ring-accent/20"
                    : "border-error/70 focus:border-error focus:ring-2 focus:ring-error/20",
                )}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {CUSTOM_COLOR_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  aria-label={`Use color ${hex}`}
                  onClick={() => setCustomColor(hex)}
                  className={cx(
                    "size-6 rounded-full border transition-transform hover:scale-110",
                    customColor.toLowerCase() === hex ? "border-primary ring-2 ring-accent/50" : "border-subtle",
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Mini preview of how the accent shows up in the dashboard */}
        <div className="mt-5 rounded-2xl border border-subtle bg-card-2 p-4" aria-hidden="true">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-secondary">Preview</p>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="rounded-full px-4 py-1.5 text-[13px] font-semibold text-app"
              style={{ backgroundColor: accent }}
            >
              New order
            </span>
            <span
              className="rounded-full border px-3 py-1 text-xs font-semibold"
              style={{ borderColor: `color-mix(in srgb, ${accent} 45%, transparent)`, color: accent }}
            >
              Preparing
            </span>
            <span className="h-1.5 w-28 overflow-hidden rounded-full bg-subtle">
              <span className="block h-full w-2/3 rounded-full" style={{ backgroundColor: accent }} />
            </span>
          </div>
        </div>

        <StepActions
          onBack={flow.goBack}
          primaryLabel="Apply theme"
          loading={busy}
          loadingText={["Applying theme…"]}
        />
      </form>
    </StepFrame>
  );
}
