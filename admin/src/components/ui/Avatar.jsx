import { useState } from "react";
import cx from "../../lib/cx";

const SIZES = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-12 text-base",
};

function initialsOf(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/** Profile image with an initials fallback (no src, or the image fails). */
export default function Avatar({ src, name, size = "md", className = "" }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const showImage = src && failedSrc !== src;

  return (
    <span
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-subtle bg-accent/15 font-semibold text-accent",
        SIZES[size] ?? SIZES.md,
        className,
      )}
    >
      {showImage ? (
        <img
          src={src}
          alt={name ? `${name}'s profile picture` : "Profile picture"}
          className="size-full object-cover"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span aria-hidden="true">{initialsOf(name)}</span>
      )}
    </span>
  );
}
