import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Unit tests only — the pure helpers (message parsing, formatting, booking
 * rules). Nothing here touches Supabase or renders React: those are checked by
 * `npm run build` and by hand in the browser.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
  },
});
