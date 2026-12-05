import { useEffect } from "react";
import useSettingsForm from "../hooks/useSettingsForm";
import SaveBar from "./SaveBar";
import SettingsBento from "./SettingsBento";

export default function SettingsEditor({
  settings,
  platformChannels,
  whatsappTemplate,
  save,
  onSave,
}) {
  const form = useSettingsForm(settings);
  const dirty = form.dirtyCount > 0;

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
      <SettingsBento
        form={form}
        platformChannels={platformChannels}
        whatsappTemplate={whatsappTemplate}
      />
      <SaveBar form={form} save={save} onSave={handleSave} />
    </>
  );
}
