-- 在 Postgres 容器首次启动时创建独立的测试库,避免集成测试污染开发数据
CREATE DATABASE aihealthy_test;
