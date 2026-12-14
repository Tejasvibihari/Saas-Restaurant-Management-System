import { useEffect, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import ImageUpload from "../../../components/ui/ImageUpload";
import Spinner from "../../../components/ui/Spinner";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";

const AUTO_SUGGEST_DELAY_MS = 600;

const SOURCE_LABELS = {
  google: "Web",
  wikipedia: "Wikipedia",
  wikimedia: "Wikimedia",
  mealdb: "MealDB",
};

/**
 * Dish photo picker:
 *  - While the dish name is typed, matching photos from the restaurant's own
 *    photo library appear automatically (no web search).
 *  - "Find photos" searches the library first and only goes to the web when
 *    nothing in the library matches well. "Search the web too" forces it.
 *  - Upload & crop your own photo at any time.
 */
export default function DishImageFinder({
  dishName,
  category = "",
  value,
  onChange,
  onSearchImages,
}) {
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [webSearched, setWebSearched] = useState(false);
  const requestRef = useRef(0);

  const query = (dishName || "").trim();

  const runSearch = async ({ web = false, local = false, silent = false } = {}) => {
    if (query.length < 2) {
      if (!silent) setSearchError("Type a dish name above first (at least 2 characters).");
      return;
    }
    const requestId = ++requestRef.current;
    if (!silent) {
      setSearchError("");
      setSearching(true);
    }
    try {
      const images = await onSearchImages(query, { web, local, category });
      if (requestId !== requestRef.current) return; // a newer search started
      setResults(images);
      setSearchedQuery(query);
      setWebSearched(!local && (web || images.some((img) => img.source !== "local")));
      if (!silent && images.length === 0) {
        setSearchError(`No matching photos found for "${query}". Upload your own below.`);
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;
      if (!silent) setSearchError(err?.message || "Couldn't search dish photos.");
    } finally {
      if (requestId === requestRef.current && !silent) setSearching(false);
    }
  };

  // Instant library suggestions while the dish name is being typed.
  useEffect(() => {
    if (query.length < 3 || query === searchedQuery) return undefined;
    const timer = setTimeout(() => {
      runSearch({ local: true, silent: true });
    }, AUTO_SUGGEST_DELAY_MS);
    return () => clearTimeout(timer);
    // runSearch is recreated every render; the query is the real trigger.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [query]);

  const libraryResults = results.filter((img) => img.source === "local");
  const webResults = results.filter((img) => img.source !== "local");
  const hasStrongLocal = libraryResults.some((img) => img.match === "strong");
  const isStale = Boolean(searchedQuery) && searchedQuery !== query;

  const renderTile = (img, idx, isLibrary) => {
    const selected = value === img.url;
    const badge = isLibrary
      ? img.match === "strong"
        ? idx === 0
          ? "Best match"
          : "Match"
        : "Similar"
      : SOURCE_LABELS[img.source] || "Web";
    return (
      <button
        key={img.url}
        type="button"
        onClick={() => onChange(img.url)}
        aria-pressed={selected}
        title={img.title}
        className={cx(
          "group relative aspect-[4/3] overflow-hidden rounded-xl border bg-elevated text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          selected
            ? "border-accent ring-2 ring-accent/40"
            : "border-subtle hover:border-accent/50",
        )}
      >
        <img
          src={resolveMediaUrl(img.thumbUrl || img.url)}
          alt={img.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(e) => {
            // Hide broken web thumbnails instead of showing a broken icon.
            e.currentTarget.closest("button")?.classList.add("hidden");
          }}
          className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
        />
        <span
          className={cx(
            "absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold",
            isLibrary && img.match === "strong"
              ? "bg-accent text-white"
              : "bg-black/60 text-white",
          )}
        >
          {selected ? "Selected" : badge}
        </span>
        <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-2 py-1 text-[10px] font-medium text-white">
          {img.title}
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-subtle bg-card-2/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-primary">Dish photo</p>
          <p className="text-[11px] text-secondary">
            Pick a matching photo from your library, search the web, or upload your own.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={searching}
          onClick={() => runSearch({ web: hasStrongLocal && !isStale && !webSearched })}
        >
          {hasStrongLocal && !isStale && !webSearched
            ? "Search the web too"
            : `Find photos for “${query || "dish"}”`}
        </Button>
      </div>

      {searchError && <p className="text-xs text-warning">{searchError}</p>}

      {searching && (
        <div className="flex items-center gap-2 py-2 text-xs text-secondary">
          <Spinner size="sm" />
          <span>Searching matching food photos…</span>
        </div>
      )}

      {!searching && libraryResults.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            From your photo library
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {libraryResults.map((img, idx) => renderTile(img, idx, true))}
          </div>
        </div>
      )}

      {!searching && webResults.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            From the web
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {webResults.map((img, idx) => renderTile(img, idx, false))}
          </div>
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
