import { useId, useMemo, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import { Field, NumberInput, SelectInput, TextArea, TextInput } from "../../../components/ui/FormControls";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import Pressable from "../../../components/ui/Pressable";
import Segmented from "../../../components/ui/Segmented";
import Switch from "../../../components/ui/Switch";
import useConfirm from "../../../hooks/useConfirm";
import { CATEGORIES, LIMITS, VALUE_TYPES } from "../constants";
import {
  blockedDependencies,
  emptyForm,
  formFromFeature,
  isDirty,
  slugifyKey,
  toPayload,
  validate,
} from "../featureForm";
import DependencyPicker from "./DependencyPicker";

/**
 * Create / edit popup.
 *
 *   feature   omit to create, pass a feature to edit it
 *   features  every feature (for the "needs" picker)
 *   byKey     Map key -> feature
 *   onSave    async (payload) => void. Throw an Error to show it in the form.
 *   onClose   close the popup
 *
 * Render it only while it should be open (give it a `key` per feature) so the
 * form always starts from fresh values.
 *
 * key and type are fixed once a feature exists (plans refer to them), so in
 * edit mode they're shown but locked.
 */
export default function FeatureFormModal({ feature, features, byKey, onSave, onClose }) {
  const mode = feature ? "edit" : "create";
  const titleId = useId();
  const confirm = useConfirm();
  const nameRef = useRef(null);

  const initial = useMemo(() => (feature ? formFromFeature(feature) : emptyForm()), [feature]);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);

  const dirty = isDirty(form, initial);
  const isLimit = form.valueType === "limit";

  const dependencyOptions = useMemo(() => {
    const blocked = blockedDependencies(features, feature?.key);
    return features.filter((item) => !blocked.has(item.key));
  }, [features, feature]);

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
    // Until the user types their own key, derive it from the name.
    patch(mode === "create" && !form.keyTouched ? { name, key: slugifyKey(name) } : { name });
  };

  // Asking before throwing away typed work.
  const requestClose = async () => {
    if (saving) return;
    if (dirty) {
      const discard = await confirm({
        tone: "warning",
        title: "Discard your changes?",
        message: "What you typed in this form hasn't been saved and will be lost.",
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

    const found = validate(form, mode);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    setSubmitError("");
    try {
      await onSave(toPayload(form, mode));
      // The page closes the popup after a successful save.
    } catch (err) {
      setSubmitError(err?.message || "Could not save the feature.");
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      size="lg"
      dismissible={!saving}
      onClose={requestClose}
      labelledBy={titleId}
      initialFocus={nameRef}
    >
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-subtle px-6 py-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-primary">
              {mode === "create" ? "New feature" : "Edit feature"}
            </h2>
            <p className="mt-0.5 text-[13px] text-secondary">
              {mode === "create"
                ? "A capability that plans can switch on or put a limit on."
                : `Changes apply to every plan that uses ${feature.name}.`}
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

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" error={errors.name} hint="Shown to you and in plan editors.">
              {(props) => (
                <TextInput
                  {...props}
                  ref={nameRef}
                  value={form.name}
                  maxLength={LIMITS.name}
                  placeholder="e.g. Number of branches"
                  onChange={onName}
                />
              )}
            </Field>

            <Field
              label="Key"
              error={errors.key}
              hint={
                mode === "create"
                  ? "Used in code and plans. Can't be changed later."
                  : "Fixed after creation, because plans refer to it."
              }
            >
              {(props) => (
                <TextInput
                  {...props}
                  mono
                  value={form.key}
                  disabled={mode === "edit"}
                  maxLength={64}
                  placeholder="max_branches"
                  onChange={(key) => patch({ key, keyTouched: true })}
                />
              )}
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <span className="mb-1.5 block text-[13px] font-medium text-primary">Type</span>
              <Segmented
                label="Feature type"
                fullWidth
                disabled={mode === "edit"}
                value={form.valueType}
                options={VALUE_TYPES}
                onChange={(valueType) =>
                  patch({ valueType, unit: valueType === "limit" ? form.unit : "" })
                }
              />
              <p className="mt-1.5 text-xs leading-relaxed text-secondary">
                {mode === "edit"
                  ? "Fixed after creation."
                  : isLimit
                    ? "A plan sets a number, or unlimited."
                    : "A plan simply includes it or not."}
              </p>
            </div>

            <Field label="Category" hint="Groups the feature on this page.">
              {(props) => (
                <SelectInput
                  {...props}
                  value={form.category}
                  options={CATEGORIES}
                  onChange={(category) => patch({ category })}
                />
              )}
            </Field>
          </div>

          {isLimit && (
            <Field
              label="Unit"
              error={errors.unit}
              hint="What the number counts. Shown next to the limit in a plan."
            >
              {(props) => (
                <TextInput
                  {...props}
                  value={form.unit}
                  maxLength={LIMITS.unit}
                  placeholder="branches"
                  onChange={(unit) => patch({ unit })}
                />
              )}
            </Field>
          )}

          <Field
            label="Description"
            error={errors.description}
            counter={`${form.description.length}/${LIMITS.description}`}
          >
            {(props) => (
              <TextArea
                {...props}
                value={form.description}
                maxLength={LIMITS.description}
                placeholder="What does this let a restaurant do?"
                onChange={(description) => patch({ description })}
              />
            )}
          </Field>

          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-primary">Needs</span>
            <DependencyPicker
              options={dependencyOptions}
              byKey={byKey}
              value={form.dependsOn}
              onChange={(dependsOn) => patch({ dependsOn })}
            />
            <p className="mt-1.5 text-xs leading-relaxed text-secondary">
              Features that must also be on in a plan for this one to work.
            </p>
          </div>

          <div className="grid items-start gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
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
              <span className="mb-1.5 block text-[13px] font-medium text-primary">Availability</span>
              <Switch
                label={form.isActive ? "Active" : "Inactive"}
                hint={
                  form.isActive
                    ? "Can be added to plans."
                    : "Can't be added to new plans. Plans that already have it keep it."
                }
                checked={form.isActive}
                onChange={(isActive) => patch({ isActive })}
              />
            </div>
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
              {mode === "create" ? "Create feature" : "Save changes"}
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
