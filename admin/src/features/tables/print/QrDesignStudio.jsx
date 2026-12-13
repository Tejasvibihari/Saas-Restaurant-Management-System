import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import useConfirm from "../../../hooks/useConfirm";
import cx from "../../../lib/cx";
import { injectDesignFonts, renderDesignToCanvas } from "./qrDesignRenderer";
import {
  applyCardShape,
  createDesignFromTemplate,
  getDesignDims,
  getTemplate,
  isSquareElement,
  newElementId,
  normalizeDesign,
} from "./qrDesignTemplates";
import { printQrCards } from "./qrPrint";
import { LeftPanel, PropertiesPanel } from "./StudioPanels";

const SNAP = 0.012;
const MIN_SIZE = 0.03;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

/* ------------------------------------------------------------------ */
/* History (undo / redo)                                              */
/* ------------------------------------------------------------------ */

function useDesignHistory(initial) {
  const [state, setState] = useState(() => ({ past: [], present: initial, future: [] }));
  const lastCommit = useRef({ key: "", at: 0 });

  /**
   * update(next, { key }) – `key` groups rapid edits of the same control into one undo step.
   * live(next) – change without creating an undo step (used while dragging).
   * checkpoint() – snapshot the current state (call before a drag starts).
   */
  const update = useCallback((producer, { key = "" } = {}) => {
    setState((s) => {
      const next = typeof producer === "function" ? producer(s.present) : producer;
      if (next === s.present) return s;
      const now = Date.now();
      const merge = key && lastCommit.current.key === key && now - lastCommit.current.at < 800;
      lastCommit.current = { key, at: now };
      return {
        past: merge ? s.past : [...s.past.slice(-60), s.present],
        present: next,
        future: [],
      };
    });
  }, []);

  const live = useCallback((producer) => {
    setState((s) => ({ ...s, present: typeof producer === "function" ? producer(s.present) : producer }));
  }, []);

  const checkpoint = useCallback(() => {
    lastCommit.current = { key: "", at: 0 };
    setState((s) => ({ ...s, past: [...s.past.slice(-60), s.present], future: [] }));
  }, []);

  const undo = useCallback(() => {
    setState((s) =>
      s.past.length ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] } : s,
    );
  }, []);

  const redo = useCallback(() => {
    setState((s) =>
      s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s,
    );
  }, []);

  return {
    design: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    update,
    live,
    checkpoint,
    undo,
    redo,
  };
}

/* ------------------------------------------------------------------ */
/* Stage: live canvas + interactive overlay                           */
/* ------------------------------------------------------------------ */

