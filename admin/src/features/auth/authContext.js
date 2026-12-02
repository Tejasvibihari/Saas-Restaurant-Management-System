import { createContext } from "react";

const AuthContext =
  globalThis.__ADMIN_AUTH_CONTEXT__ ??
  (globalThis.__ADMIN_AUTH_CONTEXT__ = createContext(null));

export default AuthContext;
