import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Icon from "../../../components/ui/Icon";
import NoticeCard from "../../../components/ui/NoticeCard";
import Segmented from "../../../components/ui/Segmented";
import StatusBadge from "../../../components/ui/StatusBadge";
import apiMessage from "../../../lib/apiMessage";
import axiosClient from "../../../lib/axiosClient";
import OwnerPanelProvider from "../../../ownerPanel/OwnerPanelProvider";
import MenuPage from "../../../ownerPanel/features/menu/pages/MenuPage";
import SettingsPage from "../../../ownerPanel/features/settings/pages/SettingsPage";
import BranchThemePage from "../../../ownerPanel/features/tables/pages/BranchThemePage";
import TablesPage from "../../../ownerPanel/features/tables/pages/TablesPage";

const TABS = [
  { value: "menu", label: "Menu" },
  { value: "tables", label: "Tables & QR" },
  { value: "branch", label: "Branch settings" },
  { value: "settings", label: "Restaurant settings" },
];

/**
 * Super admin sets up a restaurant on the owner's behalf using the owner's
 * own admin screens (menu with AI import, tables, QR studio, branch theme, settings).
 */
export default function RestaurantSetupPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.value === params.get("tab")) ? params.get("tab") : "menu";

  const [owner, setOwner] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const { data } = await axiosClient.get(`/api/v1/super-admin/users/${id}`);
      setOwner(data.user);
      setStatus("ready");
    } catch (err) {
      setError(apiMessage(err, "Couldn't load this restaurant."));
      setStatus("error");
    }
  }, [id]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch when the restaurant changes
    load();
  }, [load]);

  // Keeps the banner in step when the restaurant is renamed in settings.
  const handleRestaurantChange = useCallback((restaurant) => {
    setOwner((prev) => (prev ? { ...prev, restaurant } : prev));
  }, []);

  const ownerInfo = useMemo(
    () =>
      owner
        ? {
            name: owner.name,
            email: owner.email,
            phone: owner.phone,
            restaurantName: owner.restaurant?.name || owner.restaurantName || "",
          }
        : null,
    [owner],
  );

  const backLink = (
    <Link
      to={`/restaurants/${id}`}
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-secondary transition-colors hover:text-primary"
    >
      <Icon name="arrowRight" className="size-4 rotate-180" />
      Restaurant overview
    </Link>
  );

  if (status === "loading") {
    return (
      <>
        {backLink}
        <div className="mb-6 h-16 animate-pulse rounded-card bg-card" />
        <div className="h-72 animate-pulse rounded-card bg-card" />
      </>
    );
  }

  if (status === "error" || !ownerInfo) {
    return (
      <>
        {backLink}
        <NoticeCard tone="error" icon="alert" title="Couldn't load this restaurant" message={error} actionLabel="Try again" actionIcon="refresh" onAction={load} />
      </>
    );
  }

  const label = ownerInfo.restaurantName || ownerInfo.name || ownerInfo.email || ownerInfo.phone;

  return (
    <>
      {backLink}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-warning/30 bg-warning/10 px-4 py-3">
        <p className="text-[13px] text-primary">
          <StatusBadge variant="warning">Acting as owner</StatusBadge>{" "}
          You are editing <span className="font-semibold">{label}</span>. Changes go live for the owner and customers immediately and are recorded in the audit log.
        </p>
        <Segmented
          label="Section"
          value={tab}
          onChange={(v) => setParams(v === "menu" ? {} : { tab: v }, { replace: true })}
          options={TABS}
        />
      </div>

      <OwnerPanelProvider adminId={id} owner={ownerInfo}>
        {tab === "menu" && <MenuPage key={`menu-${id}`} />}
        {tab === "tables" && <TablesPage key={`tables-${id}`} />}
        {tab === "branch" && <BranchThemePage key={`branch-${id}`} />}
        {tab === "settings" && (
          <SettingsPage key={`settings-${id}`} onRestaurantChange={handleRestaurantChange} />
        )}
      </OwnerPanelProvider>
    </>
  );
}
