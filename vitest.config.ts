import { defineConfig } from "vitest/config";

// Keep separate from vite.config.ts (which sets root to src/presentation/web/client)
// so Vitest discovers tests from the repository root.
export default defineConfig({});
