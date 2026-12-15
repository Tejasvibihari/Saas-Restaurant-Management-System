import { useCallback, useEffect, useId, useRef, useState } from "react";
import Button from "./Button";
import Icon from "./Icon";
import Modal from "./Modal";

/**
 * Parses a numeric or string aspect ratio into a positive number.
 * Supports numbers (1, 16/9, 0.75) and strings ("1:1", "3:4", "16:9", "square", "vertical").
 */
export function parseAspectRatio(ratio) {
  if (typeof ratio === "number" && Number.isFinite(ratio) && ratio > 0) {
    return ratio;
  }
  if (typeof ratio === "string") {
    const clean = ratio.trim().toLowerCase();
    if (clean === "square") return 1;
    if (clean === "vertical") return 3 / 4;
    if (clean === "landscape") return 16 / 9;
    if (clean.includes(":")) {
      const [w, h] = clean.split(":").map(Number);
      if (w > 0 && h > 0) return w / h;
    }
    const num = Number(clean);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 1;
}

export function formatRatioLabel(ratio) {
  if (typeof ratio === "string") {
    const clean = ratio.trim().toLowerCase();
    if (clean === "square") return "1:1";
    if (clean === "vertical") return "3:4";
    if (clean === "landscape") return "16:9";
    if (clean.includes(":")) return clean;
  }
  const n = parseAspectRatio(ratio);
  if (Math.abs(n - 1) < 0.01) return "1:1";
  if (Math.abs(n - 3 / 4) < 0.01) return "3:4";
  if (Math.abs(n - 16 / 9) < 0.01) return "16:9";
  return `${n.toFixed(2)}:1`;
}

/**
 * Reusable aspect-ratio image cropper modal.
 * Supports drag-to-pan, zoom slider/wheel, and crisp canvas export.
 */
export default function ImageCropModal({
  open,
  src,
  ratio = 1,
  title = "Crop image",
  outputSize = 800,
  onCancel,
  onConfirm,
}) {
  const titleId = useId();
  const aspect = parseAspectRatio(ratio);

  const frameRef = useRef(null);
  const imgRef = useRef(null);
  const dragRef = useRef(null);

  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [box, setBox] = useState({ width: 320, height: 320 / aspect });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [cropError, setCropError] = useState("");

  // Reset crop state whenever a new image or ratio opens.
  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNatural({ width: 0, height: 0 });
    setCropError("");
  }, [open, src, aspect]);

  // Measure the rendered crop viewport so pan bounds stay exact on any screen.
  useEffect(() => {
    if (!open || !frameRef.current) return undefined;
    const measure = () => {
      const rect = frameRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        setBox({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frameRef.current);
    return () => observer.disconnect();
  }, [open, aspect]);

  const baseScale =
    natural.width > 0 && natural.height > 0
      ? Math.max(box.width / natural.width, box.height / natural.height)
      : 1;
  const totalScale = baseScale * zoom;
  const dispWidth = natural.width * totalScale;
  const dispHeight = natural.height * totalScale;

  const clampOffset = useCallback(
    (x, y, nextZoom = zoom) => {
      const s = baseScale * nextZoom;
      const w = natural.width * s;
      const h = natural.height * s;
      const maxX = Math.max(0, (w - box.width) / 2);
      const maxY = Math.max(0, (h - box.height) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
      };
    },
    [baseScale, box.height, box.width, natural.height, natural.width, zoom],
  );

  const handleZoomChange = (nextZoom) => {
    const clampedZoom = Math.min(3, Math.max(1, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const onPointerDown = (e) => {
    if (natural.width === 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy));
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const handleConfirm = () => {
    if (!imgRef.current || natural.width === 0) return;
    setBusy(true);
    try {
      const outW = aspect >= 1 ? outputSize : Math.round(outputSize * aspect);
      const outH = aspect >= 1 ? Math.round(outputSize / aspect) : outputSize;

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const sx = natural.width / 2 - (box.width / 2 + offset.x) / totalScale;
      const sy = natural.height / 2 - (box.height / 2 + offset.y) / totalScale;
      const sw = box.width / totalScale;
      const sh = box.height / totalScale;

      ctx.drawImage(imgRef.current, sx, sy, sw, sh, 0, 0, outW, outH);

      // WebP keeps transparency and is far smaller than PNG. Browsers that can't encode WebP return
      // PNG instead, so photos are re-encoded as JPEG there to keep the upload small.
      const keepAlpha =
        typeof src === "string" &&
        (src.startsWith("data:image/png") || src.startsWith("data:image/svg"));
      let dataUrl = canvas.toDataURL("image/webp", 0.92);
      if (!keepAlpha && !dataUrl.startsWith("data:image/webp")) {
        dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      }
      onConfirm?.(dataUrl);
    } catch {
      // A photo from another website can't be re-drawn by the browser
      // (cross-origin canvas). Keep the modal open and explain instead of crashing.
      setCropError(
        "This photo can't be cropped here. Download it and use \"Upload & crop\" instead.",
      );
    } finally {
      setBusy(false);
    }
  };

  // Fit the crop frame cleanly inside the modal regardless of aspect ratio.
  const frameMaxWidth = aspect < 1 ? "max-w-[260px]" : "max-w-[380px]";

  return (
    <Modal
      open={open}
      onClose={onCancel}
      dismissible={!busy}
      labelledBy={titleId}
      size="md"
    >
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold text-primary">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Drag to reposition · Aspect ratio {formatRatioLabel(ratio)}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close cropper"
          className="flex size-8 items-center justify-center rounded-full text-secondary transition-colors hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <div className="flex flex-col items-center gap-5 p-5">
        <div
          ref={frameRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={(e) => {
            e.preventDefault();
            handleZoomChange(zoom - e.deltaY * 0.0015);
          }}
          style={{ aspectRatio: String(aspect) }}
          className={`relative w-full ${frameMaxWidth} cursor-grab touch-none select-none overflow-hidden rounded-2xl border border-accent/50 bg-app active:cursor-grabbing`}
        >
          {src && (
            <img
              ref={imgRef}
              src={src}
              crossOrigin={
                typeof src === "string" && !src.startsWith("data:")
                  ? "anonymous"
                  : undefined
              }
              onError={() =>
                setCropError("Couldn't load this image for cropping.")
              }
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const { naturalWidth, naturalHeight } = e.currentTarget;
                setNatural({ width: naturalWidth, height: naturalHeight });
              }}
              style={{
                width: natural.width ? `${dispWidth}px` : "100%",
                height: natural.height ? `${dispHeight}px` : "100%",
                left: "50%",
                top: "50%",
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
              className="pointer-events-none absolute max-w-none"
            />
          )}

          {/* Subtle rule-of-thirds grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
          >
            {Array.from({ length: 9 }).map((_, i) => (
              <span key={i} className="border border-white/15" />
            ))}
          </div>
        </div>

        <div className="flex w-full max-w-[380px] items-center gap-3">
          <span className="text-xs font-medium text-secondary">Zoom</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            aria-label="Zoom level"
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer accent-accent"
          />
          <span className="w-10 text-right font-mono text-xs text-secondary">
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="text-xs font-medium text-secondary transition-colors hover:text-primary"
          >
            Reset
          </button>
        </div>
      </div>

      {cropError && (
        <p role="alert" className="px-5 pb-3 text-center text-xs text-error">
          {cropError}
        </p>
      )}

      <div className="flex items-center justify-end gap-2.5 border-t border-subtle px-5 py-3.5">
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button size="sm" loading={busy} onClick={handleConfirm}>
          Apply crop
        </Button>
      </div>
    </Modal>
  );
}
