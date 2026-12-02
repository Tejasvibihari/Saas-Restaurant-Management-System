import { Link } from "react-router-dom";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import PageHeader from "../../../components/ui/PageHeader";
import { NAV_ITEMS } from "../../../config/navigation";

const QUICK_LINKS = NAV_ITEMS.filter(
  (item) => item.to !== "/dashboard" && item.to !== "/settings",
);

/** Landing page of the admin panel: quick access to every section. */
export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Everything you manage on the platform, in one place."
      />

      <section aria-label="Quick access">
        <ul className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
          {QUICK_LINKS.map((item) => (
            <li key={item.to}>
              <DashboardCard
                as={Link}
                to={item.to}
                interactive
                className="group flex h-full flex-col gap-4"
              >
                <div className="flex size-11 items-center justify-center rounded-xl border border-subtle bg-card-2 text-accent">
                  <Icon name={item.icon} className="size-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-primary">{item.label}</h2>
                  <p className="text-[13px] leading-relaxed text-secondary">
                    {item.description}
                  </p>
                </div>
                <span className="mt-auto flex items-center gap-1.5 pt-1 text-[13px] font-medium text-secondary transition-colors duration-150 group-hover:text-primary">
                  Open
                  <Icon
                    name="arrowRight"
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  />
                </span>
              </DashboardCard>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
