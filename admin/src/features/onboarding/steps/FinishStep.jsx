import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import onboardingApi from "../api/onboardingApi";
import { FormError } from "../components/Field";
import { MENU_CHOICES } from "../config/onboardingConfig";

const CAPABILITIES = [
  { icon: "store", label: "Branch" },
  { icon: "menuBook", label: "Menu" },
  { icon: "orders", label: "Orders" },
  { icon: "users", label: "Staff" },
  { icon: "settings", label: "Settings" },
];

/** Step 8: success screen. "Go to Dashboard" marks onboarding complete. */
export default function FinishStep({ flow }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { user, businessType, branch, manager, themeLabel } = flow;
  const menuChoice = MENU_CHOICES.find((m) => m.value === user?.onboarding?.menuSetupChoice);

  const summary = [
    { icon: businessType.icon, label: businessType.label, value: [user?.restaurant?.name, user?.restaurant?.cuisine].filter(Boolean).join(" · ") },
    { icon: "mapPin", label: "Branch", value: branch?.name },
    { icon: "user", label: "Manager", value: manager ? `${manager.name} (invited)` : "You" },
    { icon: "menuBook", label: "Menu", value: menuChoice ? (menuChoice.value === "skipped" ? "Add later" : "Started") : "" },
    { icon: "palette", label: "Theme", value: themeLabel },
  ].filter((row) => row.value);

  const finish = async () => {
    setError("");
    setBusy(true);
    try {
      const res = await onboardingApi.complete();
      flow.applyUser(res.user);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err?.message || "Could not finish setup. Please try again.");
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="onboarding-finish-title">
      <div className="flex flex-col items-center text-center">
        <div className="relative mb-5 flex size-16 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-success/20 [animation-iteration-count:2]" />
          <span className="relative flex size-16 items-center justify-center rounded-full border border-success/40 bg-success/15 text-success animate-pop">
            <Icon name="check" className="size-8" strokeWidth={2.4} />
          </span>
        </div>
        <h1 id="onboarding-finish-title" className="text-[26px] font-semibold leading-tight text-primary">
          Your {businessType.noun} is ready!
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-secondary">
          You can now manage your branch, menu, orders, staff and settings from your dashboard.
        </p>
      </div>

      {summary.length > 0 && (
        <ul className="mt-6 divide-y divide-subtle overflow-hidden rounded-2xl border border-subtle bg-card-2">
          {summary.map((row) => (
            <li key={row.label} className="flex items-center gap-3 px-4 py-3">
              <Icon name={row.icon} className="size-[18px] shrink-0 text-accent" />
              <span className="w-20 shrink-0 text-xs font-medium uppercase tracking-wider text-secondary">
                {row.label}
              </span>
              <span className="min-w-0 truncate text-sm text-primary">{row.value}</span>
            </li>
          ))}
        </ul>
      )}

      <ul className="mt-5 flex flex-wrap justify-center gap-2">
        {CAPABILITIES.map((c) => (
          <li
            key={c.label}
            className="flex items-center gap-1.5 rounded-full border border-subtle bg-card-2 px-3 py-1.5 text-xs font-medium text-secondary"
          >
            <Icon name={c.icon} className="size-3.5 text-accent" />
            {c.label}
          </li>
        ))}
      </ul>

      <div className="mt-7">
        <FormError>{error}</FormError>
        <Button
          fullWidth
          size="lg"
          onClick={finish}
          loading={busy}
          loadingText={["Opening your dashboard…"]}
        >
          Go to Dashboard
        </Button>
      </div>
    </section>
  );
}
