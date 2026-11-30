/**
 * Resolves the post-auth destination from `location.state.from`, ensuring it is
 * a safe relative path and never loops back onto /login or /signup.
 */
export function resolveRedirectPath(location) {
  const from = location?.state?.from;
  if (!from || typeof from.pathname !== "string") return "/";

  const target = `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`;
  if (!target.startsWith("/") || target.startsWith("//")) return "/";
  if (target.startsWith("/login") || target.startsWith("/signup")) return "/";
  return target;
}
