import { defineConfig } from "vitest/config";

// Keep separate from vite.config.ts (which sets root to src/presentation/web/client)
// so Vitest discovers tests from the repository root.
export default defineConfig({
  test: {
    exclude: ["**/node_modules/**", "**/dist/**", "tests/integration/postgres/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/data/postgres/**"],
    },
  },
});
