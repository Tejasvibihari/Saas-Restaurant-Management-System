import { useState } from "react";
import Button from "../../../components/ui/Button";
import ImageUpload from "../../../components/ui/ImageUpload";
import Spinner from "../../../components/ui/Spinner";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";

/**
 * Combines smart dish image search (based on the dish name) with the
 * reusable aspect-ratio <ImageUpload /> cropper.
 */
export default function DishImageFinder({
  dishName,
  value,
  onChange,
  onSearchImages,
}) {
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const handleFind = async () => {
    const query = (dishName || "").trim();
    if (query.length < 2) {
      setSearchError("Type a dish name above first (at least 2 characters).");
      return;
    }

    setSearchError("");
    setSearching(true);
    setHasSearched(true);
    try {
      const images = await onSearchImages(query);
      setResults(images);
      if (images.length === 0) {
        setSearchError(`No suggested photos found for "${query}". Try uploading one below.`);
      }
    } catch (err) {
      setSearchError(err?.message || "Couldn't search dish images.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-subtle bg-card-2/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-primary">
            Dish photo &amp; smart image finder
          </p>
          <p className="text-[11px] text-secondary">
            Auto-find photos from the dish name, or upload &amp; crop your own.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={searching}
          onClick={handleFind}
        >
          Find images for &ldquo;{dishName?.trim() || "dish"}&rdquo;
        </Button>
      </div>

      {searchError && (
        <p className="text-xs text-warning">{searchError}</p>
      )}

      {searching && (
        <div className="flex items-center gap-2 py-3 text-xs text-secondary">
          <Spinner size="sm" />
          <span>Searching matching food photos…</span>
        </div>
      )}

      {!searching && hasSearched && results.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {results.map((img) => {
            const selected = value === img.url;
            return (
              <button
                key={img.url}
                type="button"
                onClick={() => onChange(img.url)}
                className={cx(
                  "group relative aspect-[4/3] overflow-hidden rounded-xl border text-left transition-all",
                  selected
                    ? "border-accent ring-2 ring-accent/40"
                    : "border-subtle hover:border-accent/50",
                )}
              >
                <img
                  src={resolveMediaUrl(img.thumbUrl || img.url)}
                  alt={img.title}
                  className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
                <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-2 py-1 text-[10px] font-medium text-white">
                  {img.title}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <ImageUpload
        value={value}
        onChange={onChange}
        ratio="4:3"
        label="Dish photo"
      />
    </div>
  );
}
