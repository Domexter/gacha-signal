import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// base "./" keeps every asset path relative, so the site works at
// https://<user>.github.io/<any-repo-name>/ without knowing the repo name.
// Routing is hash-based (#/game/WW), so Pages needs no rewrites.
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "favicon.ico", "apple-touch-icon-180x180.png"],
      manifest: {
        name: "Gacha Signal",
        short_name: "Signal",
        description: "Official videos and posts from the gacha games I play, in one feed.",
        theme_color: "#101010",
        background_color: "#101010",
        display: "standalone",
        start_url: "./",
        scope: "./",
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // The feed changes every 30 minutes: always try the network, fall back to the last copy offline.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith("/data/feed.json"),
            handler: "NetworkFirst",
            options: { cacheName: "feed", networkTimeoutSeconds: 6, expiration: { maxEntries: 2 } },
          },
          {
            urlPattern: ({ url }) => url.hostname === "i.ytimg.com",
            handler: "CacheFirst",
            options: { cacheName: "thumbs", cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
});
