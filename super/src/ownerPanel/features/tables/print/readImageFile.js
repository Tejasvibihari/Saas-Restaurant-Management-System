/** Reads an image file and returns a (downscaled) data URL. */
export async function readImageFile(file, maxSide = 1400) {
  if (!file || !file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Image must be 8 MB or smaller.");
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("That image couldn't be opened."));
    i.src = dataUrl;
  });
  // SVG is always redrawn as a raster image: the server does not accept SVG (it can carry scripts).
  const isSvg = file.type === "image/svg+xml";
  const width = img.naturalWidth || 1024;
  const height = img.naturalHeight || 1024;
  const scale = Math.min(isSvg ? Infinity : 1, maxSide / Math.max(width, height));
  if (!isSvg && scale === 1 && file.size < 1.5 * 1024 * 1024) return dataUrl;
  const c = document.createElement("canvas");
  c.width = Math.round(width * scale);
  c.height = Math.round(height * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  // WebP keeps transparency at a fraction of PNG size (browsers without WebP encode fall back to PNG).
  return c.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/webp", 0.92);
}