function Stage({ design, selectedId, onSelect, onLive, onCheckpoint, previewTable, restaurantName, branchName }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const renderSeq = useRef(0);
  const dragRef = useRef(null);
  const [box, setBox] = useState({ w: 600, h: 600 });
  const [guides, setGuides] = useState({ v: false, h: false });
  const { w: mmW, h: mmH } = getDesignDims(design);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = Math.max(0.5, Math.min((box.w - 48) / mmW, (box.h - 48) / mmH));
  const cssW = Math.round(mmW * scale);
  const cssH = Math.round(mmH * scale);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const seq = ++renderSeq.current;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    renderDesignToCanvas(canvas, design, {
      table: previewTable,
      restaurantName,
      branchName,
      pxPerMm: scale * dpr,
      showPlaceholders: true,
      isStale: () => seq !== renderSeq.current,
    }).catch((err) => console.warn("QR studio render failed", err));
  }, [design, previewTable, restaurantName, branchName, scale]);

  const startDrag = (e, el, mode) => {
    e.stopPropagation();
    e.preventDefault();
    onSelect(el.id);
    onCheckpoint();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      id: el.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: { x: el.x, y: el.y, w: el.w, h: el.h },
      square: isSquareElement(el),
    };
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / cssW;
    const dy = (e.clientY - d.startY) / cssH;
    const o = d.orig;
    let next;
    let snapV = false;
    let snapH = false;

    if (d.mode === "move") {
      let x = o.x + dx;
      let y = o.y + dy;
      if (!e.altKey) {
        if (Math.abs(x + o.w / 2 - 0.5) < SNAP) {
          x = 0.5 - o.w / 2;
          snapV = true;
        }
        if (Math.abs(y + o.h / 2 - 0.5) < SNAP) {
          y = 0.5 - o.h / 2;
          snapH = true;
        }
      }
      next = { x: clamp(x, -o.w + 0.02, 0.98), y: clamp(y, -o.h + 0.02, 0.98) };
    } else {
      const [vert, horiz] = d.mode; // e.g. "se" → s (bottom) + e (right)
      let { x, y, w, h } = o;
      if (horiz === "e") w = o.w + dx;
      if (horiz === "w") w = o.w - dx;
      if (vert === "s") h = o.h + dy;
      if (vert === "n") h = o.h - dy;
      w = Math.max(MIN_SIZE, w);
      h = Math.max(MIN_SIZE, h);
      if (d.square) {
        // keep the box square in real millimetres
        const ratio = mmW / mmH;
        const byW = w;
        const byH = h / ratio;
        w = Math.max(byW, byH);
        h = w * ratio;
      }
      if (horiz === "w") x = o.x + (o.w - w);
      if (vert === "n") y = o.y + (o.h - h);
      next = { x, y, w, h };
    }

    setGuides((g) => (g.v === snapV && g.h === snapH ? g : { v: snapV, h: snapH }));
    onLive((des) => ({
      ...des,
      elements: des.elements.map((el) => (el.id === d.id ? { ...el, ...next } : el)),
    }));
  };

  const endDrag = () => {
    dragRef.current = null;
    setGuides({ v: false, h: false });
  };

  return (
    <div
      ref={wrapRef}
      className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
      style={{
        backgroundColor: "var(--color-card-2)",
        backgroundImage:
          "radial-gradient(circle, color-mix(in srgb, var(--color-secondary) 25%, transparent) 1px, transparent 1px)",
        backgroundSize: "18px 18px",
      }}
      onPointerDown={() => onSelect(null)}
    >
      <div
        className="relative shadow-2xl"
        style={{ width: cssW, height: cssH }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <canvas ref={canvasRef} style={{ width: cssW, height: cssH }} className="block" />

        {guides.v && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-pink-500" />}
        {guides.h && <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-pink-500" />}

        {design.elements.map((el) => {
          if (el.hidden) return null;
          const isSel = el.id === selectedId;
          return (
            <div
              key={el.id}
              role="button"
              tabIndex={-1}
              aria-label={`Select ${el.type}`}
              onPointerDown={(e) => startDrag(e, el, "move")}
              className={cx(
                "absolute cursor-move outline-offset-0",
                isSel ? "outline outline-2 outline-sky-500" : "hover:outline hover:outline-1 hover:outline-sky-400/80",
              )}
              style={{
                left: el.x * cssW,
                top: el.y * cssH,
                width: el.w * cssW,
                height: el.h * cssH,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              }}
            >
              {isSel &&
                ["nw", "ne", "sw", "se"].map((corner) => (
                  <span
                    key={corner}
                    onPointerDown={(e) => startDrag(e, el, corner)}
                    className="absolute size-3 rounded-sm border-2 border-sky-500 bg-white"
                    style={{
                      left: corner[1] === "w" ? -6 : undefined,
                      right: corner[1] === "e" ? -6 : undefined,
                      top: corner[0] === "n" ? -6 : undefined,
                      bottom: corner[0] === "s" ? -6 : undefined,
                      cursor: corner === "nw" || corner === "se" ? "nwse-resize" : "nesw-resize",
                    }}
                  />
                ))}
            </div>
          );
        })}
      </div>

      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11px] font-medium text-white">
        {mmW.toFixed(0)} × {mmH.toFixed(0)} mm · preview
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Studio shell                                                       */
/* ------------------------------------------------------------------ */

export default function QrDesignStudio({
  open,
  onClose,
  initialDesign,
  tables = [],
  restaurantName,
  branchName,
  onSave,
}) {
  if (!open) return null;
  return createPortal(
    <StudioLayer
      onClose={onClose}
      initialDesign={initialDesign}
      tables={tables}
      restaurantName={restaurantName}
      branchName={branchName}
      onSave={onSave}
    />,
    document.body,
  );
}

function StudioLayer({ onClose, initialDesign, tables, restaurantName, branchName, onSave }) {
  const confirm = useConfirm();
  const initial = useMemo(() => normalizeDesign(initialDesign), [initialDesign]);
  const { design, canUndo, canRedo, update, live, checkpoint, undo, redo } = useDesignHistory(initial);
  const [savedDesign, setSavedDesign] = useState(initial);
  const [selectedId, setSelectedId] = useState(null);
  const [tab, setTab] = useState("templates");
  const [previewId, setPreviewId] = useState(() => {
    const first = tables.find((t) => t.orderType === "dine_in") ?? tables[0];
    return first?.id ?? "";
  });
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [notice, setNotice] = useState(null); // { tone, text }

  const previewTable = tables.find((t) => t.id === previewId) ?? null;
  const selected = design.elements.find((el) => el.id === selectedId) ?? null;
  const dirty = design !== savedDesign && JSON.stringify(design) !== JSON.stringify(savedDesign);

  useEffect(() => {
    injectDesignFonts();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const showError = useCallback((text) => setNotice({ tone: "error", text }), []);

  /* ---------------- element operations ---------------- */

  const patchElement = useCallback(
    (id, patch) =>
      update(
        (d) => ({ ...d, elements: d.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)) }),
        { key: `${id}:${Object.keys(patch).join(",")}` },
      ),
    [update],
  );

  const patchDesign = useCallback(
    (patch) => update((d) => ({ ...d, ...patch }), { key: `design:${Object.keys(patch).join(",")}` }),
    [update],
  );

  const addElement = useCallback(
    (el) => {
      update((d) => ({ ...d, elements: [...d.elements, el] }));
      setSelectedId(el.id);
    },
    [update],
  );

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    update((d) => ({ ...d, elements: d.elements.filter((el) => el.id !== selectedId) }));
    setSelectedId(null);
  }, [selectedId, update]);

  const duplicateSelected = useCallback(() => {
    if (!selected) return;
    if (selected.type === "qr" || selected.type === "logo") {
      showError(`A card can only have one ${selected.type === "qr" ? "QR code" : "logo box"}.`);
      return;
    }
    const copy = { ...selected, id: newElementId(selected.type), x: selected.x + 0.03, y: selected.y + 0.03 };
    addElement(copy);
  }, [selected, addElement, showError]);

  const moveLayer = useCallback(
    (dir) => {
      if (!selectedId) return;
      update((d) => {
        const els = [...d.elements];
        const i = els.findIndex((el) => el.id === selectedId);
        if (i < 0) return d;
        const [el] = els.splice(i, 1);
        const target = dir === "top" ? els.length : dir === "bottom" ? 0 : dir === "up" ? Math.min(els.length, i + 1) : Math.max(0, i - 1);
        els.splice(target, 0, el);
        return { ...d, elements: els };
      });
    },
    [selectedId, update],
  );

  const toggleHidden = useCallback(
    (id) => update((d) => ({ ...d, elements: d.elements.map((el) => (el.id === id ? { ...el, hidden: !el.hidden } : el)) })),
    [update],
  );

  const applyTemplate = useCallback(
    (templateId) => {
      update((d) => createDesignFromTemplate(templateId, d));
      setSelectedId(null);
    },
    [update],
  );

  const changeCardShape = useCallback((patch) => update((d) => applyCardShape(d, patch)), [update]);

  /* ---------------- keyboard ---------------- */

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y" && !typing) {
        e.preventDefault();
        redo();
        return;
      }
      if (typing || !selectedId) return;
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelected();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === "Escape") {
        setSelectedId(null);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 0.02 : 0.004;
        const el = design.elements.find((x) => x.id === selectedId);
        if (!el) return;
        const delta = {
          ArrowLeft: { x: el.x - step },
          ArrowRight: { x: el.x + step },
          ArrowUp: { y: el.y - step },
          ArrowDown: { y: el.y + step },
        }[e.key];
        patchElement(selectedId, delta);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, design.elements, undo, redo, deleteSelected, duplicateSelected, patchElement]);

  /* ---------------- save / close / test print ---------------- */

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await onSave(design);
      // Server returns uploaded image paths instead of data URLs – adopt them silently.
      const next = saved ? normalizeDesign(saved) : design;
      setSavedDesign(next);
      if (next !== design) live(next);
      setNotice({ tone: "success", text: "Design saved. Every printed table card will use it." });
    } catch (err) {
      showError(err?.message || "Couldn't save the design.");
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (!dirty) {
      onClose();
      return;
    }
    confirm({
      tone: "danger",
      title: "Discard unsaved design changes?",
      message: "Your edits to the QR card design will be lost.",
      confirmLabel: "Discard",
      onConfirm: () => onClose(),
    });
  };

  const handleTestPrint = async () => {
    setPrinting(true);
    try {
      await printQrCards({
        tables: [previewTable ?? { id: "sample", tableNumber: "12", orderType: "dine_in", branchId: "preview", qrToken: "sample" }],
        design,
        restaurantName,
        branchName,
        layout: "single",
      });
    } catch (err) {
      showError(err?.message || "Couldn't prepare the print.");
    } finally {
      setPrinting(false);
    }
  };

  const templateName = getTemplate(design.templateId).name;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR card print designer"
      className="fixed inset-0 z-[90] flex flex-col bg-app text-primary"
    >
      {/* Header */}
      <header className="flex flex-wrap items-center gap-3 border-b border-subtle bg-card px-4 py-2.5">
        <div className="mr-auto min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Icon name="palette" className="size-4 text-accent" />
            QR Print Studio
            {dirty && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-semibold text-warning">Unsaved</span>}
          </h2>
          <p className="truncate text-[11px] text-secondary">
            {templateName} · {restaurantName} · {branchName} · used only when printing table QR cards
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="flex size-8 items-center justify-center rounded-lg text-secondary hover:bg-card-2 hover:text-primary disabled:opacity-30"
          >
            ↶
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="flex size-8 items-center justify-center rounded-lg text-secondary hover:bg-card-2 hover:text-primary disabled:opacity-30"
          >
            ↷
          </button>
        </div>

        {tables.length > 0 && (
          <label className="flex items-center gap-2 text-[11px] text-secondary">
            Preview
            <select
              value={previewId}
              onChange={(e) => setPreviewId(e.target.value)}
              className="h-8 rounded-lg border border-subtle bg-card-2 px-2 text-xs text-primary outline-none"
            >
              {tables.map((t) => (
                <option key={t.id} value={t.id} className="bg-card">
                  {t.orderType === "takeaway" ? "Takeaway" : `Table ${t.tableNumber}`}
                </option>
              ))}
            </select>
          </label>
        )}

        <Button variant="secondary" size="sm" loading={printing} onClick={handleTestPrint}>
          Test print
        </Button>
        <Button variant="ghost" size="sm" onClick={handleClose}>
          Close
        </Button>
        <Button size="sm" loading={saving} disabled={!dirty} onClick={handleSave}>
          Save design
        </Button>
      </header>

      {notice && (
        <div
          className={cx(
            "border-b px-4 py-2 text-xs font-medium",
            notice.tone === "error" ? "border-error/30 bg-error/10 text-error" : "border-success/30 bg-success/10 text-success",
          )}
        >
          {notice.text}
        </div>
      )}

      {/* Body */}
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[290px] shrink-0 border-r border-subtle bg-card md:block">
          <LeftPanel
            tab={tab}
            setTab={setTab}
            design={design}
            previewTable={previewTable}
            restaurantName={restaurantName}
            branchName={branchName}
            onApplyTemplate={applyTemplate}
            onAddElement={addElement}
            onCardShape={changeCardShape}
            onDesignPatch={patchDesign}
            onError={showError}
          />
        </aside>

        <Stage
          design={design}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onLive={live}
          onCheckpoint={checkpoint}
          previewTable={previewTable}
          restaurantName={restaurantName}
          branchName={branchName}
        />

        <aside className="hidden w-[300px] shrink-0 border-l border-subtle bg-card lg:block">
          <PropertiesPanel
            design={design}
            selected={selected}
            onChange={patchElement}
            onDesignPatch={patchDesign}
            onDelete={deleteSelected}
            onDuplicate={duplicateSelected}
            onLayer={moveLayer}
            onSelect={setSelectedId}
            onToggleHidden={toggleHidden}
            onError={showError}
          />
        </aside>
      </div>

      <p className="border-t border-subtle bg-card px-4 py-1.5 text-center text-[10px] text-secondary md:hidden">
        The designer works best on a laptop or desktop screen.
      </p>
    </div>
  );
}
