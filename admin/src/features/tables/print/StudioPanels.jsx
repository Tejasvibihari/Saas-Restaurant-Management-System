import { useMemo } from "react";
import Icon from "../../../components/ui/Icon";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import DesignThumb from "./DesignThumb";
import { DESIGN_ICONS, DESIGN_ICON_KEYS, drawDesignIcon } from "./qrDesignIcons";
import {
  CARD_SIZES,
  FONT_OPTIONS,
  QR_TEMPLATES,
  TEXT_TOKENS,
  createDesignFromTemplate,
  getDesignDims,
  isSquareElement,
  newElementId,
} from "./qrDesignTemplates";
import {
  ColorInput,
  Field,
  NumberInput,
  Row,
  Section,
  Segmented,
  Select,
  Slider,
  SmallButton,
  Toggle,
  UploadButton,
} from "./StudioControls";
import { readImageFile } from "./readImageFile";

/* ------------------------------------------------------------------ */
/* Icon swatch (tiny canvas)                                           */
/* ------------------------------------------------------------------ */

function IconSwatch({ name, size = 22, color = "currentColor" }) {
  return (
    <canvas
      width={size * 2}
      height={size * 2}
      style={{ width: size, height: size }}
      ref={(c) => {
        if (!c) return;
        const ctx = c.getContext("2d");
        ctx.clearRect(0, 0, c.width, c.height);
        const resolved =
          color === "currentColor" ? getComputedStyle(c).color || "#888" : color;
        drawDesignIcon(ctx, name, c.width / 2, c.height / 2, c.width * 0.9, { color: resolved, strokeWidth: 1.7 });
      }}
    />
  );
}

function elementName(el) {
  switch (el.type) {
    case "text": {
      const t = String(el.text || "Text").replace(/\s+/g, " ").trim();
      return t.length > 22 ? `${t.slice(0, 22)}…` : t || "Text";
    }
    case "qr":
      return "QR code";
    case "logo":
      return "Logo";
    case "image":
      return "Image";
    case "icon":
      return DESIGN_ICONS[el.icon]?.label ?? "Icon";
    case "shape":
      return `Shape · ${el.shape}`;
    default:
      return el.type;
  }
}

const TYPE_ICON = { text: "edit", qr: "link", logo: "store", image: "box", icon: "sparkles", shape: "box" };

/* ------------------------------------------------------------------ */
/* Left panel: templates / add elements / card settings               */
/* ------------------------------------------------------------------ */

