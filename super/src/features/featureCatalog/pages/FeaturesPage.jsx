import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import PageHeader from "../../../components/ui/PageHeader";
import useConfirm from "../../../hooks/useConfirm";
import useToast from "../../../hooks/useToast";
import FeatureCard from "../components/FeatureCard";
import FeatureFilters from "../components/FeatureFilters";
import FeatureFormModal from "../components/FeatureFormModal";
import FeaturesNotice from "../components/FeaturesNotice";
import FeaturesSkeleton from "../components/FeaturesSkeleton";
import { categoryLabel } from "../constants";
import { DEFAULT_FILTERS, filtersAreDefault, matchesFilters } from "../featureFilters";
import useFeatures from "../hooks/useFeatures";

/** Cards are already sorted by category, so grouping keeps that order. */
function groupByCategory(list) {
  const groups = [];
  for (const feature of list) {
    const last = groups[groups.length - 1];
    if (last && last.category === feature.category) last.items.push(feature);
    else groups.push({ category: feature.category, items: [feature] });
  }
  return groups;
}

/**
 * Features catalog: create, view, edit, activate and delete the features
 * that plans are built from (/api/v1/super-admin/features).
 */
export default function FeaturesPage() {
  const { features, byKey, status, error, reload, create, update, remove } = useFeatures();
  const confirm = useConfirm();
  const toast = useToast();

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [editor, setEditor] = useState(null); // null | { feature? }
  const [busyIds, setBusyIds] = useState(() => new Set());

  const visible = useMemo(
    () => features.filter((feature) => matchesFilters(feature, filters)),
    [features, filters],
  );
  const groups = useMemo(() => groupByCategory(visible), [visible]);

  const activeCount = features.filter((feature) => feature.isActive).length;
  const description =
    status === "ready" && features.length > 0
      ? `${features.length} ${features.length === 1 ? "feature" : "features"} · ${activeCount} active`
      : "Create and control the features that plans can include.";

  const setBusy = (id, on) =>
    setBusyIds((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const handleSave = async (payload) => {
    if (editor?.feature) {
      await update(editor.feature._id, payload);
      toast.success(`Saved “${payload.name}”`);
    } else {
      await create(payload);
      toast.success(`Created “${payload.name}”`);
    }
    setEditor(null);
  };

  const handleDelete = (feature) =>
    confirm({
      tone: "danger",
      title: `Delete “${feature.name}”?`,
      message: (
        <>
          <code className="font-mono text-primary">{feature.key}</code> will be removed for good.
          This can't be undone. If you only want to stop new plans from using it, switch it off
          instead.
        </>
      ),
      confirmLabel: "Delete feature",
      cancelLabel: "Keep it",
      loadingLabel: "Deleting…",
      // Runs inside the popup: a refusal from the API (e.g. a plan still uses
      // the feature) is shown there and the popup stays open.
      onConfirm: () => remove(feature._id),
    }).then((deleted) => {
      if (deleted) toast.success(`Deleted “${feature.name}”`);
    });

  const handleToggleActive = async (feature) => {
    const turningOff = feature.isActive;

    if (turningOff) {
      const ok = await confirm({
        tone: "warning",
        title: `Deactivate “${feature.name}”?`,
        message:
          "It will no longer be offered when building new plans. Plans that already include it keep it.",
        confirmLabel: "Deactivate",
        cancelLabel: "Cancel",
      });
      if (!ok) return;
    }

    setBusy(feature._id, true);
    try {
      await update(feature._id, { isActive: !turningOff });
      toast.success(`${feature.name} is now ${turningOff ? "inactive" : "active"}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(feature._id, false);
    }
  };

  const newFeature = (
    <Button leftIcon={<Icon name="plus" className="size-4" />} onClick={() => setEditor({})}>
      New feature
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Features"
        description={description}
        actions={status === "ready" && features.length > 0 ? newFeature : null}
      />

      {status === "loading" && <FeaturesSkeleton />}

      {status === "error" && (
        <FeaturesNotice
          tone="error"
          title="Couldn't load features"
          message={error}
          actionLabel="Try again"
          actionIcon="refresh"
          onAction={reload}
        />
      )}

      {status === "ready" && features.length === 0 && (
        <FeaturesNotice
          title="No features yet"
          message="Features are the building blocks of your plans, like dine-in, delivery or a branch limit. Create the first one to get started."
          actionLabel="Create a feature"
          actionIcon="plus"
          onAction={() => setEditor({})}
        />
      )}

      {status === "ready" && features.length > 0 && (
        <>
          <FeatureFilters filters={filters} onChange={setFilters} />

          {visible.length === 0 ? (
            <FeaturesNotice
              icon="search"
              title="No features match"
              message="Try a different search, or clear the filters to see everything."
              actionLabel="Clear filters"
              actionVariant="secondary"
              onAction={() => setFilters(DEFAULT_FILTERS)}
            />
          ) : (
            <div className="space-y-9">
              {!filtersAreDefault(filters) && (
                <p className="-mt-2 text-[13px] text-secondary" aria-live="polite">
                  Showing {visible.length} of {features.length}
                </p>
              )}
              {groups.map((group) => (
                <section key={group.category} aria-label={categoryLabel(group.category)}>
                  <h2 className="mb-3.5 flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                    {categoryLabel(group.category)}
                    <span className="rounded-full bg-card-2 px-2 py-0.5 text-[11px] tabular-nums normal-case tracking-normal">
                      {group.items.length}
                    </span>
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {group.items.map((feature, index) => (
                      <FeatureCard
                        key={feature._id}
                        feature={feature}
                        byKey={byKey}
                        index={index}
                        busy={busyIds.has(feature._id)}
                        onEdit={(item) => setEditor({ feature: item })}
                        onDelete={handleDelete}
                        onToggleActive={handleToggleActive}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {editor && (
        <FeatureFormModal
          key={editor.feature?._id ?? "new"}
          feature={editor.feature}
          features={features}
          byKey={byKey}
          onSave={handleSave}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}
