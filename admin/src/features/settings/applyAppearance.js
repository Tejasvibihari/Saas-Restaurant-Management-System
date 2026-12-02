import { setWaveConfig } from "../../lib/gradientBurst";

/**
 * Applies saved appearance settings (primary accent color, click wave config,
 * and optional theme) to the document.
 */
export function applyAppearance(appearance, setTheme) {
  if (!appearance) return;

  if (appearance.primaryColor) {
    document.documentElement.style.setProperty(
      "--color-accent",
      appearance.primaryColor,
    );
  }

  setWaveConfig({
    waveEnabled: appearance.waveEnabled,
    waveOpacity: appearance.waveOpacity,
    waveMode: appearance.waveMode,
    waveColor: appearance.waveColor,
    waveGradient: appearance.waveGradient,
  });

  if (setTheme && appearance.theme && appearance.theme !== "system") {
    setTheme(appearance.theme);
  }
}
