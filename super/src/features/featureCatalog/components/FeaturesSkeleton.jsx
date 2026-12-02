import DashboardCard from "../../../components/ui/DashboardCard";

/** Card-shaped placeholders shown while the features load. */
export default function FeaturesSkeleton({ count = 6 }) {
  return (
    <div
      role="status"
      aria-label="Loading features"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: count }, (_, i) => (
        <DashboardCard key={i} burst={false} padding="none" className="animate-pulse">
          <div className="space-y-4 p-5">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-2xl bg-card-2" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-2/3 rounded bg-card-2" />
                <div className="h-3 w-1/3 rounded bg-card-2" />
              </div>
              <div className="h-6 w-11 rounded-full bg-card-2" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-full rounded bg-card-2" />
              <div className="h-3 w-4/5 rounded bg-card-2" />
            </div>
            <div className="flex gap-2">
              <div className="h-6 w-20 rounded-full bg-card-2" />
              <div className="h-6 w-24 rounded-full bg-card-2" />
            </div>
          </div>
          <div className="h-12 border-t border-subtle" />
        </DashboardCard>
      ))}
    </div>
  );
}
