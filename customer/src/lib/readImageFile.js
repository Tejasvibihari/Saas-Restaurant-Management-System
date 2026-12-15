const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

/** Reads an image file and returns a downscaled JPEG data URL that is small enough to upload. */
export async function readImageFile(file, maxSide = 1600) {
  if (!file?.type.startsWith("image/")) {
    throw new Error("Please choose an image file (PNG, JPG or WEBP).");
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error("Image is too large. Please choose one of 15 MB or smaller.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () =>
        reject(new Error("That image couldn't be opened. Please use a PNG, JPG or WEBP image."));
      i.src = objectUrl;
    });
    const width = img.naturalWidth || maxSide;
    const height = img.naturalHeight || maxSide;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    // JPEG has no transparency: without this, clear areas would turn black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
