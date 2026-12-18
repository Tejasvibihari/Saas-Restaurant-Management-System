import { useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import RestaurantLogo from "../../../components/ui/RestaurantLogo";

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
  return <Icon name="utensils" className={className} />;
}

export default function SplashScreen({ splash, restaurant, branch, onDismiss }) {
  const [fading, setFading] = useState(false);

  const handleClose = () => {
    setFading(true);
    setTimeout(() => onDismiss?.(), 280);
  };

  useEffect(() => {
    const delayMs = Math.min(10, Math.max(1, Number(splash?.durationSeconds) || 3)) * 1000;
    const timer = setTimeout(() => {
      handleClose();
    }, delayMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!splash) return null;

  const heading = splash.heading || restaurant?.name || branch?.name || "Welcome";
  const iconKind = splash.floatingIcon || "food";

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden px-5 py-8 text-center transition-opacity duration-300 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
      style={{
        backgroundColor: "var(--cust-background)",
        color: "var(--cust-text)",
      }}
    >
      {/* Floating Food / Cafe Background Icons */}
      {iconKind !== "none" && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="cust-float-slow absolute left-6 top-16 -rotate-12 opacity-15"
            style={{ color: "var(--cust-primary)" }}
          >
            <FloatingIconSvg kind={iconKind} className="size-12 sm:size-14" />
          </div>
          <div
            className="cust-float-delayed absolute right-7 top-28 rotate-12 opacity-15"
            style={{ color: "var(--cust-secondary)" }}
          >
            <FloatingIconSvg kind={iconKind} className="size-10 sm:size-12" />
          </div>
          <div
            className="cust-float-delayed absolute bottom-28 left-8 rotate-12 opacity-15"
            style={{ color: "var(--cust-secondary)" }}
          >
            <FloatingIconSvg kind={iconKind} className="size-11 sm:size-13" />
          </div>
          <div
            className="cust-float-slow absolute bottom-20 right-6 -rotate-12 opacity-15"
            style={{ color: "var(--cust-primary)" }}
          >
            <FloatingIconSvg kind={iconKind} className="size-12 sm:size-14" />
          </div>
        </div>
      )}

      {/* Top Header Badge */}
      <div className="relative z-10 flex w-full max-w-md justify-center">
        {splash.header && (
          <span
            className="rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm"
            style={{ backgroundColor: "var(--cust-primary)" }}
          >
            {splash.header}
          </span>
        )}
      </div>

      {/* Plain Background Center Content (no card box) */}
      <div className="relative z-10 my-4 flex w-full max-w-md flex-col items-center gap-4 px-4">
        <RestaurantLogo
          src={splash.logoUrl}
          wide={splash.logoWide}
          alt={heading}
          className="size-20 rounded-3xl shadow-sm"
          wideClassName="h-20 max-w-60 rounded-2xl"
          fallback={
            <div
              className="flex size-18 items-center justify-center rounded-3xl text-white shadow-sm"
              style={{ backgroundColor: "var(--cust-primary)" }}
            >
              <Icon name="utensils" className="size-8" />
            </div>
          }
        />

        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {heading}
          </h1>
          {branch?.name && branch.name !== heading && (
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider opacity-65">
              {branch.name}
            </p>
          )}
        </div>

        <RestaurantLogo
          src={splash.extraImageUrl}
          alt="Welcome"
          className="h-28 w-28 rounded-2xl"
        />

        {splash.quote && (
          <blockquote
            className="max-w-sm border-l-2 pl-3.5 text-left text-sm italic opacity-85"
            style={{ borderColor: "var(--cust-secondary)" }}
          >
            &ldquo;{splash.quote}&rdquo;
          </blockquote>
        )}

        {splash.description && (
          <p className="max-w-sm text-xs leading-relaxed opacity-75 sm:text-sm">
            {splash.description}
          </p>
        )}
      </div>

      {/* Bottom Enter CTA + Footer */}
      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-2.5">
        <Button size="md" onClick={handleClose}>
          Explore Menu →
        </Button>
        {splash.footer && (
          <p className="text-xs opacity-65">{splash.footer}</p>
        )}
      </div>
    </div>
  );
}
