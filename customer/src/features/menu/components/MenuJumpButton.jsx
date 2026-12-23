import { useEffect, useState } from "react";
import Icon from "../../../components/ui/Icon";

/**
 * Floating "Menu" button. Opens a card listing every category with its dish
 * count; tapping one scrolls the menu there. The button turns into "Close"
 * while the list is open.
 */
export default function MenuJumpButton({ sections, activeKey, onJump, raised = false }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (sections.length < 2) return null;

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/45"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <div
        className={`fixed inset-x-0 z-50 flex flex-col items-end gap-3 px-4 transition-[bottom] duration-200 ${
          raised ? "bottom-[9.5rem]" : "bottom-24"
        }`}
        style={{ pointerEvents: "none" }}
      >
        {open && (
          <div
            role="dialog"
            aria-label="Menu categories"
            className="w-full max-w-sm overflow-hidden rounded-3xl shadow-2xl"
            style={{ backgroundColor: "var(--cust-surface)", pointerEvents: "auto" }}
          >
            <ul className="max-h-[55vh] overflow-y-auto py-3">
              {sections.map((s) => {
                const active = s.key === activeKey;
                return (
                  <li key={s.key}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onJump(s.key);
                      }}
                      className={`flex w-full items-start justify-between gap-4 px-6 py-3 text-left text-[15px] ${
                        active ? "font-bold" : "opacity-85"
                      }`}
                      style={active ? { color: "var(--cust-primary)" } : undefined}
                    >
                      <span className="min-w-0">{s.label}</span>
                      <span className="shrink-0 tabular-nums">{s.count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex items-center gap-2 rounded-2xl bg-neutral-900 px-5 py-3 text-sm font-semibold text-white shadow-xl shadow-black/25 transition-transform active:scale-95"
          style={{ pointerEvents: "auto" }}
        >
          <Icon name={open ? "close" : "utensils"} className="size-4" />
          {open ? "Close" : "Menu"}
        </button>
      </div>
    </>
  );
}
