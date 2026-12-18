import { useState } from "react";
import { resolveMediaUrl } from "../../lib/apiClient";

/**
 * Restaurant logo. Uploaded logos are stored as `/uploads/...` paths on the API
 * server, so they are resolved against the API URL. `fallback` is shown when
 * there is no logo or the image fails to load, never a broken image.
 * A `wide` logo is shown whole instead of being cropped to a square.
 */
export default function RestaurantLogo({
  src,
  wide = false,
  alt,
  className = "",
  wideClassName = "",
  fallback = null,
}) {
  const resolved = resolveMediaUrl(src);
  const [failedSrc, setFailedSrc] = useState("");

  if (!resolved || failedSrc === resolved) return fallback;

  return (
    <img
      src={resolved}
      alt={alt}
      className={wide ? `object-contain ${wideClassName}` : `object-cover ${className}`}
      onError={() => setFailedSrc(resolved)}
    />
  );
}
