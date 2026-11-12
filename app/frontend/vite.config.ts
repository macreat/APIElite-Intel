import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Three.js ships as its own lazy chunk (~590 kB, ~150 kB gzipped) loaded only by the home hero.
    chunkSizeWarningLimit: 650,
  },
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
