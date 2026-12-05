import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev: proxy /api tới gateway (Nginx) để tránh CORS. Đổi bằng VITE_DEV_PROXY_TARGET.
const target = process.env.VITE_DEV_PROXY_TARGET ?? "http://localhost:80";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": { target, changeOrigin: true } } },
});
