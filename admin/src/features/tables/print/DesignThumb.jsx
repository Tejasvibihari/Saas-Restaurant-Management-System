import { useEffect, useRef } from "react";
import cx from "../../../lib/cx";
import { renderDesignToCanvas } from "./qrDesignRenderer";
import { getDesignDims } from "./qrDesignTemplates";

/**
 * Small static preview of a design (template picker, print dialog).
 * `width` is the CSS width in px; height follows the card's aspect ratio.
 */
export default function DesignThumb({ design, table, restaurantName, branchName, width = 120, className = "" }) {
  const ref = useRef(null);
  const { w, h } = getDesignDims(design);
  const cssH = Math.round((width * h) / w);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    let stale = false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    renderDesignToCanvas(canvas, design, {
      table,
      restaurantName,
      branchName,
      pxPerMm: (width / w) * dpr,
      isStale: () => stale,
    }).catch(() => {});
    return () => {
      stale = true;
    };
  }, [design, table, restaurantName, branchName, width, w]);

  return (
    <canvas
      ref={ref}
      style={{ width, height: cssH }}
      className={cx("block rounded-md bg-white shadow-sm ring-1 ring-black/10", className)}
    />
  );
}
