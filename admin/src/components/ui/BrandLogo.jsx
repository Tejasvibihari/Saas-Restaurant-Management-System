import { useState } from "react";
import { resolveMediaUrl } from "../../lib/apiClient";

/**
 * Square logo mark. Renders the uploaded icon when provided, else the default
 * SVG mark. Uploaded icons are stored as `/uploads/...` paths on the API
 * server, so they are resolved against the API URL; if the image still fails
 * to load (missing file, wrong host), the default mark is shown instead of a
 * broken image.
 */
export default function BrandLogo({ className = "size-11", src = "", alt = "Brand icon" }) {
  const resolved = resolveMediaUrl(src);
  const [failedSrc, setFailedSrc] = useState("");
  const showImage = Boolean(resolved) && failedSrc !== resolved;

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-subtle bg-card-2 text-accent ${className}`}
    >
      {showImage ? (
        <img
          src={resolved}
          alt={alt}
          className="size-full object-cover"
          onError={() => setFailedSrc(resolved)}
        />
      ) : (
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
      )}
    </div>
  );
}
