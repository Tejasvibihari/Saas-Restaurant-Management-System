import Link from "next/link";
import { site } from "@/config/site";

/** A bowl seen from the side, sitting on a ticket rail. Flat, one color. */
export function LogoMark({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect width="24" height="24" rx="6" fill="var(--leaf)" />
      <path d="M5.5 11h13a6.5 6.5 0 0 1-13 0Z" fill="#fdfbf7" />
      <path d="M9 8.5c.6-.8.6-1.7 0-2.5M12 8.5c.6-.8.6-1.7 0-2.5M15 8.5c.6-.8.6-1.7 0-2.5" stroke="#fdfbf7" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export default function Logo({ tone = "ink" }) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2 text-[17px] leading-none font-semibold ${tone === "night" ? "text-night-ink" : "text-ink"}`}
    >
      <LogoMark className="size-6" />
      {site.name}
    </Link>
  );
}
