import { useRef, useState } from "react";
import { resolveMediaUrl } from "../../lib/apiClient";
import cx from "../../lib/cx";
import ImageCropModal, {
  formatRatioLabel,
  parseAspectRatio,
} from "./ImageCropModal";
import { inputBase, inputState } from "./inputStyles";

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB source file (cropper resizes output)

/**
 * Reusable image upload + cropper component for the entire admin app.
 * Pass any `ratio` ("1:1", "3:4", "16:9", "square", "vertical", or a number)
 * and every uploaded image is cropped to that exact aspect ratio.
 *
 * Example:
 *   <ImageUpload value={url} onChange={setUrl} ratio="1:1" label="Square logo" />
 */
export default function ImageUpload({
  id,
  value = "",
  onChange,
  ratio = "1:1",
  label = "Image",
  outputSize = 800,
  maxBytes = DEFAULT_MAX_BYTES,
  allowUrl = true,
  invalid = false,
  onError,
  className = "",
}) {
  const fileRef = useRef(null);
  const [cropSrc, setCropSrc] = useState(null);
  const [localError, setLocalError] = useState("");

  const aspect = parseAspectRatio(ratio);
  const ratioLabel = formatRatioLabel(ratio);

  const reportError = (msg) => {
    setLocalError(msg);
    onError?.(msg);
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    reportError("");

    if (!file.type.startsWith("image/")) {
      reportError("Please select an image file (PNG, JPG, WEBP, or SVG).");
      return;
    }
    if (file.size > maxBytes) {
      reportError(`Image must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCropSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Size preview box cleanly according to aspect ratio
  const previewStyle =
    aspect < 1
      ? { width: "64px", aspectRatio: String(aspect) }
      : aspect > 1.3
        ? { width: "112px", aspectRatio: String(aspect) }
        : { width: "80px", aspectRatio: String(aspect) };

  const canReCrop =
    typeof value === "string" &&
    (value.startsWith("data:image/") ||
      value.startsWith("/uploads/") ||
      value.startsWith("/food/"));

  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <div className="flex items-start gap-3.5 rounded-xl border border-subtle bg-card-2 p-3">
        <div
          style={previewStyle}
          className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-subtle bg-elevated"
        >
          {value ? (
            <img
              src={resolveMediaUrl(value)}
              alt={label}
              className="size-full object-cover"
            />
          ) : (
            <span className="px-1 text-center text-[10px] font-semibold uppercase tracking-wider text-secondary">
              {ratioLabel}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-8 items-center rounded-lg border border-subtle bg-elevated px-3 text-xs font-semibold text-primary transition-colors hover:border-accent/40 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {value ? "Change & crop" : "Upload & crop"}
            </button>
            {canReCrop && (
              <button
                type="button"
                onClick={() => setCropSrc(resolveMediaUrl(value))}
                className="inline-flex h-8 items-center rounded-lg border border-subtle bg-elevated px-2.5 text-xs font-medium text-secondary transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Re-crop
              </button>
            )}
            {value && (
              <button
                type="button"
                onClick={() => {
                  reportError("");
                  onChange?.("");
                }}
                className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium text-secondary transition-colors hover:bg-elevated hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Remove
              </button>
            )}
          </div>

          {/* type="text", not "url": the value is often a relative path such as
              /food/Paneer%20Tikka.webp or /uploads/..., which the browser's url
              validation rejects and which then silently blocks the parent form. */}
          {allowUrl && (
            <input
              id={id}
              type="text"
              inputMode="url"
              autoComplete="off"
              value={value?.startsWith("data:") ? "" : (value ?? "")}
              placeholder={
                value?.startsWith("data:")
                  ? "Cropped image ready (or paste URL to replace)"
                  : "Or paste image URL (https://…)"
              }
              spellCheck={false}
              onChange={(e) => {
                reportError("");
                onChange?.(e.target.value);
              }}
              className={cx(
                inputBase,
                inputState(invalid || Boolean(localError)),
                "h-9 px-3 text-xs",
              )}
            />
          )}
        </div>
      </div>

      {!onError && localError && (
        <p role="alert" className="text-xs text-error">
          {localError}
        </p>
      )}

      <ImageCropModal
        open={Boolean(cropSrc)}
        src={cropSrc}
        ratio={ratio}
        outputSize={outputSize}
        title={`Crop ${label.toLowerCase()}`}
        onCancel={() => setCropSrc(null)}
        onConfirm={(cropped) => {
          setCropSrc(null);
          onChange?.(cropped);
        }}
      />
    </div>
  );
}
