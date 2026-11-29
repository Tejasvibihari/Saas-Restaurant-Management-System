import { useEffect } from "react";
import useSettingsForm from "../hooks/useSettingsForm";
import SaveBar from "./SaveBar";
import SettingsBento from "./SettingsBento";

/**
 * The editable bento grid plus its save bar.
 * Owns the form state; the page owns the network state.
 */
export default function SettingsEditor({ settings, save, onSave }) {
  const form = useSettingsForm(settings);
  const dirty = form.dirtyCount > 0;

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const handleSave = () => {
    if (form.hasErrors || !dirty) return;
    onSave(form.patch);
  };

  return (
    <>
      <SettingsBento form={form} />
      <SaveBar form={form} save={save} onSave={handleSave} />
    </>
  );
}
