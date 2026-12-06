import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/integration/postgres/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
