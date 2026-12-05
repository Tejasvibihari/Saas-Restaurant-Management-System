import { useEffect, useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import axiosClient from "../../../lib/axiosClient";
import cx from "../../../lib/cx";

const SUB_STATUSES = ["active", "trial", "none", "past_due", "cancelled"];
const BILLING_CYCLES = ["free", "monthly", "yearly"];

function toDateInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function buildFeatureState(catalog, userFeatures = []) {
  const map = new Map(
    userFeatures.map((f) => [String(f.featureId || f.key), f]),
  );
  return catalog.map((feat) => {
    const existing = map.get(String(feat._id ?? feat.id)) ?? map.get(feat.key);
    return {
      featureId: feat._id ?? feat.id,
      key: feat.key,
      name: feat.name,
      category: feat.category,
      valueType: feat.valueType,
      unit: feat.unit,
      enabled: Boolean(existing?.enabled),
      limit: existing?.limit ?? "",
    };
  });
}

export default function UserSubscriptionModal({
  open,
  user,
  onClose,
  onSave,
}) {
  const titleId = useId();
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [plans, setPlans] = useState([]);
  const [catalog, setCatalog] = useState([]);

  const [planId, setPlanId] = useState(user?.subscription?.planId ?? "");
  const [subStatus, setSubStatus] = useState(
    user?.subscription?.status ?? "active",
  );
  const [billingCycle, setBillingCycle] = useState(
    user?.subscription?.billingCycle ?? "free",
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [durationDays, setDurationDays] = useState("");
  const [features, setFeatures] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !user) return undefined;
    let cancelled = false;
    setLoadingCatalog(true);
    setError("");
    setPlanId(user.subscription?.planId ?? "");
    setSubStatus(user.subscription?.status ?? "active");
    setBillingCycle(user.subscription?.billingCycle ?? "free");
    setStartDate(toDateInput(user.subscription?.currentPeriodStart));
    setEndDate(
      toDateInput(
        user.subscription?.trialEndsAt || user.subscription?.currentPeriodEnd,
      ),
    );
    setDurationDays("");

    Promise.all([
      axiosClient.get("/api/v1/super-admin/plans"),
      axiosClient.get("/api/v1/super-admin/features"),
    ])
      .then(([plansRes, featsRes]) => {
        if (cancelled) return;
        const planList = plansRes.data?.plans ?? [];
        const featList = featsRes.data?.features ?? [];
        setPlans(planList);
        setCatalog(featList);
        setFeatures(buildFeatureState(featList, user.subscription?.features));
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load plans and feature catalog.");
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, user]);

  const applyPlanPreset = (nextPlanId) => {
    setPlanId(nextPlanId);
    const chosen = plans.find((p) => (p._id ?? p.id) === nextPlanId);
    if (!chosen) return;
    const mapped = (chosen.features ?? []).map((item) => {
      const f = item.feature ?? {};
      return {
        featureId: f._id ?? f.id ?? item.feature,
        key: f.key,
        enabled: item.enabled,
        limit: item.limit ?? "",
      };
    });
    setFeatures(buildFeatureState(catalog, mapped));
    if (chosen.pricing?.monthly === 0) {
      setBillingCycle("free");
    } else if (billingCycle === "free") {
      setBillingCycle("monthly");
    }
    if (subStatus === "none") setSubStatus("active");
  };

  const toggleFeature = (featureId) => {
    setFeatures((prev) =>
      prev.map((f) =>
        f.featureId === featureId ? { ...f, enabled: !f.enabled } : f,
      ),
    );
  };

  const setFeatureLimit = (featureId, val) => {
    setFeatures((prev) =>
      prev.map((f) => (f.featureId === featureId ? { ...f, limit: val } : f)),
    );
  };

  const handleDurationChange = (val) => {
    setDurationDays(val);
    if (val === "") return;
    const days = Math.max(0, parseInt(val, 10) || 0);
    const base = startDate ? new Date(`${startDate}T00:00:00`) : new Date();
    if (!startDate) setStartDate(toDateInput(base));
    if (days > 0) {
      const end = new Date(base.getTime() + days * 86400000);
      setEndDate(toDateInput(end));
    } else {
      setEndDate("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await onSave(user.id, {
        planId: planId || null,
        status: subStatus,
        billingCycle,
        currentPeriodStart: startDate || null,
        currentPeriodEnd: endDate || null,
        ...(durationDays !== "" ? { durationDays: Number(durationDays) } : {}),
        features: features.map((f) => ({
          featureId: f.featureId,
          enabled: f.enabled,
          limit:
            f.valueType === "limit"
              ? f.limit === "" || f.limit === null
                ? null
                : Number(f.limit)
              : null,
        })),
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't update subscription.");
    } finally {
      setSaving(false);
    }
  };

  const enabledCount = features.filter((f) => f.enabled).length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saving}
      labelledBy={titleId}
      size="xl"
    >
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold text-primary">
            Manage Plan &amp; Features — {user?.name || user?.email || user?.phone}
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Assign a full plan or toggle individual features and limits for this admin.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col gap-5 overflow-y-auto p-5"
      >
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-error"
          >
            {error}
          </p>
        )}

        {loadingCatalog ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-secondary">
            <Spinner size="md" />
            <span>Loading plans &amp; features…</span>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-primary">
                  Subscription Plan
                </label>
                <select
                  value={planId}
                  onChange={(e) => applyPlanPreset(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                >
                  <option value="" className="bg-card text-primary">
                    Custom / No Plan
                  </option>
                  {plans.map((p) => (
                    <option
                      key={p._id ?? p.id}
                      value={p._id ?? p.id}
                      className="bg-card text-primary"
                    >
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-primary">
                  Status
                </label>
                <select
                  value={subStatus}
                  onChange={(e) => setSubStatus(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                >
                  {SUB_STATUSES.map((s) => (
                    <option key={s} value={s} className="bg-card text-primary">
                      {s.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-primary">
                  Billing Cycle
                </label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                >
                  {BILLING_CYCLES.map((c) => (
                    <option key={c} value={c} className="bg-card text-primary">
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-primary">
                  Set / Extend Days
                </label>
                <input
                  type="number"
                  min="0"
                  max="3650"
                  value={durationDays}
                  onChange={(e) => handleDurationChange(e.target.value)}
                  placeholder="e.g. 365 or 15"
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-primary">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setDurationDays("");
                  }}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-primary">
                  End / Expiry Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setDurationDays("");
                  }}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-primary">
                    Feature Access ({enabledCount} / {features.length} enabled)
                  </p>
                  <p className="text-[11px] text-secondary">
                    Selecting a plan pre-fills these toggles. You can customize any feature below.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setFeatures((prev) => prev.map((f) => ({ ...f, enabled: true })))
                    }
                  >
                    Enable all
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setFeatures((prev) => prev.map((f) => ({ ...f, enabled: false })))
                    }
                  >
                    Disable all
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {features.map((feat) => (
                  <div
                    key={feat.featureId}
                    className={cx(
                      "flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                      feat.enabled
                        ? "border-accent/40 bg-accent/10"
                        : "border-subtle bg-card",
                    )}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={feat.enabled}
                        onChange={() => toggleFeature(feat.featureId)}
                        className="size-4 shrink-0 accent-accent"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-primary">
                          {feat.name}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-secondary">
                            {feat.key}
                          </span>
                          <StatusBadge variant="neutral">{feat.category}</StatusBadge>
                        </div>
                      </div>
                    </label>

                    {feat.valueType === "limit" && feat.enabled && (
                      <input
                        type="number"
                        min={0}
                        value={feat.limit}
                        placeholder="∞"
                        aria-label={`${feat.name} limit`}
                        onChange={(e) =>
                          setFeatureLimit(feat.featureId, e.target.value)
                        }
                        className={cx(
                          inputBase,
                          inputState(false),
                          "h-8 w-20 px-2 text-center text-xs",
                        )}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="flex justify-end gap-2 border-t border-subtle pt-4">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving} disabled={loadingCatalog}>
            Save plan &amp; features
          </Button>
        </div>
      </form>
    </Modal>
  );
}
