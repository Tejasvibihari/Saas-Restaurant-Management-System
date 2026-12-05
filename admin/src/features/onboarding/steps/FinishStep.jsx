import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import Spinner from "../../../components/ui/Spinner";
import cx from "../../../lib/cx";
import onboardingApi from "../api/onboardingApi";
import { FormError } from "../components/Field";
import { MENU_CHOICES } from "../config/onboardingConfig";

function loadRazorpayScript() {
  if (typeof window !== "undefined" && window.Razorpay) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-razorpay-sdk="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpaySdk = "1";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

/** Final onboarding step: choose a plan & pay via Razorpay, or skip to use Super Admin default plan. */
export default function FinishStep({ flow }) {
  const navigate = useNavigate();
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [plans, setPlans] = useState([]);
  const [razorpayMeta, setRazorpayMeta] = useState({
    enabled: false,
    keyId: "",
    payeeName: "Restaurant SaaS Platform",
  });
  const [defaultSub, setDefaultSub] = useState({
    planName: "Default Trial Plan",
    trialDays: 365,
  });

  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [billingCycle, setBillingCycle] = useState("monthly");
  const [detailPlan, setDetailPlan] = useState(null);
  const [busyMode, setBusyMode] = useState(""); // "" | "pay" | "skip"
  const [error, setError] = useState("");

  const { user, businessType, branch, manager, themeLabel } = flow;
  const menuChoice = MENU_CHOICES.find(
    (m) => m.value === user?.onboarding?.menuSetupChoice,
  );

  useEffect(() => {
    let cancelled = false;
    onboardingApi
      .getPlans()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.plans) ? res.plans : [];
        setPlans(list);
        if (list.length > 0) setSelectedPlanId(list[0].id);
        if (res?.razorpay) setRazorpayMeta(res.razorpay);
        if (res?.defaultSubscription) setDefaultSub(res.defaultSubscription);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPlans(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = [
    {
      icon: businessType.icon,
      label: businessType.label,
      value: [user?.restaurant?.name, user?.restaurant?.cuisine]
        .filter(Boolean)
        .join(" · "),
    },
    { icon: "mapPin", label: "Branch", value: branch?.name },
    {
      icon: "user",
      label: "Manager",
      value: manager ? `${manager.name} (invited)` : "You",
    },
    {
      icon: "menuBook",
      label: "Menu",
      value: menuChoice
        ? menuChoice.value === "skipped"
          ? "Add later"
          : "Started"
        : "",
    },
    { icon: "palette", label: "Theme", value: themeLabel },
  ].filter((row) => row.value);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? null;
  const selectedPrice = Number(selectedPlan?.pricing?.[billingCycle] ?? 0);

  const handlePayAndActivate = async () => {
    if (!selectedPlan) return;
    setError("");
    setBusyMode("pay");
    try {
      const orderRes = await onboardingApi.createRazorpayOrder({
        planId: selectedPlan.id,
        billingCycle,
      });

      if (orderRes?.freePlan) {
        const res = await onboardingApi.verifyRazorpayPayment({
          planId: selectedPlan.id,
          billingCycle,
        });
        flow.applyUser(res.user);
        navigate("/", { replace: true });
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error("Could not load Razorpay Checkout. Please try again.");
      }

      const rzp = new window.Razorpay({
        key: orderRes.keyId,
        amount: orderRes.amount,
        currency: orderRes.currency || "INR",
        name: orderRes.payeeName || razorpayMeta.payeeName,
        description: `${selectedPlan.name} (${billingCycle})`,
        order_id: orderRes.orderId,
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
          contact: user?.phone || "",
        },
        handler: async (response) => {
          try {
            const res = await onboardingApi.verifyRazorpayPayment({
              planId: selectedPlan.id,
              billingCycle,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            flow.applyUser(res.user);
            navigate("/", { replace: true });
          } catch (err) {
            setError(err?.message || "Payment verification failed.");
            setBusyMode("");
          }
        },
        modal: {
          ondismiss: () => setBusyMode(""),
        },
      });

      rzp.on("payment.failed", (resp) => {
        setError(resp?.error?.description || "Razorpay payment failed.");
        setBusyMode("");
      });
      rzp.open();
    } catch (err) {
      setError(err?.message || "Could not start Razorpay payment.");
      setBusyMode("");
    }
  };

  const handleSkip = async () => {
    setError("");
    setBusyMode("skip");
    try {
      const res = await onboardingApi.complete();
      flow.applyUser(res.user);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err?.message || "Could not finish setup. Please try again.");
      setBusyMode("");
    }
  };

  return (
    <section aria-labelledby="onboarding-finish-title">
      <div className="flex flex-col items-center text-center">
        <div className="relative mb-4 flex size-14 items-center justify-center">
          <span className="relative flex size-14 items-center justify-center rounded-full border border-success/40 bg-success/15 text-success">
            <Icon name="check" className="size-7" strokeWidth={2.4} />
          </span>
        </div>
        <h1
          id="onboarding-finish-title"
          className="text-[24px] font-semibold leading-tight text-primary"
        >
          Your {businessType.noun} is ready!
        </h1>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-secondary">
          Select a subscription plan to activate now with Razorpay, or skip to
          start with your default {defaultSub.trialDays}-day free trial.
        </p>
      </div>

      {summary.length > 0 && (
        <ul className="mt-5 grid gap-2 rounded-2xl border border-subtle bg-card-2 p-3 sm:grid-cols-2">
          {summary.map((row) => (
            <li key={row.label} className="flex items-center gap-2.5 text-xs">
              <Icon name={row.icon} className="size-4 shrink-0 text-accent" />
              <span className="font-medium text-secondary">{row.label}:</span>
              <span className="min-w-0 truncate font-medium text-primary">
                {row.value}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Plan Selection + Razorpay Payment */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
            Choose a Plan
          </p>
          <div className="inline-flex rounded-xl border border-subtle bg-card-2 p-0.5 text-xs">
            {["monthly", "yearly"].map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => setBillingCycle(cycle)}
                className={cx(
                  "rounded-lg px-3 py-1 font-medium capitalize transition-colors",
                  billingCycle === cycle
                    ? "bg-accent text-white"
                    : "text-secondary hover:text-primary",
                )}
              >
                {cycle}
              </button>
            ))}
          </div>
        </div>

        {loadingPlans ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-secondary">
            <Spinner size="sm" />
            <span>Loading plans…</span>
          </div>
        ) : plans.length === 0 ? (
          <p className="rounded-xl border border-subtle bg-card-2 px-4 py-3 text-xs text-secondary">
            No paid plans configured yet. Click below to continue with your
            default plan.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {plans.map((plan) => {
              const selected = plan.id === selectedPlanId;
              const price = Number(plan.pricing?.[billingCycle] ?? 0);
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={cx(
                    "flex flex-col rounded-2xl border p-4 text-left transition-colors",
                    selected
                      ? "border-accent bg-accent/10"
                      : "border-subtle bg-card-2 hover:border-accent/40",
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-primary">
                      {plan.name}
                    </span>
                    <span className="text-sm font-bold text-accent">
                      ₹{price}
                      <span className="text-[11px] font-normal text-secondary">
                        /{billingCycle === "yearly" ? "yr" : "mo"}
                      </span>
                    </span>
                  </div>
                  {plan.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-secondary">
                      {plan.description}
                    </p>
                  )}
                  <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-medium text-secondary">
                      {plan.features.length} features included
                    </span>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailPlan(plan);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          setDetailPlan(plan);
                        }
                      }}
                      className="text-[11px] font-semibold text-accent hover:underline"
                    >
                      View features
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-6 space-y-2.5">
        <FormError>{error}</FormError>

        {selectedPlan && (
          <Button
            fullWidth
            size="lg"
            onClick={handlePayAndActivate}
            loading={busyMode === "pay"}
            disabled={busyMode === "skip"}
            loadingText={["Opening Razorpay…"]}
          >
            {selectedPrice > 0
              ? `Pay ₹${selectedPrice} & Activate ${selectedPlan.name}`
              : `Activate ${selectedPlan.name} (Free)`}
          </Button>
        )}

        <Button
          fullWidth
          variant="secondary"
          size="md"
          onClick={handleSkip}
          loading={busyMode === "skip"}
          disabled={busyMode === "pay"}
          loadingText={["Applying default plan…"]}
        >
          Skip for now — Use {defaultSub.planName} ({defaultSub.trialDays} days free)
        </Button>
      </div>

      {/* Plan Features Detail Modal */}
      <Modal
        open={Boolean(detailPlan)}
        onClose={() => setDetailPlan(null)}
        size="md"
      >
        {detailPlan && (
          <>
            <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-primary">
                  {detailPlan.name} — Included Features
                </h2>
                <p className="mt-0.5 text-xs text-secondary">
                  ₹{detailPlan.pricing?.monthly ?? 0}/mo · ₹
                  {detailPlan.pricing?.yearly ?? 0}/yr
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailPlan(null)}
                aria-label="Close"
                className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
              >
                <Icon name="close" className="size-4" />
              </button>
            </div>

            <div className="max-h-[60vh] space-y-2.5 overflow-y-auto p-5">
              {detailPlan.description && (
                <p className="mb-3 text-xs leading-relaxed text-secondary">
                  {detailPlan.description}
                </p>
              )}

              {detailPlan.features.length === 0 ? (
                <p className="py-6 text-center text-xs text-secondary">
                  No features listed for this plan.
                </p>
              ) : (
                detailPlan.features.map((feat) => (
                  <div
                    key={feat.key}
                    className="flex items-start justify-between gap-3 rounded-xl border border-subtle bg-card-2 px-3.5 py-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <Icon
                        name="check"
                        className="mt-0.5 size-4 shrink-0 text-success"
                      />
                      <div>
                        <p className="text-xs font-semibold text-primary">
                          {feat.name}
                        </p>
                        {feat.description && (
                          <p className="mt-0.5 text-[11px] text-secondary">
                            {feat.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                      {feat.valueType === "limit"
                        ? feat.limit === null
                          ? "Unlimited"
                          : `${feat.limit}${feat.unit ? ` ${feat.unit}` : ""}`
                        : "Included"}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-subtle px-5 py-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDetailPlan(null)}
              >
                Close
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setSelectedPlanId(detailPlan.id);
                  setDetailPlan(null);
                }}
              >
                Select {detailPlan.name}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}
