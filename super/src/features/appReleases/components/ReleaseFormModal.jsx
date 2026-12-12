import { useId, useMemo, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import { Field, TextArea, TextInput } from "../../../components/ui/FormControls";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import Pressable from "../../../components/ui/Pressable";
import Segmented from "../../../components/ui/Segmented";
import Switch from "../../../components/ui/Switch";
import useConfirm from "../../../hooks/useConfirm";
import { PLATFORM_OPTIONS } from "../constants";


const UPDATE_TYPE_OPTIONS = [
  { value: "optional", label: "Optional" },
  { value: "force", label: "Force" },
];

const VERSION_PATTERN = /^v?\d{1,4}(\.\d{1,4}){0,2}$/;
const STORE_URL_PATTERN = /^(https?:\/\/|market:\/\/|itms-apps:\/\/)\S+$/i;

/** Date -> value for <input type="datetime-local"> in the browser's time zone. */
function toLocalInput(value) {
  const date = value ? new Date(value) : new Date();
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function formFromRelease(release, defaults) {
  if (!release) {
    return {
      app: defaults?.app ?? "admin",
      platform: defaults?.platform ?? "android",
      version: "",
      buildNumber: "",
      updateType: "optional",
      title: "",
      releaseNotes: "",
      storeUrl: defaults?.storeUrl ?? "",
      releasedAt: toLocalInput(),
      isActive: true,
    };
  }
  return {
    app: release.app,
    platform: release.platform,
    version: release.version,
    buildNumber: release.buildNumber ?? "",
    updateType: release.updateType,
    title: release.title ?? "",
    releaseNotes: release.releaseNotes ?? "",
    storeUrl: release.storeUrl ?? "",
    releasedAt: toLocalInput(release.releasedAt),
    isActive: release.isActive,
  };
}

function validate(form) {
  const errors = {};
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.app.trim())) {
    errors.app = "Lowercase letters, numbers and hyphens, e.g. admin.";
  }
  if (!VERSION_PATTERN.test(form.version.trim())) {
    errors.version = "Use numbers like 1.4.2.";
  }
  if (String(form.buildNumber).trim() !== "" && !/^\d+$/.test(String(form.buildNumber).trim())) {
    errors.buildNumber = "A whole number, e.g. 42.";
  }
  if (form.storeUrl.trim() && !STORE_URL_PATTERN.test(form.storeUrl.trim())) {
    errors.storeUrl = "Must start with https://, market:// or itms-apps://";
  }
  if (!form.releasedAt || Number.isNaN(new Date(form.releasedAt).getTime())) {
    errors.releasedAt = "Pick a date and time.";
  }
  return errors;
}

function toPayload(form) {
  const build = String(form.buildNumber).trim();
  return {
    app: form.app.trim(),
    platform: form.platform,
    version: form.version.trim().replace(/^v/, ""),
    buildNumber: build === "" ? null : Number(build),
    updateType: form.updateType,
    title: form.title.trim(),
    releaseNotes: form.releaseNotes.trim(),
    storeUrl: form.storeUrl.trim(),
    releasedAt: new Date(form.releasedAt).toISOString(),
    isActive: form.isActive,
  };
}

/**
 * Create / edit popup for one app release.
 *
 *   release   omit to create
 *   defaults  { app, platform, storeUrl } prefilled when creating
 *   onSave    async (payload) => void. Throw to show the error in the form.
 */
