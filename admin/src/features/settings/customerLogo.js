/**
 * The logo customers see after scanning a QR code. There is one for the whole
 * restaurant (AdminSetting.appearance): the settings page and the splash
 * screen page both edit it.
 */
export const CUSTOMER_LOGOS = [
  { value: "square", label: "Square logo", key: "squareLogoUrl", ratio: "1:1", outputSize: 800 },
  { value: "horizontal", label: "Horizontal logo", key: "horizontalLogoUrl", ratio: "16:9", outputSize: 800 },
  { value: "icon", label: "Icon only", key: "iconLogoUrl", ratio: "1:1", outputSize: 512 },
];

export const CUSTOMER_LOGO_KEYS = ["customerLogo", ...CUSTOMER_LOGOS.map((logo) => logo.key)];

export function customerLogoChoice(appearance) {
  const choice = appearance?.customerLogo;
  return choice === "none" || CUSTOMER_LOGOS.some((logo) => logo.value === choice)
    ? choice
    : "square";
}

/**
 * What customers really see; same rule as the server's public menu route.
 * `splashLogoUrl`: logo uploaded before the splash screen shared this setting.
 */
export function resolveCustomerLogo(appearance, splashLogoUrl = "") {
  const choice = customerLogoChoice(appearance);
  if (choice === "none") return { url: "", wide: false };
  const picked = CUSTOMER_LOGOS.find((logo) => logo.value === choice);
  const url =
    appearance?.[picked.key] ||
    appearance?.squareLogoUrl ||
    appearance?.iconLogoUrl ||
    appearance?.logoUrl ||
    appearance?.horizontalLogoUrl ||
    splashLogoUrl ||
    "";
  return { url, wide: Boolean(url) && url === appearance?.horizontalLogoUrl };
}
