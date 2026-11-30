import Button from "../../../components/ui/Button";
import PageHeader from "../../../components/ui/PageHeader";
import SettingsEditor from "../components/SettingsEditor";
import SettingsIcon from "../components/SettingsIcon";
import useAdminSettings from "../hooks/useAdminSettings";

function formatUpdated(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function SettingsPage() {
  const { settings, save, saveSettings, resetDefaults } = useAdminSettings();

  const updated = formatUpdated(settings?.updatedAt);
  const description = updated
    ? `Customize your dashboard colors, click wave, and branch defaults · Last updated ${updated}`
    : "Customize your dashboard colors, click wave, and default preferences across all branches.";

  return (
    <>
      <PageHeader
        title="Settings"
        description={description}
        actions={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<SettingsIcon name="undo" className="size-4" />}
            onClick={resetDefaults}
          >
            Reset defaults
          </Button>
        }
      />
      <SettingsEditor settings={settings} save={save} onSave={saveSettings} />
    </>
  );
}
