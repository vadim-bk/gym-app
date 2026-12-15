/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      injectRegister: null,
      includeAssets: [],
      manifest: {
        name: "Тренування",
        short_name: "Тренування",
        lang: "uk",
        start_url: "/",
        display: "standalone",
        background_color: "#1c1c1e",
        theme_color: "#1c1c1e",
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}", "**/CREDITS"],
        skipWaiting: false,
        clientsClaim: false,
      },
    }),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
});