export default function ReleaseFormModal({ release, defaults, onSave, onClose }) {
  const mode = release ? "edit" : "create";
  const titleId = useId();
  const confirm = useConfirm();
  const versionRef = useRef(null);

  const initial = useMemo(() => formFromRelease(release, defaults), [release, defaults]);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const isForce = form.updateType === "force";

  const patch = (changes) => {
    setForm((current) => ({ ...current, ...changes }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(changes).forEach((name) => delete next[name]);
      return next;
    });
    setSubmitError("");
  };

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

    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const turningForceOn = isForce && form.isActive && release?.updateType !== "force";
    if (turningForceOn) {
      const ok = await confirm({
        tone: "warning",
        title: `Force everyone below v${form.version.trim()} to update?`,
        message:
          "Every install older than this version will be blocked until the user updates from the store. Make sure the build is already live on the store.",
        confirmLabel: "Yes, force update",
        cancelLabel: "Go back",
      });
      if (!ok) return;
    }

    setSaving(true);
    setSubmitError("");
    try {
      await onSave(toPayload(form));
    } catch (err) {
      setSubmitError(err?.message || "Could not save the release.");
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
      initialFocus={versionRef}
    >
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-subtle px-6 py-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-primary">
              {mode === "create" ? "New app release" : `Edit v${release.version}`}
            </h2>
            <p className="mt-0.5 text-[13px] text-secondary">
              Installed apps compare their version with this list when they open.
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
            <div className="min-w-0">
              <span className="mb-1.5 block text-[13px] font-medium text-primary">Platform</span>
              <Segmented
                label="Platform"
                fullWidth
                value={form.platform}
                options={PLATFORM_OPTIONS}
                onChange={(platform) => patch({ platform })}
              />
            </div>
            <Field label="App" error={errors.app} hint="Which mobile app this is for.">
              {(props) => (
                <TextInput
                  {...props}
                  mono
                  value={form.app}
                  maxLength={40}
                  placeholder="admin"
                  onChange={(app) => patch({ app })}
                />
              )}
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Version" error={errors.version} hint="Same as the app's version name.">
              {(props) => (
                <TextInput
                  {...props}
                  ref={versionRef}
                  mono
                  value={form.version}
                  maxLength={16}
                  placeholder="1.4.0"
                  onChange={(version) => patch({ version })}
                />
              )}
            </Field>
            <Field
              label="Build number"
              error={errors.buildNumber}
              hint="Optional. versionCode / CFBundleVersion."
            >
              {(props) => (
                <TextInput
                  {...props}
                  mono
                  inputMode="numeric"
                  value={String(form.buildNumber)}
                  maxLength={10}
                  placeholder="42"
                  onChange={(buildNumber) => patch({ buildNumber })}
                />
              )}
            </Field>
          </div>

          <div className="min-w-0">
            <span className="mb-1.5 block text-[13px] font-medium text-primary">Update type</span>
            <Segmented
              label="Update type"
              fullWidth
              value={form.updateType}
              options={UPDATE_TYPE_OPTIONS}
              onChange={(updateType) => patch({ updateType })}
            />
            <p className={isForce ? "mt-1.5 text-xs leading-relaxed text-warning" : "mt-1.5 text-xs leading-relaxed text-secondary"}>
              {isForce
                ? "Installs older than this version can't be used until they update."
                : "Users see an update prompt and can choose “Later”."}
            </p>
          </div>

          <Field label="Title" hint="Heading of the update popup. Optional.">
            {(props) => (
              <TextInput
                {...props}
                value={form.title}
                maxLength={120}
                placeholder="Faster billing and inventory reports"
                onChange={(title) => patch({ title })}
              />
            )}
          </Field>

          <Field
            label="What's new"
            counter={`${form.releaseNotes.length}/4000`}
            hint="One change per line. Shown in the update popup."
          >
            {(props) => (
              <TextArea
                {...props}
                rows={5}
                value={form.releaseNotes}
                maxLength={4000}
                placeholder={"Print KOT from the order screen\nFixed crash when adding a table"}
                onChange={(releaseNotes) => patch({ releaseNotes })}
              />
            )}
          </Field>

          <Field
            label="Store link"
            error={errors.storeUrl}
            hint="Play Store / App Store page. Left empty, the link of an older release is used."
          >
            {(props) => (
              <TextInput
                {...props}
                value={form.storeUrl}
                maxLength={500}
                placeholder={
                  form.platform === "ios"
                    ? "https://apps.apple.com/app/id0000000000"
                    : "https://play.google.com/store/apps/details?id=com.example.app"
                }
                onChange={(storeUrl) => patch({ storeUrl })}
              />
            )}
          </Field>

          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field
              label="Goes live at"
              error={errors.releasedAt}
              hint="Set a later time if the store review isn't done yet."
            >
              {(props) => (
                <TextInput
                  {...props}
                  type="datetime-local"
                  value={form.releasedAt}
                  onChange={(releasedAt) => patch({ releasedAt })}
                />
              )}
            </Field>
            <div className="min-w-0">
              <span className="mb-1.5 block text-[13px] font-medium text-primary">Status</span>
              <Switch
                label={form.isActive ? "Active" : "Inactive"}
                hint={form.isActive ? "Apps are told about this release." : "Ignored by the version check."}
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
              loadingText={mode === "create" ? "Publishing…" : "Saving…"}
              disabled={mode === "edit" && !dirty}
              className="sm:min-w-36"
            >
              {mode === "create" ? "Publish release" : "Save changes"}
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
