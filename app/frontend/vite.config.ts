import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:9302",
        changeOrigin: true,
      },
      "/admin/ws": {
        target: "http://localhost:9302",
        ws: true,
        changeOrigin: true,
      },
      "/agent/ws": {
        target: "http://localhost:9302",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
