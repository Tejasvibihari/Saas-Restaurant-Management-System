import DashboardCard from "../../../components/ui/DashboardCard";

/** Card-shaped placeholders shown while plans load. */
export default function PlansSkeleton({ count = 3 }) {
  return (
    <div
      role="status"
      aria-label="Loading plans"
      className="grid gap-5 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: count }, (_, i) => (
        <DashboardCard key={i} burst={false} padding="none" className="animate-pulse">
          <div className="space-y-5 p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-11 rounded-2xl bg-card-2" />
                <div className="space-y-2">
                  <div className="h-4 w-28 rounded bg-card-2" />
                  <div className="h-3 w-20 rounded bg-card-2" />
                </div>
              </div>
              <div className="h-6 w-11 rounded-full bg-card-2" />
            </div>

            <div className="space-y-2">
              <div className="h-8 w-32 rounded bg-card-2" />
              <div className="h-3 w-40 rounded bg-card-2" />
            </div>

            <div className="space-y-2">
              <div className="h-3 w-full rounded bg-card-2" />
              <div className="h-3 w-4/5 rounded bg-card-2" />
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="h-6 w-20 rounded-full bg-card-2" />
              <div className="h-6 w-24 rounded-full bg-card-2" />
              <div className="h-6 w-28 rounded-full bg-card-2" />
            </div>
          </div>
          <div className="h-12 border-t border-subtle" />
        </DashboardCard>
      ))}
    </div>
  );
}
