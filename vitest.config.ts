import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit and route-handler tests. Browser tests live in e2e/ and run under
// Playwright (`pnpm run test:e2e`), so they are excluded here.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
