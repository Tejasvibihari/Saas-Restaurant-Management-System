export const DEFAULT_THEME = {
  preset: "classic",
  primaryColor: "#165823",
  secondaryColor: "#f59e0b",
  backgroundColor: "#f8fafc",
  surfaceColor: "#ffffff",
  textColor: "#0f172a",
};

export const PALETTE_SWATCHES = [
  { key: "primaryColor", label: "Primary" },
  { key: "secondaryColor", label: "Accent" },
  { key: "backgroundColor", label: "Background" },
  { key: "surfaceColor", label: "Surface / Card" },
  { key: "textColor", label: "Text" },
];

export function resolveBranchTheme(theme) {
  return { ...DEFAULT_THEME, ...(theme ?? {}) };
}

export function applyBranchTheme(theme) {
  const resolved = resolveBranchTheme(theme);
  const root = document.documentElement.style;
  root.setProperty("--cust-primary", resolved.primaryColor);
  root.setProperty("--cust-secondary", resolved.secondaryColor);
  root.setProperty("--cust-background", resolved.backgroundColor);
  root.setProperty("--cust-surface", resolved.surfaceColor);
  root.setProperty("--cust-text", resolved.textColor);
  return resolved;
}
