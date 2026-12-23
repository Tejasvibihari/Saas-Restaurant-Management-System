const COLORS = { veg: "#16a34a", egg: "#d97706", non_veg: "#dc2626" };
const LABELS = { veg: "Veg", egg: "Egg", non_veg: "Non-veg" };

/** The square veg / egg / non-veg mark used on Indian menus. */
export default function FoodMark({ type, className = "" }) {
  const key = COLORS[type] ? type : "veg";
  const color = COLORS[key];
  return (
    <span
      role="img"
      aria-label={LABELS[key]}
      className={`flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white ${className}`}
      style={{ borderColor: color }}
    >
      {key === "non_veg" ? (
        <span
          className="size-0 border-x-[4px] border-b-[7px] border-x-transparent"
          style={{ borderBottomColor: color }}
        />
      ) : (
        <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
      )}
    </span>
  );
}
