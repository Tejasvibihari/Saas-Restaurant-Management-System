import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import NoticeCard from "../../../components/ui/NoticeCard";
import PageHeader from "../../../components/ui/PageHeader";
import useConfirm from "../../../hooks/useConfirm";
import useToast from "../../../hooks/useToast";
import useFeatures from "../../featureCatalog/hooks/useFeatures";
import PlanCard from "../components/PlanCard";
import PlanDetailModal from "../components/PlanDetailModal";
import PlanFilters from "../components/PlanFilters";
import PlanFormModal from "../components/PlanFormModal";
import PlansSkeleton from "../components/PlansSkeleton";
import usePlans from "../hooks/usePlans";
import { DEFAULT_FILTERS, filtersAreDefault, matchesFilters } from "../planFilters";

/**
 * Subscription Plans management page: create, view, update, activate/deactivate,
 * and delete plans built from the Features catalog (/api/v1/super-admin/plans).
 */
export default function PlansPage() {
  const { plans, status, error, reload, getById, create, update, remove } = usePlans();
  const {
    features,
    byKey,
    status: featuresStatus,
    error: featuresError,
    reload: reloadFeatures,
  } = useFeatures();

  const confirm = useConfirm();
  const toast = useToast();

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [cycle, setCycle] = useState("monthly");
  const [editor, setEditor] = useState(null); // null | { plan? }
  const [viewing, setViewing] = useState(null); // null | plan
  const [busyIds, setBusyIds] = useState(() => new Set());

  const visible = useMemo(
    () => plans.filter((plan) => matchesFilters(plan, filters)),
    [plans, filters],
  );

  const activeCount = plans.filter((plan) => plan.isActive).length;
  const publicCount = plans.filter((plan) => plan.isPublic).length;
  const description =
    status === "ready" && plans.length > 0
      ? `${plans.length} ${plans.length === 1 ? "plan" : "plans"} · ${activeCount} active · ${publicCount} public`
      : "Pricing plans and the features each one unlocks.";

  const setBusy = (id, on) =>
    setBusyIds((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const handleSave = async (payload) => {
    if (editor?.plan) {
      const updated = await update(editor.plan._id, payload);
      toast.success(`Saved “${updated.name}”`);
      if (viewing?._id === updated._id) setViewing(updated);
    } else {
      const created = await create(payload);
      toast.success(`Created “${created.name}”`);
    }
    setEditor(null);
  };

  const handleDelete = (plan) =>
    confirm({
      tone: "danger",
      title: `Delete “${plan.name}”?`,
      message: (
        <>
          <code className="font-mono text-primary">{plan.slug}</code> will be permanently removed.
          This can't be undone. If restaurants should no longer choose it, switch it off instead.
        </>
      ),
      confirmLabel: "Delete plan",
      cancelLabel: "Keep it",
      loadingLabel: "Deleting…",
      onConfirm: () => remove(plan._id),
    }).then((deleted) => {
      if (deleted) {
        if (viewing?._id === plan._id) setViewing(null);
        toast.success(`Deleted “${plan.name}”`);
      }
    });

  const handleToggleActive = async (plan) => {
    const turningOff = plan.isActive;

    if (turningOff) {
      const ok = await confirm({
        tone: "warning",
        title: `Deactivate “${plan.name}”?`,
        message:
          "New restaurants won't be able to subscribe to this plan while it is inactive.",
        confirmLabel: "Deactivate",
        cancelLabel: "Cancel",
      });
      if (!ok) return;
    }

    setBusy(plan._id, true);
    try {
      const updated = await update(plan._id, { isActive: !turningOff });
      if (viewing?._id === updated._id) setViewing(updated);
      toast.success(`${plan.name} is now ${turningOff ? "inactive" : "active"}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(plan._id, false);
    }
  };

  const newPlanButton = (
    <Button leftIcon={<Icon name="plus" className="size-4" />} onClick={() => setEditor({})}>
      New plan
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Plans"
        description={description}
        actions={status === "ready" && plans.length > 0 ? newPlanButton : null}
      />

      {status === "loading" && <PlansSkeleton />}

      {status === "error" && (
        <NoticeCard
          tone="error"
          title="Couldn't load plans"
          message={error}
          actionLabel="Try again"
          actionIcon="refresh"
          onAction={reload}
        />
      )}

      {status === "ready" && plans.length === 0 && (
        <NoticeCard
          icon="plans"
          title="No plans yet"
          message="Create subscription tiers by combining features, usage limits, and monthly or yearly pricing."
          actionLabel="Create a plan"
          actionIcon="plus"
          onAction={() => setEditor({})}
        />
      )}

      {status === "ready" && plans.length > 0 && (
        <>
          <PlanFilters
            filters={filters}
            onChange={setFilters}
            cycle={cycle}
            onCycleChange={setCycle}
          />

          {visible.length === 0 ? (
            <NoticeCard
              icon="search"
              title="No plans match"
              message="Try a different search or clear the filters to see all plans."
              actionLabel="Clear filters"
              actionVariant="secondary"
              onAction={() => setFilters(DEFAULT_FILTERS)}
            />
          ) : (
            <div className="space-y-4">
              {!filtersAreDefault(filters) && (
                <p className="-mt-2 text-[13px] text-secondary" aria-live="polite">
                  Showing {visible.length} of {plans.length}
                </p>
              )}

              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {visible.map((plan, index) => (
                  <PlanCard
                    key={plan._id}
                    plan={plan}
                    cycle={cycle}
                    index={index}
                    busy={busyIds.has(plan._id)}
                    onView={setViewing}
                    onEdit={(item) => setEditor({ plan: item })}
                    onDelete={handleDelete}
                    onToggleActive={handleToggleActive}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {viewing && (
        <PlanDetailModal
          key={viewing._id}
          plan={viewing}
          getById={getById}
          onEdit={(item) => {
            setViewing(null);
            setEditor({ plan: item });
          }}
          onDelete={handleDelete}
          onClose={() => setViewing(null)}
        />
      )}

      {editor && (
        <PlanFormModal
          key={editor.plan?._id ?? "new"}
          plan={editor.plan}
          features={features}
          byKey={byKey}
          featuresStatus={featuresStatus}
          featuresError={featuresError}
          onReloadFeatures={reloadFeatures}
          onSave={handleSave}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}
