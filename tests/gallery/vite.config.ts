/**
 * Serves or builds the gallery for axe and screenshots. It is not part of the extension.
 *   pnpm exec vite tests/gallery          on http://127.0.0.1:5199
 *   pnpm exec vite build tests/gallery    into .output/gallery
 */
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const fromRoot = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

export default defineConfig({
  base: "./",
  plugins: [tailwindcss()],
  resolve: { alias: { "@": fromRoot("src") } },
  build: { outDir: fromRoot(".output/gallery"), emptyOutDir: true },
  server: { host: "127.0.0.1", port: 5199, strictPort: true },
});
