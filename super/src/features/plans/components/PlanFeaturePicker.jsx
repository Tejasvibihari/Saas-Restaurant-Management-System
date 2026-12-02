import { useId, useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import { NumberInput, SelectInput } from "../../../components/ui/FormControls";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Pressable from "../../../components/ui/Pressable";
import Segmented from "../../../components/ui/Segmented";
import StatusBadge from "../../../components/ui/StatusBadge";
import Switch from "../../../components/ui/Switch";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";
import { CATEGORIES, categoryLabel } from "../../featureCatalog/constants";
import { disableFeatureWithDependents, enableFeatureWithDeps } from "../planForm";

const CATEGORY_OPTIONS = [{ value: "all", label: "All categories" }, ...CATEGORIES];
const SCOPE_OPTIONS = [
  { value: "all", label: "All features" },
  { value: "selected", label: "In plan" },
];

/**
 * Interactive feature builder for a Plan: toggle features in/out of the plan,
 * switch a listed feature between Included / Not included, configure numeric
 * or unlimited limits, and keep feature dependencies consistent.
 */
export default function PlanFeaturePicker({
  features,
  byKey,
  alreadyInPlanIds,
  selectedFeatures,
  onChange,
  error,
}) {
  const searchId = useId();
  const { isDark } = useTheme();

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [scope, setScope] = useState("all");
  const [notice, setNotice] = useState("");

  const totalSelected = Object.keys(selectedFeatures).length;
  const totalEnabled = Object.values(selectedFeatures).filter((cfg) => cfg.enabled).length;

  const visibleGroups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = features.filter((feature) => {
      if (category !== "all" && feature.category !== category) return false;
      if (scope === "selected" && !selectedFeatures[feature._id]) return false;
      if (!needle) return true;
      return (
        feature.name.toLowerCase().includes(needle) ||
        feature.key.toLowerCase().includes(needle) ||
        (feature.description ?? "").toLowerCase().includes(needle)
      );
    });

    const groups = [];
    for (const feature of filtered) {
      const last = groups[groups.length - 1];
      if (last && last.category === feature.category) last.items.push(feature);
      else groups.push({ category: feature.category, items: [feature] });
    }
    return groups;
  }, [features, category, scope, query, selectedFeatures]);

  const toggleFeatureInPlan = (feature) => {
    const currentlyInPlan = Boolean(selectedFeatures[feature._id]);

    if (!currentlyInPlan) {
      const { nextSelected, autoEnabledNames, blockedBy } = enableFeatureWithDeps(
        selectedFeatures,
        feature,
        byKey,
        alreadyInPlanIds,
      );
      if (blockedBy.length > 0) {
        setNotice(
          `Can't enable “${feature.name}” because required feature(s) are inactive: ${blockedBy.join(", ")}.`,
        );
        return;
      }
      setNotice(
        autoEnabledNames.length > 0
          ? `Also enabled required feature${autoEnabledNames.length > 1 ? "s" : ""}: ${autoEnabledNames.join(", ")}.`
          : "",
      );
      onChange(nextSelected);
      return;
    }

    const { nextSelected, affectedNames } = disableFeatureWithDependents(
      selectedFeatures,
      feature,
      features,
      { remove: true },
    );
    setNotice(
      affectedNames.length > 0
        ? `Also removed dependent feature${affectedNames.length > 1 ? "s" : ""}: ${affectedNames.join(", ")}.`
        : "",
    );
    onChange(nextSelected);
  };

  const toggleEnabledState = (feature) => {
    const entry = selectedFeatures[feature._id];
    if (!entry) return;

    if (!entry.enabled) {
      const { nextSelected, autoEnabledNames, blockedBy } = enableFeatureWithDeps(
        selectedFeatures,
        feature,
        byKey,
        alreadyInPlanIds,
      );
      if (blockedBy.length > 0) {
        setNotice(
          `Can't enable “${feature.name}” because required feature(s) are inactive: ${blockedBy.join(", ")}.`,
        );
        return;
      }
      setNotice(
        autoEnabledNames.length > 0
          ? `Also enabled required feature${autoEnabledNames.length > 1 ? "s" : ""}: ${autoEnabledNames.join(", ")}.`
          : "",
      );
      onChange(nextSelected);
      return;
    }

    const { nextSelected, affectedNames } = disableFeatureWithDependents(
      selectedFeatures,
      feature,
      features,
      { remove: false },
    );
    setNotice(
      affectedNames.length > 0
        ? `Also marked dependent feature${affectedNames.length > 1 ? "s" : ""} as not included: ${affectedNames.join(", ")}.`
        : "",
    );
    onChange(nextSelected);
  };

  const patchFeatureConfig = (featureId, patch) => {
    const current = selectedFeatures[featureId];
    if (!current) return;
    setNotice("");
    onChange({
      ...selectedFeatures,
      [featureId]: { ...current, ...patch },
    });
  };

  const selectAllActive = () => {
    let next = { ...selectedFeatures };
    for (const feature of features) {
      if (feature.isActive === false && !alreadyInPlanIds.has(feature._id)) continue;
      if (next[feature._id]?.enabled) continue;
      const result = enableFeatureWithDeps(next, feature, byKey, alreadyInPlanIds);
      if (result.blockedBy.length === 0) next = result.nextSelected;
    }
    setNotice("Selected all active features.");
    onChange(next);
  };

  const clearAll = () => {
    setNotice("");
    onChange({});
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="block text-[13px] font-medium text-primary">
            Plan features
            <span className="ml-2 font-normal text-secondary tabular-nums">
              ({totalEnabled} enabled · {totalSelected} listed)
            </span>
          </span>
          <p className="text-xs text-secondary">
            Choose which features belong to this plan and configure usage limits.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            disabled={features.length === 0}
            onClick={selectAllActive}
          >
            Select all active
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={totalSelected === 0}
            onClick={clearAll}
          >
            Clear
          </Button>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_11rem_auto]">
        <div className="relative">
          <label htmlFor={searchId} className="sr-only">
            Search catalog features
          </label>
          <Icon
            name="search"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder="Search features by name or key"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
            style={{ colorScheme: isDark ? "dark" : "light" }}
            className={cx(
              inputBase,
              inputState(false),
              "h-10 pl-10 pr-8 [&::-webkit-search-cancel-button]:hidden",
            )}
          />
          {query && (
            <Pressable
              aria-label="Clear feature search"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-secondary hover:bg-elevated hover:text-primary"
            >
              <Icon name="close" className="size-3.5" />
            </Pressable>
          )}
        </div>

        <SelectInput
          aria-label="Filter features by category"
          value={category}
          options={CATEGORY_OPTIONS}
          onChange={setCategory}
          className="h-10 text-[13px]"
        />

        <Segmented
          label="Feature selection filter"
          value={scope}
          options={SCOPE_OPTIONS}
          onChange={setScope}
        />
      </div>

      {notice && (
        <p
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-accent/25 bg-accent/10 px-3.5 py-2 text-xs text-accent"
        >
          <Icon name="info" className="size-3.5 shrink-0" />
          <span>{notice}</span>
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2 text-xs text-error"
        >
          {error}
        </p>
      )}

      <div className="max-h-80 space-y-4 overflow-y-auto rounded-2xl border border-subtle bg-card-2 p-3">
        {features.length === 0 ? (
          <p className="py-6 text-center text-xs text-secondary">
            No features found in the catalog yet. You can create features in the Features page and attach them anytime.
          </p>
        ) : visibleGroups.length === 0 ? (
          <p className="py-6 text-center text-xs text-secondary">
            No features match your current filter.
          </p>
        ) : (
          visibleGroups.map((group) => (
            <div key={group.category} className="space-y-2">
              <h4 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                {categoryLabel(group.category)}
              </h4>
              <div className="space-y-2">
                {group.items.map((feature) => {
                  const config = selectedFeatures[feature._id];
                  const isSelected = Boolean(config);
                  const isEnabled = Boolean(config?.enabled);
                  const isLimit = feature.valueType === "limit";
                  const isFeatureActive = feature.isActive !== false;
                  const canAdd = isFeatureActive || alreadyInPlanIds.has(feature._id);
                  const deps = feature.dependsOn ?? [];

                  return (
                    <div
                      key={feature._id}
                      className={cx(
                        "rounded-xl border bg-card p-3 transition-colors",
                        isSelected
                          ? isEnabled
                            ? "border-accent/35"
                            : "border-warning/30"
                          : "border-subtle",
                        !canAdd && "opacity-60",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <Switch
                            checked={isSelected}
                            disabled={!canAdd && !isSelected}
                            onChange={() => toggleFeatureInPlan(feature)}
                            aria-label={
                              isSelected
                                ? `Remove ${feature.name} from plan`
                                : `Add ${feature.name} to plan`
                            }
                            className="mt-0.5"
                          />
                          <button
                            type="button"
                            disabled={!canAdd && !isSelected}
                            onClick={() => toggleFeatureInPlan(feature)}
                            className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg disabled:cursor-not-allowed"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[13px] font-medium text-primary">
                                {feature.name}
                              </span>
                              <code className="font-mono text-[11px] text-secondary">
                                {feature.key}
                              </code>
                              {isLimit && (
                                <StatusBadge variant="accent" icon="gauge">
                                  Limit{feature.unit ? ` · ${feature.unit}` : ""}
                                </StatusBadge>
                              )}
                              {!isFeatureActive && (
                                <StatusBadge variant="warning">
                                  {alreadyInPlanIds.has(feature._id)
                                    ? "Inactive (legacy)"
                                    : "Inactive"}
                                </StatusBadge>
                              )}
                            </div>

                            {deps.length > 0 && (
                              <p className="mt-1 text-[11px] text-secondary">
                                Requires:{" "}
                                {deps.map((k) => byKey.get(k)?.name ?? k).join(", ")}
                              </p>
                            )}
                          </button>
                        </div>

                        {isSelected && (
                          <div className="flex flex-wrap items-center gap-2">
                            <Pressable
                              onClick={() => toggleEnabledState(feature)}
                              title={
                                isEnabled
                                  ? "Included on this plan (click to show as excluded)"
                                  : "Shown as not included on this plan (click to include)"
                              }
                              className={cx(
                                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                                isEnabled
                                  ? "border-success/35 bg-success/10 text-success hover:bg-success/15"
                                  : "border-subtle bg-card-2 text-secondary hover:text-primary",
                              )}
                            >
                              <Icon name={isEnabled ? "check" : "close"} className="size-3.5" />
                              {isEnabled ? "Included" : "Not included"}
                            </Pressable>

                            {isLimit && isEnabled && (
                              <div className="flex items-center gap-1.5">
                                {!config.unlimited && (
                                  <div className="flex items-center gap-1.5">
                                    <NumberInput
                                      aria-label={`Limit for ${feature.name}`}
                                      value={config.limit}
                                      min={0}
                                      step={1}
                                      onChange={(limit) =>
                                        patchFeatureConfig(feature._id, { limit })
                                      }
                                      className="h-8 w-24 px-2.5 text-[13px] tabular-nums"
                                    />
                                    {feature.unit && (
                                      <span className="text-xs text-secondary">{feature.unit}</span>
                                    )}
                                  </div>
                                )}

                                <Pressable
                                  onClick={() =>
                                    patchFeatureConfig(feature._id, {
                                      unlimited: !config.unlimited,
                                      limit: config.limit || "1",
                                    })
                                  }
                                  aria-pressed={config.unlimited}
                                  className={cx(
                                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                                    config.unlimited
                                      ? "border-accent/40 bg-accent/15 text-accent"
                                      : "border-subtle bg-card-2 text-secondary hover:text-primary",
                                  )}
                                >
                                  <Icon name="infinity" className="size-3.5" />
                                  Unlimited
                                </Pressable>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
