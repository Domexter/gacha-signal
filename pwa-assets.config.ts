// Generates the PWA / home-screen icons from public/icon.svg: `npm run icons`.
import { defineConfig, minimal2023Preset as preset } from "@vite-pwa/assets-generator/config";

const dark = { background: "#101010" };

export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    ...preset,
    // The logo already has its own dark square; keep padded icons dark too instead of white.
    maskable: { ...preset.maskable, resizeOptions: dark },
    apple: { ...preset.apple, resizeOptions: dark },
  },
  images: ["public/icon.svg"],
});
