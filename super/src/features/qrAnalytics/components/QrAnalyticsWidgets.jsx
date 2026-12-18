import { formatNumber } from "../../admin/dashboardFormat";
import { EmptyRow, SectionCard } from "../../admin/components/DashboardWidgets";

const ENGAGEMENT_LABELS = {
  scan: "Scanned the QR code",
  dish_view: "Opened a dish",
  add_to_cart: "Added to cart",
  order_placed: "Placed an order",
};

/** Share of scanning visitors who went on to each action. */
export function EngagementCard({ engagement }) {
  const visitors = engagement.find((row) => row.type === "scan")?.visitors ?? 0;

  return (
    <SectionCard title="What visitors did" description="Unique visitors, as a share of those who scanned">
      {engagement.every((row) => row.visitors === 0) ? (
        <EmptyRow>No visitors in this period yet.</EmptyRow>
      ) : (
        <ul className="space-y-4">
          {engagement.map((row) => {
            // Someone who scanned before this period can still act in it.
            const share = visitors ? Math.min(100, Math.round((row.visitors / visitors) * 100)) : 0;
            return (
              <li key={row.type}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                  <span className="text-primary">{ENGAGEMENT_LABELS[row.type] ?? row.type}</span>
                  <span className="text-secondary tabular-nums">
                    <span className="font-medium text-primary">{formatNumber(row.visitors)}</span>
                    {visitors > 0 && ` · ${share}%`}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-card-2">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${share}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

function formatHour(hour) {
  return `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
}

/** Scans per hour of the day, added up over the whole period. */
export function HoursChart({ hours }) {
  const max = Math.max(...hours.map((h) => h.scans));
  const busiest = hours.find((h) => h.scans === max);

  return (
    <SectionCard
      title="Busiest hours"
      description={max ? `Most scans between ${formatHour(busiest.hour)} and ${formatHour((busiest.hour + 1) % 24)}` : "Scans by hour of the day"}
    >
      {max === 0 ? (
        <EmptyRow>No scans in this period yet.</EmptyRow>
      ) : (
        <>
          <ul className="flex h-40 items-end gap-0.5" aria-label="Scans by hour of the day">
            {hours.map((h) => {
              const label = `${formatHour(h.hour)}: ${formatNumber(h.scans)} scans`;
              return (
                <li key={h.hour} className="group flex h-full flex-1 items-end" title={label}>
                  <span className="sr-only">{label}</span>
                  <span
                    aria-hidden="true"
                    className="w-full rounded-t bg-accent/70 transition-colors group-hover:bg-accent"
                    style={{ height: `${h.scans ? Math.max(3, (h.scans / max) * 100) : 0}%` }}
                  />
                </li>
              );
            })}
          </ul>
          <div aria-hidden="true" className="mt-2 grid grid-cols-4 border-t border-subtle pt-2 text-[11px] text-secondary">
            {[0, 6, 12, 18].map((hour) => (
              <span key={hour}>{formatHour(hour)}</span>
            ))}
          </div>
        </>
      )}
    </SectionCard>
  );
}

/** Simple ranked table. The first column is text, the others are numbers. */
export function RankedTable({ columns, rows, empty }) {
  if (rows.length === 0) return <EmptyRow>{empty}</EmptyRow>;
  return (
    <div className="-mx-2 overflow-x-auto">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="text-[12px] text-secondary">
            {columns.map((column, i) => (
              <th key={column.label} scope="col" className={`px-2 pb-2 font-medium ${i ? "text-right" : ""}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-subtle">
              {columns.map((column, i) => (
                <td
                  key={column.label}
                  className={`px-2 py-2.5 text-primary ${i ? "whitespace-nowrap text-right tabular-nums" : ""}`}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
