import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    restoreMocks: true,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "text"],
      // 基线约为 语句 73.8% / 分支 64.5% / 函数 76.1% / 行 76.6%，门槛略低于基线防止回退。
      thresholds: {
        statements: 70,
        branches: 62,
        functions: 74,
        lines: 74,
      },
    },
  },
});
