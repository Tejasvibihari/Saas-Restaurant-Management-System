import Link from "next/link";
import Image from "next/image";
import { site } from "@/config/site";

/** The Bill Settle mark (same artwork as the favicon and app icon). */
export function LogoMark({ className = "" }) {
  return (
    <Image
      src="/icon-192.png"
      alt=""
      aria-hidden="true"
      width={24}
      height={24}
      className={`rounded-[6px] ${className}`}
    />
  );
}

export default function Logo({ tone = "ink" }) {
  return (
    <Link
      href="/"
      aria-label={`${site.name} home`}
      className={`inline-flex items-center gap-2 text-[17px] leading-none font-semibold ${tone === "night" ? "text-night-ink" : "text-ink"}`}
    >
      <LogoMark className="size-6" />
      {site.name}
    </Link>
  );
}