export function LeftPanel({
  tab,
  setTab,
  design,
  previewTable,
  restaurantName,
  branchName,
  onApplyTemplate,
  onAddElement,
  onCardShape,
  onDesignPatch,
  onError,
}) {
  const { w, h } = getDesignDims(design);
  const a = w / h;
  const hasQr = design.elements.some((el) => el.type === "qr");
  const hasLogo = design.elements.some((el) => el.type === "logo");

  const templateDesigns = useMemo(
    () =>
      QR_TEMPLATES.map((t) => ({
        template: t,
        design: createDesignFromTemplate(t.id, {
          size: design.size,
          orientation: design.orientation,
          widthMm: design.widthMm,
          heightMm: design.heightMm,
          logoUrl: design.logoUrl,
        }),
      })),
    [design.size, design.orientation, design.widthMm, design.heightMm, design.logoUrl],
  );

  const add = (el) => onAddElement({ rotation: 0, opacity: 1, ...el, id: newElementId(el.type) });

  const addText = (text, size, extra = {}) =>
    add({
      type: "text",
      text,
      x: 0.15,
      y: 0.44,
      w: 0.7,
      h: Math.max(0.05, (size / 100) * Math.min(w, h) / h * 1.5),
      font: "Poppins",
      weight: 600,
      italic: false,
      size,
      color: "#111111",
      align: "center",
      letterSpacing: 0,
      lineHeight: 1.12,
      uppercase: false,
      bg: "",
      bgRadius: 1,
      ...extra,
    });

  const addSquare = (props, size = 0.16) =>
    add({ x: 0.5 - size / 2, y: 0.5 - (size * a) / 2, w: size, h: size * a, ...props });

  const addShape = (shape, box, extra = {}) =>
    add({ type: "shape", shape, fill: "#165823", stroke: "", strokeWidth: 0.4, radius: 0, waves: 2, ...box, ...extra });

  const uploadInto = async (file, apply) => {
    try {
      apply(await readImageFile(file));
    } catch (err) {
      onError?.(err.message);
    }
  };

  const bgPatch = (patch) => onDesignPatch({ background: { ...design.background, ...patch } });
  const borderPatch = (patch) => onDesignPatch({ border: { ...design.border, ...patch } });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-subtle p-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "templates", label: "Templates" },
            { value: "add", label: "Add" },
            { value: "card", label: "Card" },
          ]}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "templates" && (
          <Section title="Pre-built designs">
            <p className="text-[11px] text-secondary">
              Pick a starting design. Your logo, card size and orientation are kept. You can edit everything afterwards.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {templateDesigns.map(({ template, design: d }) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => onApplyTemplate(template.id)}
                  className={cx(
                    "group flex flex-col items-center gap-1.5 rounded-xl border p-2 text-left transition-colors",
                    design.templateId === template.id
                      ? "border-accent bg-accent/10"
                      : "border-subtle hover:border-accent/60 hover:bg-card-2",
                  )}
                >
                  <DesignThumb
                    design={d}
                    table={previewTable}
                    restaurantName={restaurantName}
                    branchName={branchName}
                    width={design.orientation === "landscape" ? 104 : 84}
                  />
                  <span className="w-full truncate text-center text-[11px] font-semibold text-primary">
                    {template.name}
                  </span>
                  <span className="-mt-1 w-full truncate text-center text-[10px] text-secondary">{template.tag}</span>
                </button>
              ))}
            </div>
          </Section>
        )}

        {tab === "add" && (
          <>
            <Section title="Text">
              <div className="grid grid-cols-2 gap-2">
                <SmallButton onClick={() => addText("Scan for our menu", 9, { font: "Playfair Display", weight: 700 })}>
                  Heading
                </SmallButton>
                <SmallButton onClick={() => addText("Your text here", 4, { weight: 500 })}>Body text</SmallButton>
                <SmallButton onClick={() => addText("{tableTitle}", 6, { weight: 800, uppercase: true })}>
                  Table number
                </SmallButton>
                <SmallButton onClick={() => addText("{restaurant}", 7, { weight: 700 })}>Restaurant name</SmallButton>
                <SmallButton onClick={() => addText("Thank you!", 7, { font: "Great Vibes", weight: 400 })}>
                  Script text
                </SmallButton>
                <SmallButton
                  onClick={() =>
                    addText("{tableTitle}", 4, { weight: 700, color: "#ffffff", bg: "#165823", uppercase: true, letterSpacing: 0.08 })
                  }
                >
                  Badge
                </SmallButton>
              </div>
            </Section>

            <Section title="QR, logo & images">
              <div className="grid grid-cols-2 gap-2">
                <SmallButton
                  disabled={hasQr}
                  title={hasQr ? "The card already has a QR code" : undefined}
                  onClick={() =>
                    addSquare(
                      {
                        type: "qr",
                        dark: "#111111",
                        light: "#ffffff",
                        eyeColor: "",
                        moduleStyle: "square",
                        eyeStyle: "square",
                        padding: 0.07,
                        radius: 0.05,
                        frameColor: "",
                        frameWidth: 0,
                        centerLogo: false,
                        id: "qr",
                      },
                      0.5,
                    )
                  }
                >
                  QR code
                </SmallButton>
                <SmallButton
                  disabled={hasLogo}
                  title={hasLogo ? "The card already has a logo box" : undefined}
                  onClick={() => add({ type: "logo", x: 0.35, y: 0.04, w: 0.3, h: 0.1, radius: 0, id: "logo" })}
                >
                  Logo box
                </SmallButton>
              </div>
              <UploadButton
                label="Upload image / sticker"
                onFile={(file) =>
                  uploadInto(file, (src) => add({ type: "image", src, x: 0.3, y: 0.35, w: 0.4, h: 0.2, radius: 0, fit: "contain" }))
                }
              />
            </Section>

            <Section title="Shapes">
              <div className="grid grid-cols-3 gap-2">
                <SmallButton onClick={() => addShape("rect", { x: 0.1, y: 0.4, w: 0.8, h: 0.2 }, { radius: 0.2 })}>Box</SmallButton>
                <SmallButton onClick={() => addShape("pill", { x: 0.25, y: 0.45, w: 0.5, h: 0.07 })}>Pill</SmallButton>
                <SmallButton onClick={() => addShape("ellipse", { x: 0.3, y: 0.4, w: 0.4, h: 0.4 * a })}>Circle</SmallButton>
                <SmallButton onClick={() => addShape("wave", { x: 0, y: 0.88, w: 1, h: 0.12 })}>Wave ↓</SmallButton>
                <SmallButton onClick={() => addShape("waveTop", { x: 0, y: 0, w: 1, h: 0.14 })}>Wave ↑</SmallButton>
                <SmallButton
                  onClick={() => addShape("line", { x: 0.2, y: 0.5, w: 0.6, h: 0.02 }, { fill: "", stroke: "#111111", strokeWidth: 0.4 })}
                >
                  Line
                </SmallButton>
                <SmallButton onClick={() => addShape("arch", { x: 0.15, y: 0.25, w: 0.7, h: 0.55 }, { fill: "#ffffff" })}>
                  Arch
                </SmallButton>
              </div>
            </Section>

            <Section title="Icons & decorations">
              <p className="text-[11px] text-secondary">Click to add. Drag it anywhere, behind or around the QR.</p>
              <div className="grid grid-cols-6 gap-1.5 text-primary">
                {DESIGN_ICON_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    title={DESIGN_ICONS[key].label}
                    onClick={() =>
                      addSquare({ type: "icon", icon: key, color: "#165823", strokeWidth: 1.6, filled: false }, 0.12)
                    }
                    className="flex aspect-square items-center justify-center rounded-lg border border-subtle bg-card-2 hover:border-accent"
                  >
                    <IconSwatch name={key} />
                  </button>
                ))}
              </div>
            </Section>
          </>
        )}

        {tab === "card" && (
          <>
            <Section title="Size & orientation">
              <Field label="Card size">
                <Select
                  value={design.size}
                  onChange={(size) => onCardShape({ size })}
                  options={CARD_SIZES.map((s) => ({
                    value: s.id,
                    label: s.id === "custom" ? "Custom size" : `${s.label} (${Math.round(s.w)}×${Math.round(s.h)} mm)`,
                  }))}
                />
              </Field>
              {design.size === "custom" && (
                <Row>
                  <Field label="Width">
                    <NumberInput value={design.widthMm} min={40} max={420} suffix="mm" onChange={(widthMm) => onCardShape({ widthMm })} />
                  </Field>
                  <Field label="Height">
                    <NumberInput value={design.heightMm} min={40} max={420} suffix="mm" onChange={(heightMm) => onCardShape({ heightMm })} />
                  </Field>
                </Row>
              )}
              <Segmented
                value={design.orientation}
                onChange={(orientation) => onCardShape({ orientation })}
                options={[
                  { value: "portrait", label: "▯ Vertical" },
                  { value: "landscape", label: "▭ Horizontal" },
                ]}
              />
              <p className="text-[10px] text-secondary">
                Printed size: {w.toFixed(0)} × {h.toFixed(0)} mm. Changing shape re-arranges the template but keeps your text and colours.
              </p>
              <Slider
                label="Card corner radius"
                value={design.cornerRadius ?? 0}
                min={0}
                max={20}
                step={0.5}
                format={(v) => `${v} mm`}
                onChange={(cornerRadius) => onDesignPatch({ cornerRadius })}
              />
            </Section>

            <Section title="Logo">
              <div className="flex items-center gap-3">
                <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-subtle bg-white">
                  {design.logoUrl ? (
                    <img src={resolveMediaUrl(design.logoUrl)} alt="Logo" className="size-full object-contain" />
                  ) : (
                    <Icon name="store" className="size-5 text-gray-400" />
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <UploadButton
                    label={design.logoUrl ? "Replace logo" : "Upload logo"}
                    onFile={(file) => uploadInto(file, (logoUrl) => onDesignPatch({ logoUrl }))}
                  />
                  {design.logoUrl && (
                    <SmallButton danger onClick={() => onDesignPatch({ logoUrl: "" })}>
                      Remove
                    </SmallButton>
                  )}
                </div>
              </div>
              {!hasLogo && (
                <p className="text-[10px] text-secondary">This design has no logo box. Add one from the “Add” tab.</p>
              )}
            </Section>

            <Section title="Background">
              <Segmented
                value={design.background.type}
                onChange={(type) => bgPatch({ type })}
                options={[
                  { value: "solid", label: "Solid" },
                  { value: "gradient", label: "Gradient" },
                ]}
              />
              <Row>
                <ColorInput label={design.background.type === "gradient" ? "From" : "Colour"} value={design.background.color} onChange={(color) => bgPatch({ color })} />
                {design.background.type === "gradient" && (
                  <ColorInput label="To" value={design.background.color2} onChange={(color2) => bgPatch({ color2 })} />
                )}
              </Row>
              {design.background.type === "gradient" && (
                <Slider label="Angle" value={design.background.angle} min={0} max={360} step={5} format={(v) => `${v}°`} onChange={(angle) => bgPatch({ angle })} />
              )}

              <Field label="Background pattern">
                <Select
                  value={design.background.pattern}
                  onChange={(pattern) => bgPatch({ pattern })}
                  options={[
                    { value: "none", label: "None" },
                    { value: "dots", label: "Dots" },
                    { value: "grid", label: "Grid" },
                    { value: "stripes", label: "Diagonal stripes" },
                    { value: "confetti", label: "Confetti" },
                    { value: "icons", label: "Repeating icon" },
                  ]}
                />
              </Field>
              {design.background.pattern !== "none" && (
                <>
                  {design.background.pattern === "icons" && (
                    <Field label="Pattern icon">
                      <Select
                        value={design.background.patternIcon}
                        onChange={(patternIcon) => bgPatch({ patternIcon })}
                        options={DESIGN_ICON_KEYS.map((k) => ({ value: k, label: DESIGN_ICONS[k].label }))}
                      />
                    </Field>
                  )}
                  <ColorInput label="Pattern colour" value={design.background.patternColor} onChange={(patternColor) => bgPatch({ patternColor })} />
                  <Slider
                    label="Pattern strength"
                    value={design.background.patternOpacity}
                    min={0.02}
                    max={0.6}
                    step={0.01}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(patternOpacity) => bgPatch({ patternOpacity })}
                  />
                </>
              )}

              <Field label="Background photo">
                <div className="flex flex-wrap gap-2">
                  <UploadButton
                    label={design.background.imageUrl ? "Replace photo" : "Upload photo"}
                    onFile={(file) => uploadInto(file, (imageUrl) => bgPatch({ imageUrl }))}
                  />
                  {design.background.imageUrl && (
                    <SmallButton danger onClick={() => bgPatch({ imageUrl: "" })}>
                      Remove
                    </SmallButton>
                  )}
                </div>
              </Field>
              {design.background.imageUrl && (
                <>
                  <Segmented
                    value={design.background.imageFit}
                    onChange={(imageFit) => bgPatch({ imageFit })}
                    options={[
                      { value: "cover", label: "Fill card" },
                      { value: "contain", label: "Fit inside" },
                    ]}
                  />
                  <Slider
                    label="Photo visibility"
                    value={design.background.imageOpacity}
                    min={0.05}
                    max={1}
                    step={0.01}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(imageOpacity) => bgPatch({ imageOpacity })}
                  />
                </>
              )}
            </Section>

            <Section title="Border">
              <Slider label="Width" value={design.border.width} min={0} max={4} step={0.1} format={(v) => `${v} mm`} onChange={(width) => borderPatch({ width })} />
              {design.border.width > 0 && (
                <>
                  <ColorInput label="Colour" value={design.border.color} onChange={(color) => borderPatch({ color })} />
                  <Segmented
                    value={design.border.style}
                    onChange={(style) => borderPatch({ style })}
                    options={[
                      { value: "solid", label: "Solid" },
                      { value: "dashed", label: "Dashed" },
                      { value: "double", label: "Double" },
                    ]}
                  />
                  <Slider label="Distance from edge" value={design.border.inset} min={0} max={15} step={0.5} format={(v) => `${v} mm`} onChange={(inset) => borderPatch({ inset })} />
                  <Slider label="Corner radius" value={design.border.radius} min={0} max={20} step={0.5} format={(v) => `${v} mm`} onChange={(radius) => borderPatch({ radius })} />
                </>
              )}
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Right panel: selected element properties + layers                  */
/* ------------------------------------------------------------------ */

export function PropertiesPanel({
  design,
  selected,
  onChange,
  onDesignPatch,
  onDelete,
  onDuplicate,
  onLayer,
  onSelect,
  onToggleHidden,
  onError,
}) {
  const set = (patch) => onChange(selected.id, patch);
  const { w, h } = getDesignDims(design);

  const uploadInto = async (file, apply) => {
    try {
      apply(await readImageFile(file));
    } catch (err) {
      onError?.(err.message);
    }
  };

  const insertToken = (token) => set({ text: `${selected.text || ""}${selected.text ? " " : ""}${token}` });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!selected ? (
          <Section title="Edit">
            <p className="text-xs text-secondary">
              Click any item on the card to edit it. Drag to move, use the corner handles to resize.
            </p>
            <ul className="list-disc space-y-1 pl-4 text-[11px] text-secondary">
              <li>Arrow keys nudge (Shift = bigger steps)</li>
              <li>Delete removes · Ctrl+D duplicates</li>
              <li>Ctrl+Z / Ctrl+Y undo &amp; redo</li>
            </ul>
          </Section>
        ) : (
          <>
            <Section
              title={elementName(selected)}
              right={
                <div className="flex gap-1">
                  <SmallButton title="Duplicate (Ctrl+D)" onClick={onDuplicate}>
                    <Icon name="copy" className="size-3.5" />
                  </SmallButton>
                  <SmallButton danger title="Delete" onClick={onDelete}>
                    <Icon name="trash" className="size-3.5" />
                  </SmallButton>
                </div>
              }
            >
              <div className="grid grid-cols-4 gap-1.5">
                <SmallButton title="Bring to front" onClick={() => onLayer("top")}>⇈</SmallButton>
                <SmallButton title="Bring forward" onClick={() => onLayer("up")}>↑</SmallButton>
                <SmallButton title="Send backward" onClick={() => onLayer("down")}>↓</SmallButton>
                <SmallButton title="Send to back" onClick={() => onLayer("bottom")}>⇊</SmallButton>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <SmallButton title="Centre horizontally" onClick={() => set({ x: 0.5 - selected.w / 2 })}>
                  Centre ↔
                </SmallButton>
                <SmallButton title="Centre vertically" onClick={() => set({ y: 0.5 - selected.h / 2 })}>
                  Centre ↕
                </SmallButton>
              </div>
              <Row>
                <Field label="X">
                  <NumberInput value={Math.round(selected.x * w)} suffix="mm" onChange={(v) => set({ x: v / w })} />
                </Field>
                <Field label="Y">
                  <NumberInput value={Math.round(selected.y * h)} suffix="mm" onChange={(v) => set({ y: v / h })} />
                </Field>
                <Field label="Width">
                  <NumberInput
                    value={Math.round(selected.w * w)}
                    min={2}
                    suffix="mm"
                    onChange={(v) => {
                      const nw = Math.max(2, v) / w;
                      set(isSquareElement(selected) ? { w: nw, h: (nw * w) / h } : { w: nw });
                    }}
                  />
                </Field>
                {!isSquareElement(selected) && (
                  <Field label="Height">
                    <NumberInput value={Math.round(selected.h * h)} min={1} suffix="mm" onChange={(v) => set({ h: Math.max(1, v) / h })} />
                  </Field>
                )}
              </Row>
              <Slider label="Rotate" value={selected.rotation ?? 0} min={-180} max={180} step={1} format={(v) => `${v}°`} onChange={(rotation) => set({ rotation })} />
              <Slider
                label="Opacity"
                value={selected.opacity ?? 1}
                min={0.05}
                max={1}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(opacity) => set({ opacity })}
              />
            </Section>

            {selected.type === "text" && (
              <Section title="Text">
                <textarea
                  value={selected.text ?? ""}
                  onChange={(e) => set({ text: e.target.value })}
                  rows={3}
                  className="w-full resize-y rounded-lg border border-subtle bg-card-2 p-2 text-xs text-primary outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                />
                <div className="flex flex-wrap gap-1">
                  {TEXT_TOKENS.map((t) => (
                    <button
                      key={t.token}
                      type="button"
                      title={t.label}
                      onClick={() => insertToken(t.token)}
                      className="rounded-md border border-subtle bg-card-2 px-1.5 py-0.5 font-mono text-[10px] text-secondary hover:border-accent hover:text-accent"
                    >
                      {t.token}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-secondary">
                  Tokens are replaced on every printed card, e.g. <span className="font-mono">{"{tableTitle}"}</span> → “Table 5”.
                </p>
                <Field label="Font">
                  <Select
                    value={selected.font}
                    onChange={(font) => set({ font })}
                    options={FONT_OPTIONS.map((f) => ({ value: f.family, label: f.label }))}
                  />
                </Field>
                <Row>
                  <Field label="Weight">
                    <Select
                      value={String(selected.weight ?? 400)}
                      onChange={(v) => set({ weight: Number(v) })}
                      options={[
                        { value: "400", label: "Regular" },
                        { value: "500", label: "Medium" },
                        { value: "600", label: "Semi-bold" },
                        { value: "700", label: "Bold" },
                        { value: "800", label: "Extra-bold" },
                      ]}
                    />
                  </Field>
                  <ColorInput label="Colour" value={selected.color} onChange={(color) => set({ color })} />
                </Row>
                <Slider label="Size" value={selected.size} min={1.5} max={45} step={0.1} onChange={(size) => set({ size })} />
                <Segmented
                  value={selected.align}
                  onChange={(align) => set({ align })}
                  options={[
                    { value: "left", label: "Left" },
                    { value: "center", label: "Centre" },
                    { value: "right", label: "Right" },
                  ]}
                />
                <div className="grid grid-cols-2 gap-2">
                  <SmallButton active={selected.italic} onClick={() => set({ italic: !selected.italic })}>
                    <span className="italic">Italic</span>
                  </SmallButton>
                  <SmallButton active={selected.uppercase} onClick={() => set({ uppercase: !selected.uppercase })}>
                    UPPERCASE
                  </SmallButton>
                </div>
                <Slider label="Letter spacing" value={selected.letterSpacing ?? 0} min={0} max={0.5} step={0.01} onChange={(letterSpacing) => set({ letterSpacing })} />
                <Slider label="Line height" value={selected.lineHeight ?? 1.12} min={0.8} max={2} step={0.01} onChange={(lineHeight) => set({ lineHeight })} />
                <ColorInput label="Badge background" allowNone value={selected.bg} onChange={(bg) => set({ bg })} />
                {selected.bg && (
                  <Slider label="Badge roundness" value={selected.bgRadius ?? 1} min={0} max={1} step={0.05} onChange={(bgRadius) => set({ bgRadius })} />
                )}
                <p className="text-[10px] text-secondary">Long names shrink automatically to fit the box.</p>
              </Section>
            )}

            {selected.type === "qr" && (
              <Section title="QR code style">
                <ColorInput label="Dots" value={selected.dark} onChange={(dark) => set({ dark })} />
                <ColorInput label="Corner eyes" allowNone noneLabel="Same" value={selected.eyeColor} onChange={(eyeColor) => set({ eyeColor })} />
                <ColorInput label="QR background" allowNone noneLabel="Clear" value={selected.light === "transparent" ? "" : selected.light} onChange={(v) => set({ light: v || "transparent" })} />
                <Field label="Dot style">
                  <Segmented
                    value={selected.moduleStyle}
                    onChange={(moduleStyle) => set({ moduleStyle })}
                    options={[
                      { value: "square", label: "Square" },
                      { value: "rounded", label: "Rounded" },
                      { value: "dots", label: "Dots" },
                    ]}
                  />
                </Field>
                <Field label="Corner style">
                  <Segmented
                    value={selected.eyeStyle}
                    onChange={(eyeStyle) => set({ eyeStyle })}
                    options={[
                      { value: "square", label: "Square" },
                      { value: "rounded", label: "Rounded" },
                      { value: "circle", label: "Circle" },
                    ]}
                  />
                </Field>
                <Slider label="Inner padding" value={selected.padding ?? 0.07} min={0.02} max={0.2} step={0.005} format={(v) => `${Math.round(v * 100)}%`} onChange={(padding) => set({ padding })} />
                <Slider label="Corner radius" value={selected.radius ?? 0} min={0} max={0.25} step={0.005} format={(v) => `${Math.round(v * 100)}%`} onChange={(radius) => set({ radius })} />
                <ColorInput label="Frame" allowNone value={selected.frameColor} onChange={(frameColor) => set({ frameColor, frameWidth: frameColor && !selected.frameWidth ? 0.02 : selected.frameWidth })} />
                {selected.frameColor && (
                  <Slider label="Frame width" value={selected.frameWidth ?? 0} min={0.004} max={0.06} step={0.002} onChange={(frameWidth) => set({ frameWidth })} />
                )}
                <Toggle label="Show logo in the middle of the QR" checked={selected.centerLogo} onChange={(centerLogo) => set({ centerLogo })} />
                {selected.centerLogo && !design.logoUrl && (
                  <p className="text-[10px] text-warning">Upload a logo in the “Card” tab to show it here.</p>
                )}
                <p className="text-[10px] text-secondary">
                  Keep strong contrast between dots and background so every phone can scan it. Print a test card first.
                </p>
              </Section>
            )}

            {selected.type === "icon" && (
              <Section title="Icon">
                <div className="grid grid-cols-6 gap-1.5 text-primary">
                  {DESIGN_ICON_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      title={DESIGN_ICONS[key].label}
                      onClick={() => set({ icon: key })}
                      className={cx(
                        "flex aspect-square items-center justify-center rounded-lg border bg-card-2",
                        selected.icon === key ? "border-accent" : "border-subtle hover:border-accent/60",
                      )}
                    >
                      <IconSwatch name={key} size={18} />
                    </button>
                  ))}
                </div>
                <ColorInput label="Colour" value={selected.color} onChange={(color) => set({ color })} />
                <Slider label="Line thickness" value={selected.strokeWidth ?? 1.6} min={0.5} max={4} step={0.1} onChange={(strokeWidth) => set({ strokeWidth })} />
                <Toggle label="Filled" checked={selected.filled} onChange={(filled) => set({ filled })} />
              </Section>
            )}

            {selected.type === "shape" && (
              <Section title="Shape">
                <Field label="Type">
                  <Select
                    value={selected.shape}
                    onChange={(shape) => set({ shape })}
                    options={[
                      { value: "rect", label: "Box" },
                      { value: "pill", label: "Pill" },
                      { value: "ellipse", label: "Circle / ellipse" },
                      { value: "arch", label: "Arch" },
                      { value: "wave", label: "Wave (wavy top)" },
                      { value: "waveTop", label: "Wave (wavy bottom)" },
                      { value: "line", label: "Line" },
                    ]}
                  />
                </Field>
                {selected.shape !== "line" && (
                  <ColorInput label="Fill" allowNone value={selected.fill} onChange={(fill) => set({ fill })} />
                )}
                <ColorInput label={selected.shape === "line" ? "Line colour" : "Outline"} allowNone={selected.shape !== "line"} value={selected.stroke} onChange={(stroke) => set({ stroke })} />
                {(selected.stroke || selected.shape === "line") && (
                  <Slider label="Line width" value={selected.strokeWidth ?? 0.4} min={0.1} max={3} step={0.05} format={(v) => `${v} mm`} onChange={(strokeWidth) => set({ strokeWidth })} />
                )}
                {selected.shape === "line" && (
                  <Toggle label="Dashed" checked={selected.dashed} onChange={(dashed) => set({ dashed })} />
                )}
                {selected.shape === "rect" && (
                  <Slider label="Corner radius" value={selected.radius ?? 0} min={0} max={1} step={0.01} onChange={(radius) => set({ radius })} />
                )}
                {(selected.shape === "wave" || selected.shape === "waveTop") && (
                  <Slider label="Waves" value={selected.waves ?? 2} min={1} max={8} step={1} onChange={(waves) => set({ waves })} />
                )}
              </Section>
            )}

            {(selected.type === "logo" || selected.type === "image") && (
              <Section title={selected.type === "logo" ? "Logo" : "Image"}>
                {selected.type === "logo" ? (
                  <div className="flex flex-wrap gap-2">
                    <UploadButton
                      label={design.logoUrl ? "Replace logo" : "Upload logo"}
                      onFile={(file) => uploadInto(file, (logoUrl) => onDesignPatch({ logoUrl }))}
                    />
                    {design.logoUrl && (
                      <SmallButton danger onClick={() => onDesignPatch({ logoUrl: "" })}>
                        Remove logo
                      </SmallButton>
                    )}
                  </div>
                ) : (
                  <UploadButton label="Replace image" onFile={(file) => uploadInto(file, (src) => set({ src }))} />
                )}
                <Segmented
                  value={selected.fit === "cover" ? "cover" : "contain"}
                  onChange={(fit) => set({ fit })}
                  options={[
                    { value: "contain", label: "Fit" },
                    { value: "cover", label: "Fill" },
                  ]}
                />
                <Slider label="Rounded corners" value={selected.radius ?? 0} min={0} max={1} step={0.01} onChange={(radius) => set({ radius })} />
                {selected.type === "logo" && !design.logoUrl && (
                  <p className="text-[10px] text-secondary">The dashed “LOGO” box is only shown in the editor; it is not printed.</p>
                )}
              </Section>
            )}
          </>
        )}

        <Section title="Layers">
          <ul className="flex flex-col gap-1">
            {[...design.elements].reverse().map((el) => (
              <li key={el.id}>
                <div
                  className={cx(
                    "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs",
                    selected?.id === el.id ? "border-accent bg-accent/10" : "border-transparent hover:bg-card-2",
                  )}
                >
                  <button type="button" onClick={() => onSelect(el.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <Icon name={TYPE_ICON[el.type] ?? "box"} className="size-3.5 shrink-0 text-secondary" />
                    <span className={cx("truncate", el.hidden ? "text-secondary line-through" : "text-primary")}>
                      {elementName(el)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleHidden(el.id)}
                    className="shrink-0 text-[10px] font-semibold text-secondary hover:text-primary"
                  >
                    {el.hidden ? "Show" : "Hide"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
