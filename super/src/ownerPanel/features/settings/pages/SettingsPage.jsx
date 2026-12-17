import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import useConfirm from "../../../hooks/useConfirm";
import SettingsEditor from "../components/SettingsEditor";
import SettingsIcon from "../components/SettingsIcon";
import useAdminSettings from "../hooks/useAdminSettings";

function formatUpdated(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function SettingsPage({ onRestaurantChange }) {
  const confirm = useConfirm();
  const {
    settings,
    platformChannels,
    whatsappTemplate,
    status,
    error,
    save,
    reload,
    saveSettings,
    resetDefaults,
  } = useAdminSettings(onRestaurantChange);

  const handleReset = () => {
    confirm({
      tone: "danger",
      title: "Reset this restaurant's settings?",
      message:
        "Tax, charges, receipt, appearance and notification settings (including WhatsApp credentials) go back to defaults. The restaurant name and details are kept.",
      confirmLabel: "Reset settings",
      onConfirm: resetDefaults,
    });
  };

  const updated = status === "ready" ? formatUpdated(settings?.updatedAt) : "";
  const description = updated
    ? `The owner's settings, applied across all their branches · Last updated ${updated}`
    : "The owner's settings, applied across all their branches.";

  return (
    <>
      <PageHeader
        title="Restaurant settings"
        description={description}
        actions={
          status === "ready" && (
            <Button
              variant="secondary"
              size="sm"
              loading={save.status === "saving"}
              leftIcon={<SettingsIcon name="undo" className="size-4" />}
              onClick={handleReset}
            >
              Reset defaults
            </Button>
          )
        }
      />

      {status === "loading" && (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading settings…</span>
          </div>
        </DashboardCard>
      )}

      {status === "error" && (
        <DashboardCard className="flex flex-col items-start gap-4">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-error/30 bg-error/10 text-error">
              <SettingsIcon name="alert" className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-primary">
                Couldn&apos;t load settings
              </h2>
              <p className="mt-1 text-sm text-secondary">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={reload}>
            Try again
          </Button>
        </DashboardCard>
      )}

      {status === "ready" && (
        <SettingsEditor
          settings={settings}
          platformChannels={platformChannels}
          whatsappTemplate={whatsappTemplate}
          save={save}
          onSave={saveSettings}
        />
      )}
    </>
  );
}
