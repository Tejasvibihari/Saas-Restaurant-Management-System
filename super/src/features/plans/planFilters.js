/** Filter state + matching for the plans page. */

export const DEFAULT_FILTERS = { search: "", status: "all", visibility: "all" };

export function filtersAreDefault(filters) {
  return Object.keys(DEFAULT_FILTERS).every((key) => filters[key] === DEFAULT_FILTERS[key]);
}

/** Matches search against plan name, slug, description, and attached feature names/keys. */
export function matchesFilters(plan, filters) {
  if (filters.status === "active" && !plan.isActive) return false;
  if (filters.status === "inactive" && plan.isActive) return false;
  if (filters.visibility === "public" && !plan.isPublic) return false;
  if (filters.visibility === "private" && plan.isPublic) return false;

  const needle = filters.search.trim().toLowerCase();
  if (!needle) return true;

  if (
    [plan.name, plan.slug, plan.description].some((text) =>
      (text ?? "").toLowerCase().includes(needle),
    )
  ) {
    return true;
  }

  return (plan.features ?? []).some((entry) => {
    const feat = entry.feature;
    if (!feat || typeof feat === "string") return false;
    return (
      (feat.name ?? "").toLowerCase().includes(needle) ||
      (feat.key ?? "").toLowerCase().includes(needle)
    );
  });
}
