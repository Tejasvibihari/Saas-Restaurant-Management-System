import PageHeader from "../../../components/ui/PageHeader";
import SettingsEditor from "../components/SettingsEditor";
import SettingsNotice from "../components/SettingsNotice";
import SettingsSkeleton from "../components/SettingsSkeleton";
import useSettings from "../hooks/useSettings";

function formatUpdated(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Platform settings: one bento tile per section of the SuperSetting model
 * (GET / POST / PATCH /api/v1/super-admin/settings).
 */
export default function SettingPage() {
  const { settings, status, error, save, saveSettings, reload, createDefaults } = useSettings();

  const updated = status === "ready" ? formatUpdated(settings?.updatedAt) : "";
  const description = updated
    ? `Platform-wide configuration for every restaurant · Last updated ${updated}`
    : "Platform-wide configuration for every restaurant.";

  return (
    <>
      <PageHeader title="Settings" description={description} />

      {status === "loading" && <SettingsSkeleton />}

      {status === "error" && (
        <SettingsNotice
          tone="error"
          title="Couldn't load settings"
          message={error}
          actionLabel="Try again"
          onAction={reload}
        />
      )}

      {status === "missing" && (
        <SettingsNotice
          title="Set up your platform settings"
          message="No settings exist yet. Create them with sensible defaults, then adjust anything you like."
          actionLabel="Create default settings"
          onAction={createDefaults}
        />
      )}

      {status === "ready" && (
        <SettingsEditor settings={settings} save={save} onSave={saveSettings} />
      )}
    </>
  );
}
