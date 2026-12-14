import { useMemo } from "react";
import ConfirmProvider from "./components/ui/ConfirmProvider";
import AuthContext from "./features/auth/authContext";
import { setActingAdminId } from "./lib/apiClient";

/**
 * Hosts the owner's admin screens inside the super panel: points their API
 * client at the selected restaurant and gives them an owner-level session,
 * so every owner-only control (create / edit / delete / AI) is shown.
 */
export default function OwnerPanelProvider({ adminId, owner, children }) {
  // Set during render so the children's first fetch already targets this owner.
  setActingAdminId(adminId);

  const auth = useMemo(
    () => ({
      user: { ...owner, id: adminId, role: "admin", userType: "admin", permissions: ["*"] },
      isAuthenticated: true,
      status: "authenticated",
    }),
    [adminId, owner],
  );

  return (
    <AuthContext.Provider value={auth}>
      <ConfirmProvider>{children}</ConfirmProvider>
    </AuthContext.Provider>
  );
}
