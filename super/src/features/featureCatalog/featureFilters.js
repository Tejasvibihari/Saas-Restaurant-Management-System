/** Filter state + matching for the features page (no UI here). */

export const DEFAULT_FILTERS = { search: "", category: "all", type: "all", status: "all" };

export function filtersAreDefault(filters) {
  return Object.keys(DEFAULT_FILTERS).every((key) => filters[key] === DEFAULT_FILTERS[key]);
}

/** Does `feature` pass the filters? Search matches name, key and description. */
export function matchesFilters(feature, filters) {
  if (filters.category !== "all" && feature.category !== filters.category) return false;
  if (filters.type !== "all" && feature.valueType !== filters.type) return false;
  if (filters.status === "active" && !feature.isActive) return false;
  if (filters.status === "inactive" && feature.isActive) return false;

  const needle = filters.search.trim().toLowerCase();
  if (!needle) return true;
  return [feature.name, feature.key, feature.description].some((text) =>
    (text ?? "").toLowerCase().includes(needle),
  );
}
