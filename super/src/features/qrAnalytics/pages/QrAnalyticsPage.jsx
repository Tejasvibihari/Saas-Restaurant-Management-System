import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import NoticeCard from "../../../components/ui/NoticeCard";
import PageHeader from "../../../components/ui/PageHeader";
import Segmented from "../../../components/ui/Segmented";
import { DashboardSkeleton, KpiTile, SectionCard, TrendChart } from "../../admin/components/DashboardWidgets";
import { formatNumber, formatRelative } from "../../admin/dashboardFormat";
import { EngagementCard, HoursChart, RankedTable } from "../components/QrAnalyticsWidgets";
import useQrAnalytics from "../hooks/useQrAnalytics";

const RANGE_OPTIONS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const TREND_METRICS = [
  { value: "scans", label: "Scans", format: formatNumber },
  { value: "visitors", label: "Visitors", format: formatNumber },
];

function NameCell({ name, detail, onClick }) {
  return (
    <>
      {onClick ? (
        <button type="button" onClick={onClick} className="text-left font-medium text-primary hover:underline">
          {name}
        </button>
      ) : (
        <span className="font-medium">{name}</span>
      )}
      {detail && <p className="text-[12px] text-secondary">{detail}</p>}
    </>
  );
}

/** How often QR codes are scanned, and what customers do on the QR menu. */
export default function QrAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [searchParams, setSearchParams] = useSearchParams();
  const restaurantId = searchParams.get("restaurant") || "";
  const { data, loading, error, reload } = useQrAnalytics(days, restaurantId);

  const showAll = () => setSearchParams({});
  const restaurant = restaurantId ? data?.restaurant : null;

  const header = (
    <PageHeader
      title="QR analytics"
      description={
        restaurant
          ? `QR code scans and customer activity at ${restaurant.name}.`
          : "QR code scans and customer activity across every restaurant."
      }
      actions={
        <>
          {restaurantId && (
            <Button variant="secondary" size="sm" onClick={showAll}>
              All restaurants
            </Button>
          )}
          <Segmented label="Date range" value={days} onChange={setDays} options={RANGE_OPTIONS} />
          <Button
            variant="secondary"
            size="sm"
            onClick={reload}
            loading={loading && Boolean(data)}
            leftIcon={<Icon name="refresh" className="size-4" />}
          >
            Refresh
          </Button>
        </>
      }
    />
  );

  if (error) {
    return (
      <>
        {header}
        <NoticeCard
          tone="error"
          icon="alert"
          title="Couldn't load QR analytics"
          message={error}
          actionLabel="Try again"
          actionIcon="refresh"
          onAction={reload}
        />
      </>
    );
  }

  if (!data) {
    return (
      <>
        {header}
        <DashboardSkeleton />
      </>
    );
  }

  const { kpis } = data;
  const rangeLabel = `last ${data.range.days} days`;

  return (
    <>
      {header}
      <div className="space-y-4 sm:space-y-6" aria-busy={loading}>
        <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
          <KpiTile
            icon="qr"
            label="Scans today"
            value={formatNumber(kpis.scansToday)}
            hint={`${formatNumber(kpis.scansYesterday)} yesterday`}
          />
          <KpiTile
            icon="gauge"
            label={`Scans, ${rangeLabel}`}
            value={formatNumber(kpis.scans.current)}
            change={kpis.scans.change}
          />
          <KpiTile
            icon="users"
            label={`Unique visitors, ${rangeLabel}`}
            value={formatNumber(kpis.visitors.current)}
            change={kpis.visitors.change}
          />
          <KpiTile
            icon="check"
            label={`QR orders, ${rangeLabel}`}
            tone="success"
            value={formatNumber(kpis.orders.current)}
            change={kpis.orders.change}
          />
        </section>

        <section className="grid gap-4 sm:gap-6 xl:grid-cols-3">
          <TrendChart
            trend={data.trend}
            metrics={TREND_METRICS}
            title="Daily scans"
            totalLabel={(metric, total) =>
              metric === "visitors"
                ? `${formatNumber(kpis.visitors.current)} unique visitors in this period`
                : `${formatNumber(total)} total scans in this period`
            }
            className="xl:col-span-2"
          />
          <EngagementCard engagement={data.engagement} />
        </section>

        <section className="grid gap-4 sm:gap-6 xl:grid-cols-3">
          {!restaurantId && (
            <SectionCard
              className="xl:col-span-2"
              title="Restaurants by scans"
              description="Select a restaurant to see only its numbers"
            >
              <RankedTable
                empty="No QR codes were scanned in this period yet."
                rows={data.restaurants}
                columns={[
                  {
                    label: "Restaurant",
                    render: (r) => (
                      <NameCell
                        name={r.name}
                        detail={r.city}
                        onClick={() => setSearchParams({ restaurant: r.id })}
                      />
                    ),
                  },
                  { label: "Scans", render: (r) => formatNumber(r.scans) },
                  { label: "Visitors", render: (r) => formatNumber(r.visitors) },
                  { label: "Orders", render: (r) => formatNumber(r.orders) },
                  { label: "Last activity", render: (r) => formatRelative(r.lastActivityAt) },
                ]}
              />
            </SectionCard>
          )}
          <HoursChart hours={data.hours} />
          <SectionCard title="Most scanned QR codes" description={`Tables and takeaway counters, ${rangeLabel}`}>
            <RankedTable
              empty="No scans in this period yet."
              rows={data.topTables}
              columns={[
                {
                  label: "QR code",
                  render: (t) => (
                    <NameCell
                      name={t.orderType === "takeaway" ? "Takeaway" : `Table ${t.tableNumber}`}
                      detail={[!restaurantId && t.restaurant, t.branch].filter(Boolean).join(" · ")}
                    />
                  ),
                },
                { label: "Scans", render: (t) => formatNumber(t.scans) },
              ]}
            />
          </SectionCard>
          <SectionCard
            className={restaurantId ? "" : "xl:col-span-2"}
            title="Most popular dishes"
            description={`Opened or added to cart, ${rangeLabel}`}
          >
            <RankedTable
              empty="No dishes opened in this period yet."
              rows={data.topDishes}
              columns={[
                {
                  label: "Dish",
                  render: (d) => <NameCell name={d.name} detail={!restaurantId && d.restaurant} />,
                },
                { label: "Opened", render: (d) => formatNumber(d.views) },
                { label: "Added", render: (d) => formatNumber(d.adds) },
              ]}
            />
          </SectionCard>
        </section>
      </div>
    </>
  );
}
