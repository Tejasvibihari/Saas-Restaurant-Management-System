import { createContext } from "react";

export const ConfirmContext =
  globalThis.__ADMIN_CONFIRM_CONTEXT__ ??
  (globalThis.__ADMIN_CONFIRM_CONTEXT__ = createContext(null));
