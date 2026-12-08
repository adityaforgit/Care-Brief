import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/__tests__/**"],
      reporter: ["text", "html", "lcov"],
      thresholds: {
        statements: 60,
        branches: 55,
        functions: 59,
        lines: 62,
        "src/{app/api,application,domain,infrastructure,shared}/**/*.ts": {
          statements: 85,
          branches: 68,
          functions: 85,
          lines: 85,
        },
      },
    },
  },
});
