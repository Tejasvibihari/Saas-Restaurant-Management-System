/**
 * Extra stroke icons used only by the settings page (24x24, current color).
 * The shared <Icon /> set stays untouched.
 */
const ICONS = {
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3c2.6 2.5 3.9 5.5 3.9 9s-1.3 6.5-3.9 9c-2.6-2.5-3.9-5.5-3.9-9S9.400 5.500 12 3Z" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4.500 6v5.500c0 4.400 3 8 7.500 9.500 4.500-1.500 7.500-5.100 7.500-9.500V6L12 3Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  wrench: (
    <path d="M14.700 6.300a4 4 0 0 0 5 5L21 12.600 12.600 21a2.100 2.100 0 0 1-3-3L18 9.600l-1.300-1.300ZM14.700 6.300 17 4l3 3-2.300 2.300" />
  ),
  userPlus: (
    <>
      <circle cx="9.500" cy="8" r="4" />
      <path d="M2.500 21c.7-3.800 3.300-6 7-6s6.300 2.200 7 6" />
      <path d="M19 8v6M16 11h6" />
    </>
  ),
  repeat: (
    <>
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11V9a3 3 0 0 1 3-3h15" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v2a3 3 0 0 1-3 3H3" />
    </>
  ),
  receipt: (
    <>
      <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  card: (
    <>
      <rect x="2.500" y="5" width="19" height="14" rx="2.500" />
      <path d="M2.500 10h19M6.500 15h3" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9a6 6 0 1 1 12 0c0 6 2.500 7.500 2.500 7.500h-17S6 15 6 9Z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  gauge: (
    <>
      <path d="M4.500 17.500a9 9 0 1 1 15 0" />
      <path d="m12 13 4-4" />
      <circle cx="12" cy="13" r="1.200" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5.500" rx="8" ry="3" />
      <path d="M4 5.500v13c0 1.700 3.600 3 8 3s8-1.300 8-3v-13" />
      <path d="M4 12c0 1.700 3.600 3 8 3s8-1.300 8-3" />
    </>
  ),
  scale: (
    <>
      <path d="M12 3v18M7 21h10" />
      <path d="M5 7h14" />
      <path d="m5 7-3 7a3.500 3.500 0 0 0 6 0L5 7ZM19 7l-3 7a3.500 3.500 0 0 0 6 0l-3-7Z" />
    </>
  ),
  check: <path d="m5 12.500 4.500 4.500L19 7.500" />,
  alert: (
    <>
      <path d="M12 3.500 2.500 20h19L12 3.500Z" />
      <path d="M12 10v4.500M12 17.500v.01" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.300-4.500L4 8.500" />
      <path d="M4 4v4.500h4.500" />
      <path d="M4 13a8 8 0 0 0 14.300 4.500l1.700-2" />
      <path d="M20 20v-4.500h-4.500" />
    </>
  ),
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.500a5.500 5.500 0 0 1 0 11H11" />
    </>
  ),
  save: (
    <>
      <path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
      <path d="M8 3v5h7V3M8 21v-7h8v7" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6 6 18" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.200" />
      <path d="M8.500 10.500V7.500a3.500 3.500 0 0 1 7 0v3" />
      <path d="M12 14.500v2.500" />
    </>
  ),
};

export default function SettingsIcon({ name, className = "size-5", ...rest }) {
  const glyph = ICONS[name];
  if (!glyph) return null;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      {glyph}
    </svg>
  );
}
