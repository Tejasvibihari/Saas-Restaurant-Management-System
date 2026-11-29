import Icon from "./Icon";

/** Square logo mark. Swap the inner icon for your real logo when ready. */
export default function BrandLogo({ className = "size-11" }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-2xl border border-subtle bg-card-2 text-accent ${className}`}
    >
      <svg
        className="size-1/2"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M7 3v8a2 2 0 0 0 2 2v8" />
        <path d="M5 3v5M9 3v5" />
        <path d="M17 21V3c-2.2 1.2-3.5 3.7-3.5 7 0 2 .9 3 3.5 3" />
      </svg>
    </div>
  );
}
