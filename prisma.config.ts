import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma 7:连接串从 schema 移到此处,供 migrate / introspection 等 CLI 命令使用。
// 运行时连接由 PrismaClient + 驱动适配器(见 src/lib/db.ts)负责。
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
