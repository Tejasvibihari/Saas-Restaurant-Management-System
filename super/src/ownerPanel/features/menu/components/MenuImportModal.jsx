import { useEffect, useId, useMemo, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import StatusBadge from "../../../components/ui/StatusBadge";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import AiModelPicker from "./AiModelPicker";

const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 8;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
const ANALYZE_STEPS = [
  "Reading your menu…",
  "Extracting dishes, prices & sizes…",
  "Cleaning names & removing duplicates…",
  "Matching dish photos…",
];

const FIELD_LABEL =
  "mb-1 block text-[10px] font-semibold uppercase tracking-wider text-secondary";

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(`Couldn't read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function lowestVariantPrice(variants) {
  const prices = variants
    .map((v) => Number(v.price))
    .filter((p) => Number.isFinite(p) && p >= 0);
  return prices.length ? Math.min(...prices) : 0;
}

function itemNeedsPrice(item) {
  if (item.variants?.length) return item.variants.some((v) => !(Number(v.price) > 0));
  return !(Number(item.price) > 0);
}

function PhotoSourceBadge({ item }) {
  if (!item.imageUrl) return <StatusBadge variant="warning">No photo</StatusBadge>;
  if (item._photoPicked) return <StatusBadge variant="accent">Your pick</StatusBadge>;
  if (item.imageSource === "local") {
    return <StatusBadge variant="success">Library match</StatusBadge>;
  }
  return <StatusBadge variant="neutral">Web photo</StatusBadge>;
}

export default function MenuImportModal({
  open,
  existingCategories = [],
  onClose,
  onExtract,
  onLoadAiModels,
  onUnlockAiModels,
  onSearchImages,
  onImport,
}) {
  const titleId = useId();
  const fileRef = useRef(null);

  const [stage, setStage] = useState("upload"); // upload | review
  const [files, setFiles] = useState([]); // { id, name, type, size, dataUrl }
  const [dragOver, setDragOver] = useState(false);
  const [autoFetchImages, setAutoFetchImages] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [draftCategories, setDraftCategories] = useState([]);
  const [newCategory, setNewCategory] = useState("");
  const [draftItems, setDraftItems] = useState([]);
  const [searchingUid, setSearchingUid] = useState(null);

  // AI model: Gemini by default; ChatGPT needs the Super Admin's PIN first.
  const [aiModels, setAiModels] = useState(null);
  const [aiPinLength, setAiPinLength] = useState(6);
  const [aiProvider, setAiProvider] = useState("gemini");
  const [aiUnlock, setAiUnlock] = useState(null); // { token, expiresAt }

  useEffect(() => {
    if (!open || !onLoadAiModels) return undefined;
    let cancelled = false;
    onLoadAiModels()
      .then((res) => {
        if (cancelled) return;
        setAiModels(Array.isArray(res?.models) ? res.models : null);
        if (res?.pinLength) setAiPinLength(res.pinLength);
        if (res?.defaultProvider) setAiProvider(res.defaultProvider);
      })
      .catch(() => {
        // Keep the built-in list: Gemini still works without it.
      });
    return () => {
      cancelled = true;
    };
  }, [open, onLoadAiModels]);

  // Expiry is re-checked before analyzing (and always on the server).
  const aiUnlocked = Boolean(aiUnlock);

  const unlockAi = async (pin) => {
    if (!onUnlockAiModels) throw new Error("ChatGPT isn't available here.");
    const res = await onUnlockAiModels(pin);
    setAiUnlock({ token: res.unlockToken, expiresAt: res.expiresAt });
  };

  /* ----------------------------- Upload ----------------------------- */

  const addFiles = async (fileList) => {
    const incoming = Array.from(fileList ?? []);
    if (incoming.length === 0) return;
    setError("");

    const bad = incoming.find((f) => !ACCEPTED_TYPES.includes(f.type));
    if (bad) {
      setError(`"${bad.name}" isn't supported. Use PNG, JPG, WEBP photos or a PDF.`);
      return;
    }
    if (files.length + incoming.length > MAX_FILES) {
      setError(`You can add up to ${MAX_FILES} files (one per menu page).`);
      return;
    }
    const totalBytes =
      files.reduce((sum, f) => sum + f.size, 0) +
      incoming.reduce((sum, f) => sum + f.size, 0);
    if (totalBytes > MAX_TOTAL_BYTES) {
      setError("All files together must be 10 MB or smaller. Try smaller photos.");
      return;
    }

    try {
      const read = await Promise.all(
        incoming.map(async (file) => ({
          id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
          name: file.name,
          type: file.type,
          size: file.size,
          dataUrl: await readAsDataUrl(file),
        })),
      );
      setFiles((prev) => [...prev, ...read]);
    } catch (err) {
      setError(err?.message || "Couldn't read the selected file.");
    }
  };

  const handleAnalyze = async () => {
    if (files.length === 0) {
      setError("Choose a photo or PDF of your menu first.");
      return;
    }
    setError("");
    setNotice("");
    setAnalyzing(true);
    try {
      const usePremium = aiProvider !== "gemini";
      if (usePremium && !(aiUnlock && new Date(aiUnlock.expiresAt).getTime() > Date.now())) {
        setAiUnlock(null);
        setAiProvider("gemini");
        setError("Your ChatGPT unlock has expired. Select ChatGPT and enter the PIN again.");
        return;
      }
      const res = await onExtract({
        fileDataUrls: files.map((f) => f.dataUrl),
        autoFetchImages,
        aiProvider,
        ...(usePremium ? { aiUnlockToken: aiUnlock.token } : {}),
        existingCategories: existingCategories.map((c) => c.name).filter(Boolean),
      });
      const stamp = Date.now();
      const items = (res?.items ?? []).map((it, idx) => ({
        ...it,
        variants: Array.isArray(it.variants) ? it.variants : [],
        imageCandidates: Array.isArray(it.imageCandidates) ? it.imageCandidates : [],
        _uid: `draft-${idx}-${stamp}`,
        _photoQuery: it.name,
        _photoPicked: false,
        included: true,
      }));
      if (items.length === 0) {
        setError("No dishes were found. Try a sharper, well-lit photo or a PDF.");
        return;
      }
      if (res?.failedParts > 0) {
        setNotice(
          `${res.failedParts} page${res.failedParts === 1 ? "" : "s"} couldn't be read. ` +
            "Check that every dish is listed, or upload those pages again.",
        );
      }
      setDraftCategories(res?.categories ?? []);
      setDraftItems(items);
      setStage("review");
    } catch (err) {
      if (err?.status === 403 && aiProvider !== "gemini") {
        // PIN changed or unlock expired on the server: ask for it again.
        setAiUnlock(null);
        setAiProvider("gemini");
      }
      setError(err?.message || "Couldn't analyze this menu.");
    } finally {
      setAnalyzing(false);
    }
  };

  /* ----------------------------- Review ----------------------------- */

  const patchItem = (uid, patch) => {
    setDraftItems((prev) =>
      prev.map((it) =>
        it._uid === uid
          ? { ...it, ...(typeof patch === "function" ? patch(it) : patch) }
          : it,
      ),
    );
  };

  const findPhotos = async (item, { web = false, auto = false } = {}) => {
    const name = item.name?.trim();
    if (!name || name.length < 2) return;
    setSearchingUid(item._uid);
    try {
      const found = await onSearchImages(name, { web, category: item.category });
      patchItem(item._uid, (cur) => {
        const seen = new Set();
        const candidates = [...found, ...(web ? cur.imageCandidates ?? [] : [])].filter(
          (c) => c?.url && !seen.has(c.url) && seen.add(c.url),
        );
        // Auto re-match (after a rename) replaces the photo unless the user chose one.
        const keepCurrent = cur._photoPicked || (!auto && cur.imageUrl);
        const best = found[0];
        return {
          _photoQuery: name,
          imageCandidates: candidates.slice(0, 8),
          ...(keepCurrent || !best
            ? {}
            : {
                imageUrl: best.url,
                imageSource: best.source === "local" ? "local" : "web",
              }),
        };
      });
    } catch {
      // Photo search is a helper; the dish can still be saved without it.
    } finally {
      setSearchingUid(null);
    }
  };

  const pickPhoto = (item, candidate) => {
    patchItem(item._uid, {
      imageUrl: candidate.url,
      imageSource: candidate.source === "local" ? "local" : "web",
      _photoPicked: true,
    });
  };

  const setVariant = (item, index, patch) => {
    patchItem(item._uid, (cur) => ({
      variants: cur.variants.map((v, i) => (i === index ? { ...v, ...patch } : v)),
    }));
  };

  const addVariant = (item) => {
    patchItem(item._uid, (cur) => {
      const next = cur.variants.length
        ? [...cur.variants, { name: "", price: 0, isAvailable: true }]
        : [
            { name: "Half", price: Number(cur.price) || 0, isDefault: true, isAvailable: true },
            { name: "Full", price: 0, isAvailable: true },
          ];
      return { variants: next };
    });
  };

  const removeVariant = (item, index) => {
    patchItem(item._uid, (cur) => {
      const next = cur.variants.filter((_, i) => i !== index);
      // One size left is just the price.
      if (next.length === 1) return { variants: [], price: Number(next[0].price) || 0 };
      return { variants: next };
    });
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
  const allIncluded = draftItems.length > 0 && draftItems.every((it) => it.included);
  const priceIssues = includedItems.filter(itemNeedsPrice).length;
  const withPhotos = includedItems.filter((it) => it.imageUrl).length;

  const groupedItems = useMemo(() => {
    const order = [...draftCategories];
    for (const it of draftItems) {
      const cat = it.category?.trim() || "General";
      if (!order.includes(cat)) order.push(cat);
    }
    return order
      .map((cat) => ({
        category: cat,
        items: draftItems.filter((it) => (it.category?.trim() || "General") === cat),
      }))
      .filter((g) => g.items.length > 0);
  }, [draftCategories, draftItems]);

  const handleConfirmImport = async () => {
    if (includedItems.length === 0) {
      setError("Select at least one dish to save to your menu.");
      return;
    }
    setError("");
    setImporting(true);
    try {
      const usedCategories = new Set(
        includedItems.map((it) => it.category?.trim()).filter(Boolean),
      );
      await onImport({
        categories: draftCategories.filter((c) => usedCategories.has(c)),
        items: includedItems.map((it) => {
          const variants = (it.variants ?? [])
            .filter((v) => v.name?.trim())
            .map((v, idx) => ({
              name: v.name.trim(),
              price: Math.max(0, Number(v.price) || 0),
              isDefault: idx === 0,
              isAvailable: v.isAvailable !== false,
            }));
          return {
            name: it.name.trim(),
            category: it.category?.trim() || "General",
            foodType: it.foodType,
            description: it.description?.trim() ?? "",
            price: variants.length
              ? lowestVariantPrice(variants)
              : Math.max(0, Number(it.price) || 0),
            variants,
            customizationGroups: it.customizationGroups ?? [],
            isCombo: Boolean(it.isCombo),
            comboItems: [],
            imageUrl: it.imageUrl || "",
          };
        }),
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't save the imported dishes.");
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

  /* ----------------------------- Render ----------------------------- */

  const renderItem = (item) => {
    const needsPrice = item.included && itemNeedsPrice(item);
    const hasVariants = item.variants.length > 0;
    const busy = searchingUid === item._uid;
    const candidates = (item.imageCandidates ?? []).slice(0, 6);

    return (
      <div
        key={item._uid}
        className={cx(
          "rounded-2xl border p-3.5 transition-opacity",
          item.included
            ? needsPrice
              ? "border-warning/40 bg-card-2/60"
              : "border-subtle bg-card-2/60"
            : "border-subtle/50 bg-card-2/20 opacity-55",
        )}
      >
        <div className="flex flex-col gap-3.5 md:flex-row md:items-start">
          {/* Include + photo */}
          <div className="flex gap-3 md:w-56 md:shrink-0 md:flex-col">
            <div className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={item.included}
                aria-label={`Include ${item.name || "dish"}`}
                onChange={(e) => patchItem(item._uid, { included: e.target.checked })}
                className="mt-1 size-4 accent-accent"
              />
              <div className="relative size-24 shrink-0 overflow-hidden rounded-xl border border-subtle bg-elevated">
                {item.imageUrl ? (
                  <img
                    src={resolveMediaUrl(item.imageUrl)}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-[10px] text-secondary">
                    No photo
                  </div>
                )}
              </div>
              <div className="flex flex-col items-start gap-1.5">
                <PhotoSourceBadge item={item} />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => findPhotos(item, { web: true })}
                  className="text-[11px] font-semibold text-accent hover:underline disabled:opacity-60"
                >
                  {busy ? "Searching…" : "More photos"}
                </button>
                {item.imageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      patchItem(item._uid, { imageUrl: "", _photoPicked: true })
                    }
                    className="text-[11px] font-medium text-secondary hover:text-error"
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>

            {candidates.length > 1 && (
              <div className="flex flex-wrap gap-1.5 md:pl-6.5">
                {candidates.map((c) => {
                  const selected = c.url === item.imageUrl;
                  return (
                    <button
                      key={c.url}
                      type="button"
                      title={`${c.title}${c.source === "local" ? " · library" : " · web"}`}
                      aria-pressed={selected}
                      onClick={() => pickPhoto(item, c)}
                      className={cx(
                        "relative size-11 overflow-hidden rounded-lg border bg-elevated transition-all",
                        selected
                          ? "border-accent ring-2 ring-accent/40"
                          : "border-subtle hover:border-accent/50",
                      )}
                    >
                      <img
                        src={resolveMediaUrl(c.thumbUrl || c.url)}
                        alt={c.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) =>
                          e.currentTarget.closest("button")?.classList.add("hidden")
                        }
                        className="size-full object-cover"
                      />
                      {c.source !== "local" && (
                        <span className="absolute bottom-0 right-0 rounded-tl bg-black/65 px-1 text-[8px] font-semibold text-white">
                          WEB
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Editable fields */}
          <div className="grid flex-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className={FIELD_LABEL}>Dish name</label>
              <input
                type="text"
                value={item.name}
                onChange={(e) => patchItem(item._uid, { name: e.target.value })}
                onBlur={() => {
                  const name = item.name.trim();
                  if (name.length >= 2 && name !== item._photoQuery && !item._photoPicked) {
                    findPhotos(item, { auto: true });
                  }
                }}
                className={cx(
                  inputBase,
                  inputState(item.included && !item.name.trim()),
                  "h-9 px-3 text-xs",
                )}
              />
            </div>

            <div className="sm:col-span-3">
              <label className={FIELD_LABEL}>Category</label>
              <input
                type="text"
                list="import-cat-list"
                value={item.category}
                onChange={(e) => patchItem(item._uid, { category: e.target.value })}
                onBlur={(e) => {
                  const cat = e.target.value.trim();
                  if (cat && !draftCategories.includes(cat)) {
                    setDraftCategories((prev) => [...prev, cat]);
                  }
                }}
                className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={FIELD_LABEL}>Type</label>
              <select
                value={item.foodType}
                onChange={(e) => patchItem(item._uid, { foodType: e.target.value })}
                className={cx(inputBase, inputState(false), "h-9 px-2 text-xs")}
              >
                <option value="veg" className="bg-card text-primary">Veg</option>
                <option value="non_veg" className="bg-card text-primary">Non-Veg</option>
                <option value="egg" className="bg-card text-primary">Egg</option>
                <option value="vegan" className="bg-card text-primary">Vegan</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className={FIELD_LABEL}>Price (₹)</label>
              {hasVariants ? (
                <div className="flex h-9 items-center rounded-xl border border-subtle bg-card px-2.5 text-xs text-secondary">
                  from ₹{lowestVariantPrice(item.variants)}
                </div>
              ) : (
                <input
                  type="number"
                  min={0}
                  inputMode="decimal"
                  value={item.price}
                  onChange={(e) =>
                    patchItem(item._uid, {
                      price: e.target.value === "" ? "" : Number(e.target.value),
                    })
                  }
                  className={cx(inputBase, inputState(needsPrice), "h-9 px-2.5 text-xs")}
                />
              )}
            </div>

            <div className="sm:col-span-12">
              <input
                type="text"
                value={item.description}
                placeholder="Description (optional)"
                onChange={(e) => patchItem(item._uid, { description: e.target.value })}
                className={cx(inputBase, inputState(false), "h-8 px-3 text-xs")}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:col-span-12">
              {hasVariants && (
                <span className="text-[11px] font-semibold text-secondary">Sizes:</span>
              )}
              {item.variants.map((v, vIdx) => (
                <div
                  key={vIdx}
                  className={cx(
                    "inline-flex items-center gap-1 rounded-lg border bg-card px-2 py-1 text-xs",
                    item.included && !(Number(v.price) > 0)
                      ? "border-warning/50"
                      : "border-subtle",
                  )}
                >
                  <input
                    type="text"
                    value={v.name}
                    placeholder="Size"
                    aria-label="Size name"
                    onChange={(e) => setVariant(item, vIdx, { name: e.target.value })}
                    className="w-16 bg-transparent text-xs font-medium text-primary outline-none"
                  />
                  <span className="text-secondary">₹</span>
                  <input
                    type="number"
                    min={0}
                    value={v.price}
                    aria-label={`${v.name || "Size"} price`}
                    onChange={(e) =>
                      setVariant(item, vIdx, {
                        price: e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                    className="w-14 bg-transparent text-xs text-primary outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${v.name || "size"}`}
                    onClick={() => removeVariant(item, vIdx)}
                    className="text-secondary hover:text-error"
                  >
                    <Icon name="close" className="size-3" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => addVariant(item)}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-subtle px-2 py-1 text-[11px] font-medium text-secondary hover:border-accent/50 hover:text-accent"
              >
                <Icon name="plus" className="size-3" />
                {hasVariants ? "Add size" : "Add sizes (Half / Full…)"}
              </button>
              {needsPrice && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-warning">
                  <Icon name="alert" className="size-3.5" />
                  Check price
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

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
            {stage === "upload" ? "Import menu from photo or PDF" : "Review your menu"}
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            {stage === "upload"
              ? "Upload photos or a PDF of your printed menu. AI reads every dish, price and size."
              : "Fix anything that looks wrong, then save. Nothing is saved until you confirm."}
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
              multiple
              accept={ACCEPTED_TYPES.join(",")}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                addFiles(e.dataTransfer.files);
              }}
              className={cx(
                "flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors",
                dragOver
                  ? "border-accent bg-accent/10"
                  : "border-subtle bg-card-2/60 hover:border-accent/50 hover:bg-card-2",
              )}
            >
              <div className="flex size-12 items-center justify-center rounded-2xl border border-subtle bg-elevated text-accent">
                <Icon name="menuBook" className="size-6" />
              </div>
              <div>
                <p className="text-sm font-semibold text-primary">
                  {files.length ? "Add more pages" : "Click or drop your menu here"}
                </p>
                <p className="mt-1 text-xs text-secondary">
                  Photos (PNG, JPG, WEBP) or PDF · several pages allowed · up to 10 MB in total
                </p>
              </div>
            </button>

            {files.length > 0 && (
              <ul className="grid gap-2 sm:grid-cols-2">
                {files.map((f, idx) => (
                  <li
                    key={f.id}
                    className="flex items-center gap-3 rounded-xl border border-subtle bg-card-2 p-2.5"
                  >
                    {f.type === "application/pdf" ? (
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-subtle bg-elevated text-[10px] font-bold text-accent">
                        PDF
                      </div>
                    ) : (
                      <img
                        src={f.dataUrl}
                        alt={`Menu page ${idx + 1}`}
                        className="size-12 shrink-0 rounded-lg border border-subtle object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-primary">{f.name}</p>
                      <p className="text-[11px] text-secondary">
                        Page {idx + 1} · {formatBytes(f.size)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))}
                      className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-elevated hover:text-error"
                    >
                      <Icon name="trash" className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="rounded-xl border border-subtle bg-card-2 px-4 py-3 text-[11px] leading-relaxed text-secondary">
              <span className="font-semibold text-primary">For best results: </span>
              take each page straight-on in good light, keep prices in the frame,
              and add every page of the menu.
            </div>

            <AiModelPicker
              models={aiModels}
              value={aiProvider}
              onChange={setAiProvider}
              unlocked={aiUnlocked}
              onUnlock={unlockAi}
              pinLength={aiPinLength}
              disabled={analyzing}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-card-2 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-primary">Add dish photos automatically</p>
                <p className="text-[11px] text-secondary">
                  Uses your photo library first, and searches the web only when nothing matches.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoFetchImages}
                onClick={() => setAutoFetchImages((v) => !v)}
                className={cx(
                  "h-8 rounded-full border px-3 text-xs font-semibold",
                  autoFetchImages
                    ? "border-accent/40 bg-accent/15 text-accent"
                    : "border-subtle bg-card text-secondary",
                )}
              >
                {autoFetchImages ? "On" : "Off"}
              </button>
            </div>
          </div>
        )}

        {stage === "review" && (
          <div className="flex flex-col gap-4">
            {/* Summary */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-subtle bg-card-2/60 px-4 py-3">
              <Icon name="sparkles" className="size-4 text-accent" />
              <p className="flex-1 text-xs text-primary">
                Found <strong>{draftItems.length}</strong> dishes in{" "}
                <strong>{groupedItems.length}</strong> categories ·{" "}
                {withPhotos} with photos
                {priceIssues > 0 && (
                  <>
                    {" · "}
                    <span className="font-semibold text-warning">
                      {priceIssues} price{priceIssues === 1 ? "" : "s"} to check
                    </span>
                  </>
                )}
              </p>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary">
                <input
                  type="checkbox"
                  checked={allIncluded}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((it) => ({ ...it, included: e.target.checked })),
                    )
                  }
                  className="size-4 accent-accent"
                />
                Select all
              </label>
            </div>

            {notice && (
              <p
                role="status"
                className="rounded-xl border border-warning/35 bg-warning/10 px-3.5 py-2.5 text-xs text-primary"
              >
                {notice}
              </p>
            )}

            <p className="text-[11px] leading-relaxed text-secondary">
              Photos marked <strong className="text-success">Library match</strong> come
              from your photo library; <strong>Web photo</strong> ones are suggestions
              from the internet. Tap a small photo to switch, or change photos later
              from your menu.
            </p>

            {/* Categories */}
            <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-primary">
                  Categories ({draftCategories.length})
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
                      aria-label={`Remove category ${cat}`}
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

            {/* Dishes grouped by category */}
            {groupedItems.map((group) => (
              <section key={group.category} className="flex flex-col gap-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary">
                  {group.category}{" "}
                  <span className="font-medium normal-case tracking-normal">
                    · {group.items.length}
                  </span>
                </h3>
                {group.items.map(renderItem)}
              </section>
            ))}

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
              disabled={files.length === 0}
              onClick={handleAnalyze}
            >
              Read menu with AI
            </Button>
          ) : (
            <Button size="sm" loading={importing} onClick={handleConfirmImport}>
              Save {includedItems.length} {includedItems.length === 1 ? "dish" : "dishes"} to menu
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
