import { useId, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import StatusBadge from "../../../components/ui/StatusBadge";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ANALYZE_STEPS = [
  "Reading your menu…",
  "Extracting dishes, prices & sizes…",
  "Finding matching dish photos…",
];

export default function MenuImportModal({
  open,
  existingCategories = [],
  onClose,
  onExtract,
  onSearchImages,
  onImport,
}) {
  const titleId = useId();
  const fileRef = useRef(null);

  const [stage, setStage] = useState("upload"); // upload | review
  const [fileName, setFileName] = useState("");
  const [fileDataUrl, setFileDataUrl] = useState("");
  const [autoFetchImages, setAutoFetchImages] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");

  const [draftCategories, setDraftCategories] = useState([]);
  const [newCategory, setNewCategory] = useState("");
  const [draftItems, setDraftItems] = useState([]);
  const [searchingIdx, setSearchingIdx] = useState(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");

    const isPdf = file.type === "application/pdf";
    const isImage = file.type.startsWith("image/");
    if (!isPdf && !isImage) {
      setError("Please upload a PNG, JPG, WEBP image or a PDF file.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("File must be 10 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setFileName(file.name);
        setFileDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!fileDataUrl) {
      setError("Choose a menu image or PDF first.");
      return;
    }
    setError("");
    setAnalyzing(true);
    try {
      const res = await onExtract({ fileDataUrl, fileName, autoFetchImages });
      const items = (res?.items ?? []).map((it, idx) => ({
        ...it,
        _uid: `draft-${idx}-${Date.now()}`,
        included: true,
      }));
      if (items.length === 0) {
        setError("No dishes were found in this file. Try a clearer photo or PDF.");
        return;
      }
      setDraftCategories(res?.categories ?? []);
      setDraftItems(items);
      setStage("review");
    } catch (err) {
      setError(err?.message || "Couldn't analyze this menu file.");
    } finally {
      setAnalyzing(false);
    }
  };

  const patchItem = (uid, patch) => {
    setDraftItems((prev) =>
      prev.map((it) => (it._uid === uid ? { ...it, ...patch } : it)),
    );
  };

  const refreshRowImages = async (item) => {
    if (!item.name?.trim()) return;
    setSearchingIdx(item._uid);
    try {
      const found = await onSearchImages(item.name.trim());
      if (found.length > 0) {
        patchItem(item._uid, {
          imageUrl: found[0].url,
          imageCandidates: found.slice(0, 4),
        });
      }
    } finally {
      setSearchingIdx(null);
    }
  };

  const cycleRowImage = (item) => {
    const candidates = item.imageCandidates ?? [];
    if (candidates.length < 2) return;
    const curIdx = candidates.findIndex((c) => c.url === item.imageUrl);
    const next = candidates[(curIdx + 1) % candidates.length];
    patchItem(item._uid, { imageUrl: next.url });
  };

  const addDraftCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (!draftCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setDraftCategories((prev) => [...prev, trimmed]);
    }
    setNewCategory("");
  };

  const includedItems = draftItems.filter((it) => it.included && it.name.trim());

  const handleConfirmImport = async () => {
    if (includedItems.length === 0) {
      setError("Select at least one dish to save to your menu.");
      return;
    }
    setError("");
    setImporting(true);
    try {
      await onImport({
        categories: draftCategories,
        items: includedItems.map(({ _uid, included, imageCandidates, ...rest }) => rest),
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't save imported menu items.");
    } finally {
      setImporting(false);
    }
  };

  const allCategoryChoices = Array.from(
    new Set([
      ...draftCategories,
      ...existingCategories.map((c) => c.name).filter(Boolean),
    ]),
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!analyzing && !importing}
      labelledBy={titleId}
      size="xl"
    >
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold text-primary">
            {stage === "upload"
              ? "Import Menu from Image or PDF"
              : "Review Extracted Menu"}
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            {stage === "upload"
              ? "Upload a photo or PDF of your physical menu — AI will extract dishes, prices & sizes."
              : "Check the extracted dishes and fix any price, category, or photo before saving."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={analyzing || importing}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-6">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-error"
          >
            {error}
          </p>
        )}

        {stage === "upload" && (
          <div className="flex flex-col gap-4">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={handleFile}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-subtle bg-card-2/60 px-6 py-12 text-center transition-colors hover:border-accent/50 hover:bg-card-2"
            >
              {fileDataUrl ? (
                fileDataUrl.startsWith("data:application/pdf") ? (
                  <div className="flex flex-col items-center gap-2">
                    <StatusBadge variant="accent">PDF Ready</StatusBadge>
                    <p className="text-sm font-semibold text-primary">{fileName}</p>
                    <p className="text-xs text-secondary">Click to choose a different file</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <img
                      src={fileDataUrl}
                      alt="Uploaded menu preview"
                      className="max-h-56 rounded-xl border border-subtle object-contain"
                    />
                    <p className="text-xs font-medium text-secondary">
                      {fileName} · Click to replace
                    </p>
                  </div>
                )
              ) : (
                <>
                  <div className="flex size-12 items-center justify-center rounded-2xl border border-subtle bg-elevated text-accent">
                    <Icon name="menuBook" className="size-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-primary">
                      Click to upload physical menu (Image or PDF)
                    </p>
                    <p className="mt-1 text-xs text-secondary">
                      PNG, JPG, WEBP, or PDF up to 10 MB
                    </p>
                  </div>
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-card-2 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-primary">
                  Auto-find dish photos
                </p>
                <p className="text-[11px] text-secondary">
                  Automatically search and attach food photos for each extracted dish name.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoFetchImages((v) => !v)}
                className={cx(
                  "h-8 rounded-full border px-3 text-xs font-semibold",
                  autoFetchImages
                    ? "border-accent/40 bg-accent/15 text-accent"
                    : "border-subtle bg-card text-secondary",
                )}
              >
                {autoFetchImages ? "Enabled" : "Off"}
              </button>
            </div>
          </div>
        )}

        {stage === "review" && (
            <div className="flex flex-col gap-5">
              {/* Reference Image Disclaimer */}
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3 text-xs text-primary"
              >
                <Icon
                  name="bell"
                  className="mt-0.5 size-4 shrink-0 text-warning"
                />
                <p className="leading-relaxed">
                  <strong className="font-semibold text-warning">
                    Image Disclaimer:
                  </strong>{" "}
                  Auto-matched dish images are for{" "}
                  <strong>reference only</strong> and may not always match the
                  exact dish name. Please review all dish photos below and
                  replace any image that does not match before importing — you
                  can also update or change these images anytime later from your
                  Menu.
                </p>
              </div>

              {/* Categories bar */}
            <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-primary">
                  Extracted Categories ({draftCategories.length})
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCategory}
                    placeholder="Add category…"
                    onChange={(e) => setNewCategory(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addDraftCategory();
                      }
                    }}
                    className={cx(inputBase, inputState(false), "h-8 w-40 px-2.5 text-xs")}
                  />
                  <Button type="button" size="sm" variant="secondary" onClick={addDraftCategory}>
                    Add
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {draftCategories.map((cat) => (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-elevated px-3 py-1 text-xs font-medium text-primary"
                  >
                    {cat}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftCategories((prev) => prev.filter((c) => c !== cat))
                      }
                      className="text-secondary hover:text-error"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Editable items */}
            <div className="flex flex-col gap-3">
              {draftItems.map((item) => (
                <div
                  key={item._uid}
                  className={cx(
                    "rounded-2xl border p-3.5 transition-opacity",
                    item.included
                      ? "border-subtle bg-card-2/60"
                      : "border-subtle/50 bg-card-2/20 opacity-55",
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    {/* Include toggle + Thumbnail */}
                    <div className="flex items-center gap-3 sm:flex-col sm:items-start">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary">
                        <input
                          type="checkbox"
                          checked={item.included}
                          onChange={(e) =>
                            patchItem(item._uid, { included: e.target.checked })
                          }
                          className="size-4 accent-accent"
                        />
                        <span className="sm:hidden">Include</span>
                      </label>

                      <div className="flex flex-col items-center gap-1.5">
                        <div className="size-20 overflow-hidden rounded-xl border border-subtle bg-elevated">
                          {item.imageUrl ? (
                            <img
                              src={resolveMediaUrl(item.imageUrl)}
                              alt={item.name}
                              className="size-full object-cover"
                            />
                          ) : (
                            <div className="flex size-full items-center justify-center text-[10px] text-secondary">
                              No photo
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {(item.imageCandidates?.length ?? 0) > 1 && (
                            <button
                              type="button"
                              onClick={() => cycleRowImage(item)}
                              className="rounded-md border border-subtle bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-primary hover:text-accent"
                            >
                              Next
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={searchingIdx === item._uid}
                            onClick={() => refreshRowImages(item)}
                            className="rounded-md border border-subtle bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-accent hover:bg-accent/10"
                          >
                            {searchingIdx === item._uid ? "…" : "Find"}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Editable fields */}
                    <div className="grid flex-1 gap-2.5 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-secondary">
                          Dish name
                        </label>
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) =>
                            patchItem(item._uid, { name: e.target.value })
                          }
                          className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-secondary">
                          Category
                        </label>
                        <input
                          type="text"
                          list="import-cat-list"
                          value={item.category}
                          onChange={(e) =>
                            patchItem(item._uid, { category: e.target.value })
                          }
                          className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-secondary">
                          Type
                        </label>
                        <select
                          value={item.foodType}
                          onChange={(e) =>
                            patchItem(item._uid, { foodType: e.target.value })
                          }
                          className={cx(inputBase, inputState(false), "h-9 px-2 text-xs")}
                        >
                          <option value="veg" className="bg-card text-primary">
                            Veg
                          </option>
                          <option value="non_veg" className="bg-card text-primary">
                            Non-Veg
                          </option>
                          <option value="egg" className="bg-card text-primary">
                            Egg
                          </option>
                          <option value="vegan" className="bg-card text-primary">
                            Vegan
                          </option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-secondary">
                          Price (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={item.price}
                          onChange={(e) =>
                            patchItem(item._uid, { price: Number(e.target.value) || 0 })
                          }
                          className={cx(inputBase, inputState(false), "h-9 px-2.5 text-xs")}
                        />
                      </div>

                      <div className="sm:col-span-12">
                        <input
                          type="text"
                          value={item.description}
                          placeholder="Short description…"
                          onChange={(e) =>
                            patchItem(item._uid, { description: e.target.value })
                          }
                          className={cx(inputBase, inputState(false), "h-8 px-3 text-xs")}
                        />
                      </div>

                      {Array.isArray(item.variants) && item.variants.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 sm:col-span-12">
                          <span className="text-[11px] font-semibold text-secondary">
                            Sizes:
                          </span>
                          {item.variants.map((v, vIdx) => (
                            <div
                              key={vIdx}
                              className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-card px-2 py-1 text-xs"
                            >
                              <input
                                type="text"
                                value={v.name}
                                onChange={(e) =>
                                  patchItem(item._uid, {
                                    variants: item.variants.map((row, i) =>
                                      i === vIdx ? { ...row, name: e.target.value } : row,
                                    ),
                                  })
                                }
                                className="w-16 bg-transparent text-xs font-medium text-primary outline-none"
                              />
                              <span className="text-secondary">₹</span>
                              <input
                                type="number"
                                min={0}
                                value={v.price}
                                onChange={(e) =>
                                  patchItem(item._uid, {
                                    variants: item.variants.map((row, i) =>
                                      i === vIdx
                                        ? { ...row, price: Number(e.target.value) || 0 }
                                        : row,
                                    ),
                                  })
                                }
                                className="w-12 bg-transparent text-xs text-primary outline-none"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <datalist id="import-cat-list">
              {allCategoryChoices.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle px-5 py-3.5">
        {stage === "review" ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={importing}
            onClick={() => setStage("upload")}
          >
            ← Back to upload
          </Button>
        ) : (
          <span className="text-xs text-secondary">
            Nothing is saved until you review &amp; confirm.
          </span>
        )}

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={analyzing || importing}
            onClick={onClose}
          >
            Cancel
          </Button>
          {stage === "upload" ? (
            <Button
              size="sm"
              loading={analyzing}
              loadingText={ANALYZE_STEPS}
              disabled={!fileDataUrl}
              onClick={handleAnalyze}
            >
              Analyze Menu with AI
            </Button>
          ) : (
            <Button
              size="sm"
              loading={importing}
              onClick={handleConfirmImport}
            >
              Save {includedItems.length} {includedItems.length === 1 ? "dish" : "dishes"} to Menu
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
