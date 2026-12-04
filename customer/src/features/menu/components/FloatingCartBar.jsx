export default function FloatingCartBar({ count, total, onOpenCart }) {
  if (!count) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-35 flex justify-center px-4">
      <button
        type="button"
        onClick={onOpenCart}
        style={{ backgroundColor: "var(--cust-secondary)", color: "#ffffff" }}
        className="pointer-events-auto flex w-full max-w-md items-center justify-between rounded-2xl px-4 py-3 text-xs font-bold shadow-xl transition-transform active:scale-[0.99]"
      >
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-black/20 px-2.5 py-0.5 text-[11px]">
            {count} {count === 1 ? "item" : "items"}
          </span>
          <span>₹{total}</span>
        </div>
        <span>View Cart &amp; Order →</span>
      </button>
    </div>
  );
}
