import { useId, useMemo, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import {
  Field,
  NumberInput,
  SelectInput,
  TextArea,
  TextInput,
} from "../../../components/ui/FormControls";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import Pressable from "../../../components/ui/Pressable";
import Spinner from "../../../components/ui/Spinner";
import Switch from "../../../components/ui/Switch";
import useConfirm from "../../../hooks/useConfirm";
import { CURRENCIES, LIMITS } from "../constants";
import {
  emptyForm,
  formFromPlan,
  isDirty,
  slugifyPlanName,
  toPayload,
  validate,
} from "../planForm";
import PlanFeaturePicker from "./PlanFeaturePicker";

/**
 * Create / edit plan modal using reusable UI controls and PlanFeaturePicker.
 */
export default function PlanFormModal({
  plan,
  features,
  byKey,
  featuresStatus = "ready",
  featuresError = "",
  onReloadFeatures,
  onSave,
  onClose,
}) {
  const mode = plan ? "edit" : "create";
  const titleId = useId();
  const confirm = useConfirm();
  const nameRef = useRef(null);

  const initial = useMemo(() => (plan ? formFromPlan(plan) : emptyForm()), [plan]);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);

  // Merge any legacy/inactive feature references that already exist on `plan`
  // so they stay visible and editable even if missing from active catalog.
  const mergedFeatures = useMemo(() => {
    const map = new Map(features.map((f) => [f._id, f]));
    for (const item of plan?.features ?? []) {
      const feat = item.feature;
      if (feat && typeof feat === "object" && feat._id && !map.has(feat._id)) {
        map.set(feat._id, { ...feat, isActive: false });
      }
    }
    return [...map.values()];
  }, [features, plan]);

  const featureById = useMemo(
    () => new Map(mergedFeatures.map((f) => [f._id, f])),
    [mergedFeatures],
  );

  const mergedByKey = useMemo(() => {
    const map = new Map(byKey);
    for (const f of mergedFeatures) {
      if (f.key && !map.has(f.key)) map.set(f.key, f);
    }
    return map;
  }, [byKey, mergedFeatures]);

  const alreadyInPlanIds = useMemo(() => {
    const ids = new Set();
    for (const item of plan?.features ?? []) {
      const feat = item.feature;
      const id = typeof feat === "string" ? feat : feat?._id;
      if (id) ids.add(id);
    }
    return ids;
  }, [plan]);

  const currencyOptions = useMemo(() => {
    if (!form.currency || CURRENCIES.some((c) => c.value === form.currency)) {
      return CURRENCIES;
    }
    return [{ value: form.currency, label: form.currency }, ...CURRENCIES];
  }, [form.currency]);

  const dirty = isDirty(form, initial);

  const patch = (changes) => {
    setForm((current) => ({ ...current, ...changes }));
    const touched = Object.keys(changes).filter((name) => name in errors);
    if (touched.length > 0) {
      setErrors((current) => {
        const next = { ...current };
        touched.forEach((name) => delete next[name]);
        return next;
      });
    }
    setSubmitError("");
  };

  const onName = (name) => {
    patch(mode === "create" && !form.slugTouched ? { name, slug: slugifyPlanName(name) } : { name });
  };

  const requestClose = async () => {
    if (saving) return;
    if (dirty) {
      const discard = await confirm({
        tone: "warning",
        title: "Discard your changes?",
        message: "What you changed in this plan hasn't been saved and will be lost.",
        confirmLabel: "Discard",
        cancelLabel: "Keep editing",
      });
      if (!discard) return;
    }
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const found = validate(form, featureById);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    setSubmitError("");
    try {
      await onSave(toPayload(form, featureById));
    } catch (err) {
      setSubmitError(err?.message || "Could not save the plan.");
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      size="xl"
      dismissible={!saving}
      onClose={requestClose}
      labelledBy={titleId}
      initialFocus={nameRef}
    >
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-subtle px-6 py-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-primary">
              {mode === "create" ? "New plan" : `Edit “${plan.name}”`}
            </h2>
            <p className="mt-0.5 text-[13px] text-secondary">
              {mode === "create"
                ? "Set pricing, trial rules, and choose which features this plan unlocks."
                : "Update plan details, pricing, or included features and limits."}
            </p>
          </div>
          <Pressable
            aria-label="Close"
            disabled={saving}
            onClick={requestClose}
            burst={{ opacity: 0.5 }}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-secondary transition-colors hover:bg-card-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
          >
            <Icon name="close" className="size-[18px]" />
          </Pressable>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Plan name" error={errors.name} hint="Shown to restaurant owners on pricing pages.">
              {(props) => (
                <TextInput
                  {...props}
                  ref={nameRef}
                  value={form.name}
                  maxLength={LIMITS.name}
                  placeholder="e.g. Growth"
                  onChange={onName}
                />
              )}
            </Field>

            <Field
              label="Slug"
              error={errors.slug}
              hint="Unique URL-safe identifier (lowercase letters, numbers, hyphens)."
            >
              {(props) => (
                <TextInput
                  {...props}
                  mono
                  value={form.slug}
                  maxLength={LIMITS.slug}
                  placeholder="growth"
                  onChange={(slug) => patch({ slug, slugTouched: true })}
                />
              )}
            </Field>
          </div>

          <Field
            label="Description"
            error={errors.description}
            counter={`${form.description.length}/${LIMITS.description}`}
          >
            {(props) => (
              <TextArea
                {...props}
                rows={2}
                value={form.description}
                maxLength={LIMITS.description}
                placeholder="Who is this plan best suited for?"
                onChange={(description) => patch({ description })}
              />
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Currency" error={errors.currency}>
              {(props) => (
                <SelectInput
                  {...props}
                  value={form.currency}
                  options={currencyOptions}
                  onChange={(currency) => patch({ currency })}
                />
              )}
            </Field>

            <Field label="Monthly price" error={errors.monthlyPrice} hint="0 = free">
              {(props) => (
                <NumberInput
                  {...props}
                  min={0}
                  step="any"
                  value={form.monthlyPrice}
                  placeholder="999"
                  onChange={(monthlyPrice) => patch({ monthlyPrice })}
                />
              )}
            </Field>

            <Field label="Yearly price" error={errors.yearlyPrice} hint="0 = free">
              {(props) => (
                <NumberInput
                  {...props}
                  min={0}
                  step="any"
                  value={form.yearlyPrice}
                  placeholder="9990"
                  onChange={(yearlyPrice) => patch({ yearlyPrice })}
                />
              )}
            </Field>

            <Field
              label="Trial days"
              error={errors.trialDays}
              hint="Blank = platform default"
            >
              {(props) => (
                <NumberInput
                  {...props}
                  min={0}
                  max={LIMITS.trialDays}
                  step={1}
                  value={form.trialDays}
                  placeholder="Default"
                  onChange={(trialDays) => patch({ trialDays })}
                />
              )}
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Sort order" error={errors.sortOrder} hint="Lower shows first.">
              {(props) => (
                <NumberInput
                  {...props}
                  value={form.sortOrder}
                  step={10}
                  onChange={(sortOrder) => patch({ sortOrder })}
                />
              )}
            </Field>

            <div className="min-w-0">
              <span className="mb-1.5 block text-[13px] font-medium text-primary">Status</span>
              <Switch
                label={form.isActive ? "Active" : "Inactive"}
                hint={form.isActive ? "Available for subscriptions." : "Hidden from new signups."}
                checked={form.isActive}
                onChange={(isActive) => patch({ isActive })}
              />
            </div>

            <div className="min-w-0">
              <span className="mb-1.5 block text-[13px] font-medium text-primary">Visibility</span>
              <Switch
                label={form.isPublic ? "Public" : "Private"}
                hint={form.isPublic ? "Listed on pricing pages." : "Invite / custom plans only."}
                checked={form.isPublic}
                onChange={(isPublic) => patch({ isPublic })}
              />
            </div>

            <div className="min-w-0">
              <span className="mb-1.5 block text-[13px] font-medium text-primary">Highlight</span>
              <Switch
                label={form.isFeatured ? "Featured" : "Standard"}
                hint={form.isFeatured ? "Marked as most popular." : "Regular plan card."}
                checked={form.isFeatured}
                onChange={(isFeatured) => patch({ isFeatured })}
              />
            </div>
          </div>

          <div className="border-t border-subtle pt-5">
            {featuresStatus === "loading" ? (
              <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-subtle bg-card-2 py-10 text-sm text-secondary">
                <Spinner />
                Loading features catalog…
              </div>
            ) : featuresStatus === "error" ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-error/30 bg-error/10 p-5 text-center">
                <p className="text-sm text-error">{featuresError || "Couldn't load features."}</p>
                {onReloadFeatures && (
                  <Button size="sm" variant="secondary" onClick={onReloadFeatures}>
                    Retry loading features
                  </Button>
                )}
              </div>
            ) : (
              <PlanFeaturePicker
                features={mergedFeatures}
                byKey={mergedByKey}
                alreadyInPlanIds={alreadyInPlanIds}
                selectedFeatures={form.selectedFeatures}
                onChange={(selectedFeatures) => {
                  setForm((current) => ({ ...current, selectedFeatures }));
                  if (errors.features) {
                    setErrors((current) => {
                      const next = { ...current };
                      delete next.features;
                      return next;
                    });
                  }
                  setSubmitError("");
                }}
                error={errors.features}
              />
            )}
          </div>
        </div>

        <footer className="border-t border-subtle px-6 py-4">
          {submitError && (
            <p
              role="alert"
              className="mb-3 animate-slide-in rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-error"
            >
              {submitError}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" disabled={saving} onClick={requestClose} className="sm:min-w-28">
              Cancel
            </Button>
            <Button
              type="submit"
              loading={saving}
              loadingText={mode === "create" ? "Creating…" : "Saving…"}
              disabled={mode === "edit" && !dirty}
              className="sm:min-w-36"
            >
              {mode === "create" ? "Create plan" : "Save changes"}
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
