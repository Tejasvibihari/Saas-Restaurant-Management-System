const ROUTE_PERMISSIONS = {
  "/": null, // Dashboard visible to all signed-in roles
  "/orders": ["orders.view", "orders.create", "orders.update_status", "kitchen.kds"],
  "/take-order": ["orders.create"],
  "/printer": ["orders.view", "orders.create", "orders.update_status", "kitchen.kds"],
  "/table-status": ["tables.manage", "orders.view", "orders.create"],
  "/tables": ["tables.manage", "orders.view", "orders.create"],
  "/menu": ["menu.view", "menu.availability"],
  "/inventory": ["inventory.view", "inventory.update"],
  "/inventory-dashboard": ["inventory.view", "inventory.update"],
  "/staff": ["staff.view", "staff.manage"],
  "/customers": "__manager_or_owner__",
  "/coupons": "__manager_or_owner__",
  "/branch-settings": "__manager_or_owner__",
  "/branch-theme": "__manager_or_owner__",
  "/reports": "__manager_or_owner__",
  "/support": "__manager_or_owner__",
  "/settings": "__owner_only__",
};

export function canAccessPath(user, pathname) {
  if (!user) return false;
  const userType = user.userType || (user.role === "admin" ? "admin" : "staff");
  if (userType === "admin") return true;

  const matchedKey = Object.keys(ROUTE_PERMISSIONS).find((key) =>
    key === "/" ? pathname === "/" : pathname === key || pathname.startsWith(`${key}/`),
  );

  if (!matchedKey) return true;
  const rule = ROUTE_PERMISSIONS[matchedKey];

  if (rule === null) return true;
  if (rule === "__owner_only__") return false;
  if (rule === "__manager_or_owner__") return userType === "branch_manager";

  if (userType === "branch_manager") return true;

  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return rule.some((p) => perms.includes(p));
}
