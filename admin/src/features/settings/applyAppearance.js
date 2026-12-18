import { resolveMediaUrl } from "../../lib/apiClient";
import { setWaveConfig } from "../../lib/gradientBurst";

export const APPEARANCE_EVENT = "admin:appearance-updated";

export function applyDocumentFavicon(url) {
  if (!url) return;
  let link = document.querySelector("link[rel~='icon']");
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.href = resolveMediaUrl(url);
}

/**
 * Applies saved appearance settings (primary accent color, click wave config,
 * optional theme, and favicon) to the document, and notifies layout listeners.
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

  const favicon = appearance.faviconUrl || appearance.iconLogoUrl || "";
  if (favicon) {
    applyDocumentFavicon(favicon);
  }

  window.dispatchEvent(new CustomEvent(APPEARANCE_EVENT, { detail: appearance }));
}
