import { config } from "dotenv";

// 在任何业务模块(尤其 @/lib/db)被导入前,把 DATABASE_URL 指向测试库
config();
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
