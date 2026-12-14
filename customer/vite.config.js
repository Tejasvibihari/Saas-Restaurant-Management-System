import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

// Where the dev server forwards /api, /uploads and /food (BUG-001). In order:
// 1. VITE_API_PROXY_TARGET (customer/.env or the shell), e.g. http://localhost:3009
// 2. PORT from server/.env: only that one key is read, so the proxy follows the API's real port
// 3. http://localhost:3000, the server's default port
function apiProxyTarget(mode) {
  const own = loadEnv(mode, process.cwd(), "VITE_API_PROXY_TARGET");
  if (own.VITE_API_PROXY_TARGET) return own.VITE_API_PROXY_TARGET.trim().replace(/\/$/, "");
  const serverPort = Number(loadEnv(mode, "../server", "PORT").PORT);
  return `http://localhost:${Number.isInteger(serverPort) && serverPort > 0 ? serverPort : 3000}`;
}

export default defineConfig(({ mode }) => {
  const target = apiProxyTarget(mode);
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5175,
      strictPort: true,
      proxy: {
        "/api": { target, changeOrigin: true },
        "/uploads": { target, changeOrigin: true },
        "/food": { target, changeOrigin: true },
      },
    },
  };
});
