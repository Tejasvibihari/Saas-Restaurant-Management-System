const SIZES = {
  sm: "size-3.5",
  md: "size-4",
  lg: "size-5",
};

/** Small circular loading indicator. Inherits the current text color. */
export default function Spinner({ size = "md", className = "" }) {
  return (
    <svg
      className={`${SIZES[size] ?? SIZES.md} shrink-0 animate-spin-fast ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
