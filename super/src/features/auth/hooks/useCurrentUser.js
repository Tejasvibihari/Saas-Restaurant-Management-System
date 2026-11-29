/**
 * Returns the signed-in admin shown in the top bar.
 *
 * TODO: connect this to your real auth state / "me" endpoint.
 * Until then it returns a neutral placeholder so the layout renders.
 * `avatarUrl` can be any image URL; initials are used when it is empty.
 */
export default function useCurrentUser() {
  return {
    name: "Super Admin",
    email: "",
    role: "Administrator",
    avatarUrl: null,
  };
}
