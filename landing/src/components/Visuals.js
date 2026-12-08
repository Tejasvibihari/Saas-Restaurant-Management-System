import { site } from "@/config/site";

const inr = (n) => "₹" + n.toLocaleString("en-IN");

/* ───────────────────────── Hero: live orders board + kitchen ticket ───────────────────────── */

const columns = [
  {
    title: "New",
    count: 2,
    orders: [
      { no: "T7-0142", where: "Table 7", items: "Paneer butter masala, Butter naan ×3, Jeera rice", total: 640, age: "now", fresh: true },
      { no: "TK-0141", where: "Takeaway · Ravi", items: "Litti chokha ×2, Sattu sharbat", total: 280, age: "2 min" },
    ],
  },
  {
    title: "Preparing",
    count: 3,
    orders: [
      { no: "T2-0139", where: "Table 2", items: "Chicken biryani, Raita, Gulab jamun ×2", total: 520, age: "8 min" },
      { no: "T5-0138", where: "Table 5", items: "Masala dosa ×2, Filter coffee ×2", total: 360, age: "11 min" },
    ],
  },
  {
    title: "Ready",
    count: 1,
    orders: [{ no: "T1-0136", where: "Table 1", items: "Dal makhani, Tandoori roti ×4", total: 410, age: "16 min" }],
  },
];

function OrderCard({ o }) {
  return (
    <div className={`rounded-[8px] border bg-card p-3 ${o.fresh ? "border-leaf/40" : "border-line"}`}>
      <div className="flex items-center justify-between font-mono text-[11px] text-ink-3">
        <span className={o.fresh ? "text-leaf" : ""}>#{o.no}</span>
        <span>{o.age}</span>
      </div>
      <p className="mt-2 text-[13px] font-medium leading-4 text-ink">{o.where}</p>
      <p className="mt-1 line-clamp-2 text-[12px] leading-4 text-ink-2">{o.items}</p>
      <p className="mt-2 text-[13px] font-medium tabular-nums text-ink">{inr(o.total)}</p>
    </div>
  );
}

