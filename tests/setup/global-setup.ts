import { execSync } from "node:child_process";
import { config } from "dotenv";

// 集成测试前:把 schema 同步到测试库(全新重置),无需依赖已生成的迁移文件
export default function setup() {
  config();
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error("TEST_DATABASE_URL 未配置,无法运行集成测试");
  }
  execSync("npx prisma db push --force-reset", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
