import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://www.vaidehijoshi.com",
  // three.js is one lazy chunk of about 140 KB gzipped.
  vite: { build: { chunkSizeWarningLimit: 600 } },
  devToolbar: { enabled: false },
});