export function HeroPreview() {
  return (
    <div className="relative">
      <div className="overflow-hidden rounded-[16px] border border-line-strong bg-raised shadow-[0_8px_24px_rgba(31,27,22,0.08)]">
        <div className="flex h-11 items-center justify-between border-b border-line bg-card px-4">
          <div className="flex items-center gap-2 text-[13px]">
            <span className="font-medium text-ink">Live orders</span>
            <span className="hidden text-ink-3 sm:inline">Bihari Dhaba · Boring Road</span>
          </div>
          <span className="font-mono text-[11px] text-ink-3">{inr(18640)}<span className="hidden sm:inline"> today</span></span>
        </div>

        <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3">
          {columns.map((col, i) => (
            <div key={col.title} className={i === 2 ? "hidden sm:block" : ""}>
              <div className="flex items-center justify-between px-1 pb-2 text-[12px]">
                <span className="font-medium text-ink-2">{col.title}</span>
                <span className="font-mono text-ink-3">{col.count}</span>
              </div>
              <div className="grid gap-2">
                {col.orders.map((o) => (
                  <OrderCard key={o.no} o={o} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <KitchenTicket className="absolute -bottom-28 -right-4 hidden w-[200px] rotate-[3deg] lg:block xl:-right-10" />
    </div>
  );
}

export function KitchenTicket({ className = "" }) {
  const lines = [
    ["1", "Paneer butter masala", "Less spicy"],
    ["3", "Butter naan", ""],
    ["1", "Jeera rice", ""],
  ];
  return (
    <div className={`drop-shadow-[0_10px_16px_rgba(31,27,22,0.14)] ${className}`} aria-hidden="true">
      <div className="ticket-edge-bottom bg-receipt px-4 pb-6 pt-4 font-mono text-[11px] leading-4 text-ink">
        <div className="text-center">
          <p className="font-medium">Kitchen order ticket</p>
          <p className="text-ink-3">#T7-0142 · 8:42 pm</p>
        </div>
        <div className="ticket-rule my-3" />
        <p className="flex justify-between">
          <span>Table 7</span>
          <span>Dine-in</span>
        </p>
        <div className="ticket-rule my-3" />
        <ul className="grid gap-2">
          {lines.map(([q, n, note]) => (
            <li key={n}>
              <span className="inline-block w-5">{q}×</span>
              {n}
              {note && <span className="block pl-5 text-ink-3">{note}</span>}
            </li>
          ))}
        </ul>
        <div className="ticket-rule my-3" />
        <p className="text-center text-ink-3">via QR menu</p>
      </div>
    </div>
  );
}

/* ───────────────────────── QR table tent ───────────────────────── */

function qrCells(size = 25, seed = 7) {
  let s = seed;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const finder = (x, y) => {
    for (const [fx, fy] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
      const dx = x - fx, dy = y - fy;
      if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) {
        const edge = dx === 0 || dx === 6 || dy === 0 || dy === 6;
        const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        return edge || core ? 1 : 0;
      }
      if (dx >= -1 && dx <= 7 && dy >= -1 && dy <= 7) return 0;
    }
    return null;
  };
  const cells = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const f = finder(x, y);
      if (f === 1 || (f === null && rand() > 0.52)) cells.push([x, y]);
    }
  return { cells, size };
}

export function QrTent() {
  const { cells, size } = qrCells();
  return (
    <div className="relative mx-auto w-full max-w-[340px]">
      <div className="rounded-[16px] border border-line-strong bg-card p-6 shadow-[0_8px_24px_rgba(31,27,22,0.06)]">
        <div className="flex items-baseline justify-between">
          <p className="text-[13px] text-ink-2">Bihari Dhaba</p>
          <p className="font-mono text-[12px] text-ink-3">Boring Road</p>
        </div>
        <p className="mt-6 text-[40px] font-medium leading-none tracking-[-0.02em] tabular-nums">Table 7</p>
        <p className="mt-2 text-[14px] text-ink-2">Scan to see the menu and order</p>
        <div className="mt-6 rounded-[10px] border border-line bg-white p-4">
          <svg viewBox={`-1 -1 ${size + 2} ${size + 2}`} className="block w-full" role="img" aria-label="QR code for table 7">
            {cells.map(([x, y]) => (
              <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill="var(--ink)" />
            ))}
          </svg>
        </div>
        <p className="mt-4 text-center font-mono text-[11px] text-ink-3">No app to install · pay at the counter or online</p>
      </div>
    </div>
  );
}

/* ───────────────────────── Dish cost card ───────────────────────── */

const recipe = [
  { item: "Paneer", qty: "150 g", cost: 54 },
  { item: "Butter", qty: "20 g", cost: 11 },
  { item: "Tomato gravy", qty: "180 ml", cost: 14 },
  { item: "Fresh cream", qty: "15 ml", cost: 5 },
];

const stock = [
  { item: "Paneer", left: "1.2 kg", pct: 12, low: true },
  { item: "Basmati rice", left: "18 kg", pct: 64 },
  { item: "Butter", left: "3.5 kg", pct: 41 },
];

export function DishCost() {
  const cost = recipe.reduce((a, r) => a + r.cost, 0);
  const price = 260;
  const margin = Math.round(((price - cost) / price) * 100);

  return (
    <div className="mx-auto grid w-full max-w-[440px] gap-3">
      <div className="rounded-[16px] border border-line-strong bg-card p-5 shadow-[0_8px_24px_rgba(31,27,22,0.06)]">
        <div className="flex items-baseline justify-between">
          <p className="text-[15px] font-medium">Paneer butter masala</p>
          <p className="text-[14px] tabular-nums text-ink-2">Sells at {inr(price)}</p>
        </div>
        <ul className="mt-4 grid gap-2">
          {recipe.map((r) => (
            <li key={r.item} className="grid grid-cols-[1fr_auto_56px] items-baseline gap-3 text-[13px]">
              <span className="text-ink-2">{r.item}</span>
              <span className="font-mono text-[12px] text-ink-3">{r.qty}</span>
              <span className="text-right tabular-nums text-ink">{inr(r.cost)}</span>
            </li>
          ))}
        </ul>
        <div className="ticket-rule my-4" />
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[12px] text-ink-3">Cost per plate</p>
            <p className="mt-1 text-[28px] font-medium leading-none tabular-nums">{inr(cost)}</p>
          </div>
          <div className="text-right">
            <p className="text-[12px] text-ink-3">Margin</p>
            <p className="mt-1 text-[28px] font-medium leading-none tabular-nums text-leaf">{margin}%</p>
          </div>
        </div>
      </div>

      <div className="rounded-[16px] border border-line bg-card p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-[13px] font-medium">Stock after tonight</p>
          <p className="font-mono text-[11px] text-ink-3">auto-deducted from 38 orders</p>
        </div>
        <ul className="mt-4 grid gap-3">
          {stock.map((s) => (
            <li key={s.item} className="grid grid-cols-[96px_1fr_56px] items-center gap-3 text-[13px]">
              <span className="text-ink-2">{s.item}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-raised">
                <span className={`block h-full rounded-full ${s.low ? "bg-chili" : "bg-ink/30"}`} style={{ width: `${s.pct}%` }} />
              </span>
              <span className={`text-right tabular-nums ${s.low ? "text-chili" : "text-ink"}`}>{s.left}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ───────────────────────── Phone with admin alerts ───────────────────────── */

const alerts = [
  { title: "New order · Table 4", body: "Chicken biryani ×2, Raita", meta: "now", amount: 640 },
  { title: "Low stock · Paneer", body: "1.2 kg left, below the 2 kg alert", meta: "12 min" },
  { title: "Order ready · TK-0141", body: "Takeaway for Ravi", meta: "18 min", amount: 280 },
  { title: "Daily summary · Monday", body: "126 orders across 2 branches", meta: "11:30 pm", amount: 48210 },
];

export function PhoneAlerts() {
  return (
    <div className="mx-auto w-[280px] rounded-[40px] border border-night-line bg-night-card p-3 shadow-[0_24px_48px_rgba(0,0,0,0.35)]">
      <div className="overflow-hidden rounded-[30px] bg-night">
        <div className="flex items-center justify-between px-6 pb-2 pt-4 font-mono text-[11px] text-night-ink-2">
          <span>9:41</span>
          <span className="h-1.5 w-14 rounded-full bg-night-raised" />
          <span>4G</span>
        </div>
        <div className="px-4 pb-6 pt-4">
          <p className="text-[12px] text-night-ink-2">{site.name} admin</p>
          <p className="mt-1 text-[20px] font-medium text-night-ink">Today</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[28px] font-medium leading-none tabular-nums text-night-ink">{inr(48210)}</span>
            <span className="text-[12px] text-[#4cc38a]">+12% vs last Monday</span>
          </div>
          <ul className="mt-6 grid gap-2">
            {alerts.map((a) => (
              <li key={a.title} className="rounded-[14px] border border-night-line bg-night-card p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] font-medium text-night-ink">{a.title}</span>
                  <span className="shrink-0 font-mono text-[11px] text-night-ink-2">{a.meta}</span>
                </div>
                <p className="mt-1 text-[12px] leading-4 text-night-ink-2">{a.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
