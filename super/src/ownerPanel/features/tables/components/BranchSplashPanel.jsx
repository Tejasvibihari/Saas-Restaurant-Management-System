import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import ImageUpload from "../../../components/ui/ImageUpload";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import CustomerLogoPicker from "../../settings/components/CustomerLogoPicker";
import { resolveCustomerLogo } from "../../settings/customerLogo";

const FLOATING_ICON_OPTIONS = [
  { id: "food", label: "Food & Dining", emoji: "🍽️" },
  { id: "cafe", label: "Cafe & Coffee", emoji: "☕" },
  { id: "pizza", label: "Pizza & Fast Food", emoji: "🍕" },
  { id: "dessert", label: "Desserts & Bakery", emoji: "🧁" },
  { id: "drinks", label: "Drinks & Lounge", emoji: "🍹" },
  { id: "none", label: "None", emoji: "⊘" },
];

function FloatingIconSvg({ kind, className = "" }) {
  if (kind === "cafe") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
        <path d="M17 8h1.5a2.5 2.5 0 0 1 0 5H17M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Z" />
        <path d="M8 3v2M12 3v2" />
      </svg>
    );
  }
  if (kind === "pizza") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
        <path d="M12 3 3 20l18-5L12 3Z" />
        <circle cx="11" cy="12" r="1.2" fill="currentColor" />
        <circle cx="14" cy="15" r="1.2" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "dessert") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
        <path d="M6 13h12l-1.5 7h-9L6 13Z" />
        <path d="M5 13a4 4 0 0 1 3-3.9 4 4 0 0 1 8 0A4 4 0 0 1 19 13" />
        <circle cx="12" cy="5" r="1.5" />
      </svg>
    );
  }
  if (kind === "drinks") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
        <path d="M5 4h14l-7 8v8M8 20h8" />
      </svg>
    );
  }
  // Default: food
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
      <path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M16 3v18M16 3c2.5 0 4 2.2 4 5.5S18.5 14 16 14" />
    </svg>
  );
}

