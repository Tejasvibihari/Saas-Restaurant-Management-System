import Button from "../../../components/ui/Button";
import cx from "../../../lib/cx";
import { SECTION_TITLES } from "../hooks/settingsModel";
import SettingsIcon from "./SettingsIcon";

const SAVING_TEXT = ["Saving…", "Applying to every restaurant…", "Almost there…"];

/**
 * Floating action bar pinned to the bottom of the page. Appears while there
 * are unsaved changes (or a save just finished / failed) and stacks on phones.
 */
export default function SaveBar({ form, save, onSave }) {
  const saving = save.status === "saving";
  const saved = save.status === "saved" && form.dirtyCount === 0;
  const failed = save.status === "error";

  if (form.dirtyCount === 0 && !saved) return null;

  const sections = Object.keys(form.dirtyBySection).map((k) => SECTION_TITLES[k] ?? k);
  const errorCount = Object.keys(form.errors).length;

  let message;
  let tone = "text-primary";
  if (saved) {
    message = "Settings saved. Changes are live for every restaurant.";
    tone = "text-success";
  } else if (failed) {
    message = save.error;
    tone = "text-error";
  } else if (form.hasErrors) {
    message = `Fix ${errorCount} ${errorCount === 1 ? "field" : "fields"} to save.`;
    tone = "text-error";
  } else {
    message = `${form.dirtyCount} unsaved ${form.dirtyCount === 1 ? "change" : "changes"}`;
  }

  return (
    <div className="sticky bottom-4 z-30 mt-6 animate-rise sm:bottom-6">
      <div
        role={failed || form.hasErrors ? "alert" : "status"}
        className="flex flex-col gap-3 rounded-2xl border border-subtle bg-elevated p-3 shadow-card-hover sm:flex-row sm:items-center sm:justify-between sm:p-3.5 sm:pl-5"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <SettingsIcon
            name={saved ? "check" : failed || form.hasErrors ? "alert" : "save"}
            className={cx("mt-0.5 size-4 shrink-0", tone)}
          />
          <div className="min-w-0">
            <p className={cx("text-sm font-medium", tone)}>{message}</p>
            {!saved && sections.length > 0 && (
              <p className="mt-0.5 truncate text-xs text-secondary">In {sections.join(", ")}</p>
            )}
          </div>
        </div>

        {!saved && (
          <div className="flex shrink-0 items-center gap-2 sm:justify-end">
            <Button
              variant="ghost"
              size="sm"
              className="flex-1 sm:flex-none"
              leftIcon={<SettingsIcon name="undo" className="size-4" />}
              disabled={saving}
              onClick={form.discard}
            >
              Discard
            </Button>
            <Button
              size="sm"
              className="flex-1 sm:flex-none"
              loading={saving}
              loadingText={SAVING_TEXT}
              disabled={form.hasErrors}
              leftIcon={<SettingsIcon name="save" className="size-4" />}
              onClick={onSave}
            >
              {failed ? "Try again" : "Save changes"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
