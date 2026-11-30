import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import PageHeader from "../../../components/ui/PageHeader";

/**
 * Temporary page for sections that are not built yet.
 * Replace it per route in App.jsx (PAGE_ELEMENTS) when the real page exists.
 */
export default function PagePlaceholder({ item }) {
  return (
    <>
      <PageHeader title={item.label} description={item.description} />

      <DashboardCard padding="lg" className="flex flex-col items-center gap-3 py-16 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl border border-subtle bg-card-2 text-accent">
          <Icon name={item.icon} className="size-6" />
        </div>
        <h2 className="text-lg font-semibold text-primary">Coming soon</h2>
        <p className="max-w-sm text-sm text-secondary">
          {item.label} will appear here. This section is already wired into the navigation.
        </p>
      </DashboardCard>
    </>
  );
}
