import { defineConfig } from "vitest/config";

// 纯单元测试(不依赖数据库),用于快速反馈
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.test.ts"],
  },
});
