import { defineConfig } from "vitest/config";

// 默认配置:单元 + 集成测试。集成测试连接 TEST_DATABASE_URL(需先 docker compose up)。
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.test.ts", "tests/integration/**/*.test.ts"],
    setupFiles: ["tests/setup/test-env.ts"],
    globalSetup: ["tests/setup/global-setup.ts"],
    // 集成测试共享一个测试库,关闭跨文件并行以避免互相清表
    fileParallelism: false,
    hookTimeout: 30000,
    testTimeout: 30000,
  },
});
