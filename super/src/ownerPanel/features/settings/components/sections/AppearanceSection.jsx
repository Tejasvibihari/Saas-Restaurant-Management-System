import Button from "../../../../components/ui/Button";
import { setWaveConfig } from "../../../../lib/gradientBurst";
import BentoCard from "../BentoCard";
import CustomerLogoPicker from "../CustomerLogoPicker";
import {
  ColorField,
  FieldGrid,
  LogoField,
  NumberField,
  SegmentedField,
  SelectField,
  SubHeading,
  SwitchField,
  ToggleGrid,
  WaveGradientField,
} from "../FormFields";
import SettingsIcon from "../SettingsIcon";

const THEME_OPTIONS = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "system", label: "System" },
];

const CUISINE_THEMES = [
  { value: "north_indian", label: "North Indian" },
  { value: "south_indian", label: "South Indian" },
  { value: "chinese", label: "Chinese" },
  { value: "italian", label: "Italian" },
  { value: "multi_cuisine", label: "Multi-cuisine" },
  { value: "custom", label: "Custom" },
];

const WAVE_MODES = [
  { value: "random", label: "Random" },
  { value: "solid", label: "Solid" },
  { value: "gradient", label: "Gradient" },
];

const COLOR_PRESETS = [
  "#165823",
  "#8ab4ff",
  "#39d98a",
  "#f5b942",
  "#ff5d65",
  "#a78bfa",
  "#f472b6",
];

export default function AppearanceSection({ form, changes, className }) {
  const waveEnabled = form.get("appearance.waveEnabled", true);
  const waveMode = form.get("appearance.waveMode", "random");

  const previewWave = () => {
    setWaveConfig({
      waveEnabled: form.get("appearance.waveEnabled", true),
      waveOpacity: form.get("appearance.waveOpacity", 0.6),
      waveMode: form.get("appearance.waveMode", "random"),
      waveColor: form.get("appearance.waveColor", "#8ab4ff"),
      waveGradient: form.get("appearance.waveGradient"),
    });
  };

  return (
    <BentoCard
      icon="palette"
      title="Appearance & Wave"
      description="Customize your dashboard colors, theme, and interactive click wave."
      changes={changes}
      className={className}
    >
      <FieldGrid>
        <SegmentedField
          form={form}
          path="appearance.theme"
          label="Color theme"
          options={THEME_OPTIONS}
        />
        <SelectField
          form={form}
          path="appearance.cuisineTheme"
          label="Restaurant theme preset"
          options={CUISINE_THEMES}
        />
      </FieldGrid>

      <ColorField
        form={form}
        path="appearance.primaryColor"
        label="Primary accent color"
        hint="Used for highlights, active states, and focus rings."
        presets={COLOR_PRESETS}
      />

      <div className="border-t border-subtle pt-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <SubHeading>Click Wave Effect</SubHeading>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<SettingsIcon name="sparkles" className="size-3.5" />}
            onPointerDown={previewWave}
          >
            Test click wave
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          <ToggleGrid>
            <SwitchField
              form={form}
              path="appearance.waveEnabled"
              label="Enable click wave"
              hint="Ripple animation on buttons and cards."
            />
            <NumberField
              form={form}
              path="appearance.waveOpacity"
              label="Wave opacity"
              min={0.1}
              max={1}
              step={0.05}
              hint="0.1 (subtle) to 1.0 (vivid)."
            />
          </ToggleGrid>

          {waveEnabled && (
            <>
              <SegmentedField
                form={form}
                path="appearance.waveMode"
                label="Wave color mode"
                options={WAVE_MODES}
                hint="Random cycles harmonious hues; Solid or Gradient uses your custom palette."
              />

              {waveMode === "solid" && (
                <ColorField
                  form={form}
                  path="appearance.waveColor"
                  label="Solid wave color"
                  presets={COLOR_PRESETS}
                />
              )}

              {waveMode === "gradient" && <WaveGradientField form={form} />}
            </>
          )}
        </div>
      </div>

      <div className="border-t border-subtle pt-4">
        <SubHeading className="mb-3">Layout & Branding</SubHeading>
        <ToggleGrid>
          <SwitchField
            form={form}
            path="appearance.sidebarCollapsed"
            label="Collapse sidebar by default"
          />
          <SwitchField
            form={form}
            path="appearance.compactMode"
            label="Compact density"
            hint="Tighter spacing for dense tables and lists."
          />
        </ToggleGrid>
        <FieldGrid className="mt-4">
          <LogoField
            form={form}
            path="appearance.squareLogoUrl"
            label="Square logo (1:1)"
            ratio="1:1"
            hint="Used for app icons, sidebar badge, and receipts."
          />
          <LogoField
            form={form}
            path="appearance.horizontalLogoUrl"
            label="Horizontal logo"
            ratio="16:9"
            hint="Wide landscape format for navbar headers, menus, and banners."
          />
          <LogoField
            form={form}
            path="appearance.iconLogoUrl"
            label="Icon only (1:1)"
            ratio="1:1"
            outputSize={512}
            hint="Compact mark without text for collapsed sidebar and badges."
          />
          <LogoField
            form={form}
            path="appearance.faviconUrl"
            label="Browser favicon (1:1)"
            ratio="1:1"
            outputSize={256}
            hint="Small 1:1 icon shown in browser tabs."
          />
        </FieldGrid>
        <div className="mt-5 border-t border-subtle pt-4">
          <CustomerLogoPicker
            appearance={form.get("appearance")}
            onChange={(patch) => {
              for (const [key, value] of Object.entries(patch)) {
                form.set(`appearance.${key}`, value);
              }
            }}
            hint="Used on the QR menu and the splash screen of every branch. You can also change it in Branch Settings, under Splash Screen."
          />
        </div>
      </div>
    </BentoCard>
  );
}
