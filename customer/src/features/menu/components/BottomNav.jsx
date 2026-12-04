import Icon from "../../../components/ui/Icon";

export default function BottomNav({
  activeTab,
  onChangeTab,
  dealsCount = 0,
  hasActiveOrder = false,
}) {
  const tabs = [
    { id: "menu", label: "Menu", icon: "utensils" },
    { id: "deals", label: "Deals & Offers", icon: "tag", badge: dealsCount },
    ...(hasActiveOrder ? [{ id: "order", label: "My Order", icon: "check" }] : []),
  ];

  return (
    <nav
      aria-label="Customer menu navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 px-4 py-2.5 shadow-lg backdrop-blur-md"
      style={{
        backgroundColor: "var(--cust-surface)",
        color: "var(--cust-text)",
      }}
    >
      <div
        className={`mx-auto grid max-w-xl gap-2 ${
          tabs.length === 3 ? "grid-cols-3" : "grid-cols-2"
        }`}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              style={
                active
                  ? { backgroundColor: "var(--cust-primary)", color: "#ffffff" }
                  : undefined
              }
              className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold transition-all ${
                active ? "shadow-sm" : "opacity-75 hover:bg-black/5"
              }`}
            >
              <Icon name={tab.icon} className="size-4" />
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white"
                  style={{
                    backgroundColor: active
                      ? "var(--cust-secondary)"
                      : "var(--cust-primary)",
                  }}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
