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
      // 基线约为 语句 74.8% / 分支 65.5% / 函数 80.5% / 行 77.7%，门槛略低于基线防止回退。
      thresholds: {
        statements: 72,
        branches: 63,
        functions: 78,
        lines: 75,
      },
    },
  },
});
