import DashboardCard from "../../../components/ui/DashboardCard";
import { GRID } from "./bentoLayout";

const TILES = [
  "md:col-span-6 xl:col-span-8 xl:row-span-2 h-96",
  "md:col-span-3 xl:col-span-4 h-52",
  "md:col-span-3 xl:col-span-4 h-52",
  "md:col-span-6 xl:col-span-7 h-64",
  "md:col-span-3 xl:col-span-5 h-64",
  "md:col-span-3 xl:col-span-4 h-48",
  "md:col-span-3 xl:col-span-4 h-48",
  "md:col-span-3 xl:col-span-4 h-48",
];

/** Bento-shaped placeholder shown while the settings load. */
export default function SettingsSkeleton() {
  return (
    <div className={GRID} role="status" aria-label="Loading settings">
      {TILES.map((cls, i) => (
        <DashboardCard key={i} burst={false} padding="md" className={`${cls} animate-pulse`}>
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-xl bg-card-2" />
            <div className="space-y-2">
              <div className="h-3.5 w-28 rounded bg-card-2" />
              <div className="h-3 w-44 rounded bg-card-2" />
            </div>
          </div>
          <div className="mt-6 space-y-3">
            <div className="h-11 rounded-xl bg-card-2" />
            <div className="h-11 rounded-xl bg-card-2" />
          </div>
        </DashboardCard>
      ))}
    </div>
  );
}
