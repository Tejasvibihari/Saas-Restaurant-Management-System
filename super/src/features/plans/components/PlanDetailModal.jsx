import { useEffect, useId, useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import Pressable from "../../../components/ui/Pressable";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import { categoryLabel } from "../../featureCatalog/constants";
import { formatLimit, formatMoney } from "../constants";

function formatDateTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function deriveEntitlements(plan) {
  const map = {};
  for (const item of plan?.features ?? []) {
    const feat = item.feature;
    if (!feat?.key) continue;
    map[feat.key] =
      feat.valueType === "limit" ? (item.enabled ? item.limit : 0) : item.enabled;
  }
  return map;
}

function groupPlanFeatures(entries) {
  const groups = new Map();
  for (const item of entries) {
    const feat = item.feature;
    if (!feat) continue;
    const cat = feat.category || "other";
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat).push(item);
  }
  return [...groups.entries()];
}

/**
 * Full read-only detail view for a Plan: pricing, trial, metadata,
 * included vs excluded features grouped by category, and entitlements JSON.
 */
export default function PlanDetailModal({ plan, getById, onEdit, onDelete, onClose }) {
  const titleId = useId();
  const [detail, setDetail] = useState({ plan, entitlements: null, loading: Boolean(getById) });
  const [showEntitlements, setShowEntitlements] = useState(false);

  useEffect(() => {
    let active = true;
    if (!getById || !plan?._id) return undefined;

    getById(plan._id)
      .then((res) => {
        if (!active) return;
        setDetail({
          plan: res.plan ?? plan,
          entitlements: res.entitlements ?? null,
          loading: false,
        });
      })
      .catch(() => {
        if (!active) return;
        setDetail((current) => ({ ...current, loading: false }));
      });

    return () => {
      active = false;
    };
  }, [plan, getById]);

  const current = detail.plan ?? plan;
  const entitlements = useMemo(
    () => detail.entitlements ?? deriveEntitlements(current),
    [detail.entitlements, current],
  );

  const { included, excluded, includedGroups } = useMemo(() => {
    const entries = (current.features ?? []).filter(
      (item) => item.feature && typeof item.feature === "object",
    );
    const inc = entries.filter((item) => item.enabled);
    const exc = entries.filter((item) => !item.enabled);
    return {
      included: inc,
      excluded: exc,
      includedGroups: groupPlanFeatures(inc),
    };
  }, [current.features]);

  const monthly = Number(current.pricing?.monthly ?? 0);
  const yearly = Number(current.pricing?.yearly ?? 0);
  const yearlySavings =
    monthly > 0 && yearly > 0 && yearly < monthly * 12
      ? Math.round(((monthly * 12 - yearly) / (monthly * 12)) * 100)
      : 0;

  return (
    <Modal open size="lg" onClose={onClose} labelledBy={titleId}>
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-subtle px-6 py-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="truncate text-xl font-semibold text-primary">
                {current.name}
              </h2>
              <StatusBadge variant={current.isActive ? "success" : "neutral"} dot>
                {current.isActive ? "Active" : "Inactive"}
              </StatusBadge>
              <StatusBadge
                variant={current.isPublic ? "neutral" : "warning"}
                icon={current.isPublic ? "globe" : "lock"}
              >
                {current.isPublic ? "Public" : "Private"}
              </StatusBadge>
              {current.isFeatured && (
                <StatusBadge variant="accent" icon="star">
                  Featured
                </StatusBadge>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <code className="font-mono text-xs text-secondary">{current.slug}</code>
              {detail.loading && <Spinner size="sm" className="text-secondary" />}
            </div>
          </div>

          <Pressable
            aria-label="Close"
            onClick={onClose}
            burst={{ opacity: 0.5 }}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-secondary transition-colors hover:bg-card-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Icon name="close" className="size-[18px]" />
          </Pressable>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {current.description && (
            <p className="text-sm leading-relaxed text-secondary">{current.description}</p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-subtle bg-card-2 p-4">
              <span className="text-xs text-secondary">Monthly</span>
              <p className="mt-1 text-xl font-semibold tabular-nums text-primary">
                {formatMoney(monthly, current.currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-subtle bg-card-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-secondary">Yearly</span>
                {yearlySavings > 0 && (
                  <StatusBadge variant="success">Save {yearlySavings}%</StatusBadge>
                )}
              </div>
              <p className="mt-1 text-xl font-semibold tabular-nums text-primary">
                {formatMoney(yearly, current.currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-subtle bg-card-2 p-4">
              <span className="text-xs text-secondary">Trial period</span>
              <p className="mt-1 text-xl font-semibold tabular-nums text-primary">
                {current.trialDays === null || current.trialDays === undefined
                  ? "Default"
                  : current.trialDays === 0
                    ? "None"
                    : `${current.trialDays} days`}
              </p>
            </div>
            <div className="rounded-2xl border border-subtle bg-card-2 p-4">
              <span className="text-xs text-secondary">Sort order</span>
              <p className="mt-1 text-xl font-semibold tabular-nums text-primary">
                {current.sortOrder ?? 0}
              </p>
            </div>
          </div>

          <section aria-label="Included features" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-primary">
                Included features ({included.length})
              </h3>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowEntitlements((v) => !v)}
              >
                {showEntitlements ? "Hide entitlements JSON" : "View entitlements JSON"}
              </Button>
            </div>

            {showEntitlements && (
              <pre className="max-h-48 overflow-auto rounded-2xl border border-subtle bg-app p-4 font-mono text-xs leading-relaxed text-primary">
                {JSON.stringify(entitlements, null, 2)}
              </pre>
            )}

            {included.length === 0 ? (
              <p className="rounded-2xl border border-subtle bg-card-2 px-4 py-5 text-center text-sm text-secondary">
                No features are enabled on this plan.
              </p>
            ) : (
              <div className="space-y-3">
                {includedGroups.map(([category, items]) => (
                  <div
                    key={category}
                    className="rounded-2xl border border-subtle bg-card-2 p-4"
                  >
                    <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      {categoryLabel(category)}
                    </h4>
                    <ul className="divide-y divide-subtle">
                      {items.map(({ feature, limit }) => (
                        <li
                          key={feature._id}
                          className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-primary">
                              {feature.name}
                            </p>
                            <code className="block truncate font-mono text-[11px] text-secondary">
                              {feature.key}
                            </code>
                          </div>
                          {feature.valueType === "limit" ? (
                            <StatusBadge variant="accent" icon="gauge">
                              {formatLimit(limit, feature.unit)}
                            </StatusBadge>
                          ) : (
                            <StatusBadge variant="success" icon="check">
                              Enabled
                            </StatusBadge>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {excluded.length > 0 && (
            <section aria-label="Not included features" className="space-y-2">
              <h3 className="text-sm font-semibold text-primary">
                Shown as not included ({excluded.length})
              </h3>
              <div className="flex flex-wrap gap-1.5 rounded-2xl border border-subtle bg-card-2 p-4">
                {excluded.map(({ feature }) => (
                  <StatusBadge key={feature._id} variant="neutral" icon="close" title={feature.key}>
                    {feature.name}
                  </StatusBadge>
                ))}
              </div>
            </section>
          )}

          <div className="flex flex-wrap justify-between gap-2 border-t border-subtle pt-4 text-xs text-secondary">
            <span>Created {formatDateTime(current.createdAt)}</span>
            <span>Updated {formatDateTime(current.updatedAt)}</span>
          </div>
        </div>

        <footer className="flex flex-col-reverse gap-2.5 border-t border-subtle px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <Button
            variant="danger"
            leftIcon={<Icon name="trash" className="size-4" />}
            onClick={() => onDelete(current)}
          >
            Delete plan
          </Button>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button
              leftIcon={<Icon name="edit" className="size-4" />}
              onClick={() => onEdit(current)}
            >
              Edit plan
            </Button>
          </div>
        </footer>
      </div>
    </Modal>
  );
}