export default function BranchSplashPanel({
  branch,
  mainBranchSplash,
  restaurantName,
  theme,
  splash,
  logo,
  canEditLogo,
  onChange,
  onSave,
  saving,
  error,
  notice,
}) {
  const effectiveSplash =
    !branch?.isMainBranch && splash.useMainBranchSplash && mainBranchSplash
      ? { ...splash, ...mainBranchSplash, useMainBranchSplash: true }
      : splash;

  const isInherited = !branch?.isMainBranch && splash.useMainBranchSplash;
  const iconKind = effectiveSplash.floatingIcon || "food";
  const previewLogo = resolveCustomerLogo(
    logo.appearance,
    (isInherited ? mainBranchSplash : branch?.splashScreen)?.logoUrl,
  );

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left: Splash Screen Controls */}
      <DashboardCard className="flex flex-col gap-4 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
              Splash Screen Settings — {branch?.name}
            </p>
            <p className="mt-1 text-xs text-secondary">
              Shown for a moment when customers scan a QR code before opening the menu.
            </p>
          </div>
          <Button size="sm" loading={saving} onClick={onSave}>
            Save Splash Screen
          </Button>
        </div>

        <div className="flex flex-wrap gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-subtle bg-card-2/60 px-3.5 py-2 text-xs font-medium text-primary">
            <input
              type="checkbox"
              checked={splash.enabled}
              onChange={(e) => onChange({ enabled: e.target.checked })}
              className="size-4 accent-[var(--color-accent)]"
            />
            Enable Splash Screen on QR Scan
          </label>

          {!branch?.isMainBranch && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-subtle bg-card-2/60 px-3.5 py-2 text-xs font-medium text-primary">
              <input
                type="checkbox"
                checked={splash.useMainBranchSplash}
                onChange={(e) =>
                  onChange({ useMainBranchSplash: e.target.checked })
                }
                className="size-4 accent-[var(--color-accent)]"
              />
              Share Main Branch Splash Screen
            </label>
          )}
        </div>

        {isInherited && (
          <p className="rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-accent">
            This branch is sharing the Main Branch&apos;s splash screen. Uncheck
            &ldquo;Share Main Branch Splash Screen&rdquo; to customize this branch
            separately.
          </p>
        )}

        <div
          className={cx(
            "grid gap-3 sm:grid-cols-2",
            isInherited && "pointer-events-none opacity-55",
          )}
        >
          {/* Floating Background Icon Selector */}
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-primary">
              Floating Background Icons
            </label>
            <div className="flex flex-wrap gap-2">
              {FLOATING_ICON_OPTIONS.map((opt) => {
                const active = iconKind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ floatingIcon: opt.id })}
                    className={cx(
                      "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "border-accent/60 bg-accent/15 text-accent"
                        : "border-subtle bg-card-2 text-secondary hover:text-primary",
                    )}
                  >
                    <span>{opt.emoji}</span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              Header (small top label)
            </label>
            <input
              type="text"
              value={effectiveSplash.header}
              onChange={(e) => onChange({ header: e.target.value })}
              placeholder="e.g. Namaste & Welcome"
              className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              Heading (Restaurant / Branch Title)
            </label>
            <input
              type="text"
              value={effectiveSplash.heading}
              onChange={(e) => onChange({ heading: e.target.value })}
              placeholder={restaurantName || branch?.name || "Restaurant Name"}
              className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-primary">
              Quote
            </label>
            <input
              type="text"
              value={effectiveSplash.quote}
              onChange={(e) => onChange({ quote: e.target.value })}
              placeholder="e.g. Good food is the foundation of genuine happiness."
              className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-primary">
              Small Description
            </label>
            <textarea
              rows={2}
              value={effectiveSplash.description}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="e.g. Freshly prepared dishes crafted for your table."
              className={cx(inputBase, inputState(false), "p-3 text-xs")}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              Footer Text
            </label>
            <input
              type="text"
              value={effectiveSplash.footer}
              onChange={(e) => onChange({ footer: e.target.value })}
              placeholder="e.g. Tap below or wait a moment..."
              className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary">
              Auto-open delay (seconds)
            </label>
            <input
              type="number"
              min="1"
              max="10"
              value={effectiveSplash.durationSeconds}
              onChange={(e) =>
                onChange({ durationSeconds: Number(e.target.value) || 3 })
              }
              className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
            />
          </div>

          <ImageUpload
            label="Extra Illustration / Namaste Image"
            hint="Shown on splash screen (e.g. Namaste icon)"
            value={effectiveSplash.extraImageUrl}
            onChange={(url) => onChange({ extraImageUrl: url })}
            aspect={1}
          />
        </div>

        <div className="border-t border-subtle pt-4">
          {logo.appearance ? (
            <CustomerLogoPicker
              appearance={logo.appearance}
              onChange={logo.change}
              allowUpload
              disabled={!canEditLogo}
              hint={
                canEditLogo
                  ? "This is the same logo as in Settings: changing it here updates the QR menu and splash screen of every branch."
                  : "Only the restaurant owner can change the logo."
              }
            />
          ) : logo.error ? (
            <div className="flex flex-wrap items-center gap-3 text-xs text-error">
              <span>{logo.error}</span>
              <Button variant="secondary" size="sm" onClick={logo.reload}>
                Try again
              </Button>
            </div>
          ) : (
            <p className="text-xs text-secondary">Loading logos…</p>
          )}
        </div>

        {error && <p className="text-xs text-error">{error}</p>}
        {notice && <p className="text-xs text-accent">{notice}</p>}
      </DashboardCard>

      {/* Right: Plain Background Live Splash Preview with Floating Icons */}
      <DashboardCard className="flex flex-col gap-4 xl:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            Live Splash Preview (Plain Background)
          </p>
          <span className="rounded-full bg-card-2 px-2.5 py-0.5 text-[11px] font-medium text-secondary">
            {effectiveSplash.enabled ? `${effectiveSplash.durationSeconds}s` : "Disabled"}
          </span>
        </div>

        <div
          className="relative flex min-h-[430px] flex-col items-center justify-between overflow-hidden rounded-3xl border border-subtle p-6 text-center transition-colors"
          style={{
            backgroundColor: theme.backgroundColor,
            color: theme.textColor,
          }}
        >
          {/* Floating Background Icons */}
          {iconKind !== "none" && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                className="absolute left-5 top-14 -rotate-12 opacity-15"
                style={{ color: theme.primaryColor }}
              >
                <FloatingIconSvg kind={iconKind} className="size-10" />
              </div>
              <div
                className="absolute right-6 top-24 rotate-12 opacity-15"
                style={{ color: theme.secondaryColor }}
              >
                <FloatingIconSvg kind={iconKind} className="size-8" />
              </div>
              <div
                className="absolute bottom-24 left-7 rotate-12 opacity-15"
                style={{ color: theme.secondaryColor }}
              >
                <FloatingIconSvg kind={iconKind} className="size-9" />
              </div>
              <div
                className="absolute bottom-16 right-5 -rotate-12 opacity-15"
                style={{ color: theme.primaryColor }}
              >
                <FloatingIconSvg kind={iconKind} className="size-11" />
              </div>
            </div>
          )}

          {/* Top Header */}
          <div className="relative z-10 flex w-full flex-col items-center">
            {effectiveSplash.header && (
              <span
                className="rounded-full px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: theme.primaryColor }}
              >
                {effectiveSplash.header}
              </span>
            )}
          </div>

          {/* Plain Center Content (no card box) */}
          <div className="relative z-10 my-4 flex w-full flex-col items-center gap-3.5 px-2">
            {previewLogo.url ? (
              <img
                src={resolveMediaUrl(previewLogo.url)}
                alt="Splash logo"
                className={
                  previewLogo.wide
                    ? "h-16 max-w-48 rounded-xl object-contain"
                    : "size-16 rounded-2xl object-cover shadow-sm"
                }
              />
            ) : (
              <div
                className="flex size-14 items-center justify-center rounded-2xl text-lg font-extrabold text-white shadow-sm"
                style={{ backgroundColor: theme.primaryColor }}
              >
                {(effectiveSplash.heading || restaurantName || branch?.name || "R")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
            )}

            <h3 className="text-2xl font-extrabold tracking-tight">
              {effectiveSplash.heading || restaurantName || branch?.name}
            </h3>

            {effectiveSplash.extraImageUrl && (
              <img
                src={resolveMediaUrl(effectiveSplash.extraImageUrl)}
                alt="Welcome illustration"
                className="h-24 w-24 rounded-2xl object-cover"
              />
            )}

            {effectiveSplash.quote && (
              <blockquote
                className="max-w-xs border-l-2 pl-3 text-left text-xs italic opacity-85"
                style={{ borderColor: theme.secondaryColor }}
              >
                &ldquo;{effectiveSplash.quote}&rdquo;
              </blockquote>
            )}

            {effectiveSplash.description && (
              <p className="max-w-xs text-xs leading-relaxed opacity-75">
                {effectiveSplash.description}
              </p>
            )}
          </div>

          {/* Footer & Enter Button */}
          <div className="relative z-10 flex w-full flex-col items-center gap-2">
            <span
              className="rounded-full px-5 py-2 text-xs font-bold text-white shadow-sm"
              style={{ backgroundColor: theme.primaryColor }}
            >
              Explore Menu →
            </span>
            {effectiveSplash.footer && (
              <p className="text-[11px] opacity-65">{effectiveSplash.footer}</p>
            )}
          </div>
        </div>
      </DashboardCard>
    </div>
  );
}
