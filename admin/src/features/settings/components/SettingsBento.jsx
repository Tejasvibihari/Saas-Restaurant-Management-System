import { GRID, TILES } from "./bentoLayout";

export default function SettingsBento({
  form,
  platformChannels,
  whatsappTemplate,
}) {
  return (
    <div className={GRID}>
      {TILES.map(({ key, Component, span }) => (
        <Component
          key={key}
          form={form}
          changes={form.dirtyBySection[key] ?? 0}
          className={span}
          platformChannels={platformChannels}
          whatsappTemplate={whatsappTemplate}
        />
      ))}
    </div>
  );
}
