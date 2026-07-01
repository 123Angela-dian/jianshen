# Aura — AI Health Assessment 后端挑战

一个健康测评系统的核心后端 + 转化型 funnel 前端。用户分步填写身体数据 → 服务端计算健康评估(BMI / 建议摄入 / 目标日期 / 体重曲线)→ 结果页按订阅状态**差异化返回**(非会员脱敏 / 会员完整)→ `/pay` 模拟支付回调解锁完整数据。

> 本仓库的重点是**后端工程骨架**:API 设计、数据建模、状态一致性、订阅鉴权闭环,以及**自动化测试覆盖**。

## 技术栈

| 层 | 选型 |
|---|---|
| 全栈框架 | Next.js 16(App Router)+ TypeScript |
| 数据校验 | Zod(严格校验,拒绝非法数值 / 越界 / 注入 / 未知字段) |
| ORM / DB | Prisma 7 + PostgreSQL(本地 Docker / 生产 Supabase) |
| 测试 | Vitest(单元 + 集成)、Playwright(E2E) |
| CI / 部署 | GitHub Actions(含 Postgres service)、Vercel |

---

## 快速开始

前置:Node 22+、Docker Desktop(本地数据库用)。

```bash
# 1. 安装依赖(postinstall 会自动 prisma generate)
npm install

# 2. 准备环境变量
cp .env.example .env

# 3. 启动本地 Postgres(自动创建 aihealthy 与 aihealthy_test 两个库)
npm run db:up

# 4. 迁移 schema 到开发库
npm run db:migrate        # 首次会让你给迁移命名,如 init

# 5. 启动
npm run dev               # http://localhost:3000
```

打开 http://localhost:3000 即可从落地页走完整个 funnel。

---

## 数据模型

设计取舍:把**计算结果**(`AssessmentResult`)从原始输入(`Assessment`)中单独成表。
因为结果正是被订阅鉴权**保护/脱敏**的载体——分离后,脱敏返回、结果重算、与输入的生命周期解耦都更干净。

```mermaid
erDiagram
    User ||--|| Assessment : has
    User ||--|| Subscription : has
    Assessment ||--o| AssessmentResult : produces

    User {
        uuid id PK "= 返回给前端的 sessionId"
        datetime createdAt
        datetime updatedAt
    }
    Assessment {
        uuid id PK
        uuid userId FK "unique"
        enum gender "nullable"
        enum goal "nullable"
        int age "nullable"
        float heightCm "nullable"
        float weightKg "nullable"
        float targetWeightKg "nullable"
        enum workoutFrequency "nullable"
        enum currentStep
        enum status "in_progress | completed"
        int version "乐观并发"
    }
    AssessmentResult {
        uuid id PK
        uuid assessmentId FK "unique"
        float bmi
        string bmiCategory
        float bmr "受保护"
        float tdee "受保护"
        int recommendedCalories "受保护"
        datetime predictedDate "受保护"
        json projectionCurve "受保护"
    }
    Subscription {
        uuid id PK
        uuid userId FK "unique"
        enum status "none | active"
        string plan "nullable"
        string transactionId "nullable"
        datetime paidAt "nullable"
    }
```

输入字段在分步阶段允许为空(支持增量保存);`currentStep` 由**实际填写内容派生**,使进度恢复始终正确、并发更新不会因陈旧指针而回退。

---

## API 文档

所有接口位于 `/api/*`,以请求头 `x-session-id` 标识会话。成功返回 `{ "data": ... }`,失败返回 `{ "error": { code, message, details } }`。

| 方法 | 路径 | 说明 | 鉴权 |
|---|---|---|---|
| POST | `/api/sessions` | 创建匿名会话(随机 UserID),初始化测评与订阅 | — |
| GET | `/api/assessment` | 进度恢复:返回已填数据 + 当前步骤 | session |
| PATCH | `/api/assessment` | 分步保存:`{ step, data }`,字段级合并 | session |
| POST | `/api/assessment/submit` | 校验齐全 → 计算 → 落库结果 | session |
| GET | `/api/result` | 结果页:按订阅状态差异化返回 | session |
| POST | `/api/pay` | 模拟支付回调:订阅置为有效(幂等) | session |
| GET | `/api/subscription` | 查询订阅状态 | session |

错误码:`NO_SESSION`(401)、`SESSION_NOT_FOUND`(404)、`VALIDATION_ERROR` / `INVALID_INPUT` / `INVALID_JSON` / `INCOMPLETE_ASSESSMENT`(400)、`RESULT_NOT_READY`(404)、`ALREADY_COMPLETED`(409)。

### 典型流程(cURL)

```bash
BASE=http://localhost:3000

# 1) 创建会话,拿到 sessionId
SID=$(curl -s -X POST $BASE/api/sessions | npx --yes json data.sessionId)
echo "session=$SID"

# 2) 分步保存
curl -s -X PATCH $BASE/api/assessment -H "x-session-id: $SID" -H 'content-type: application/json' \
  -d '{"step":"gender","data":{"gender":"female"}}'
curl -s -X PATCH $BASE/api/assessment -H "x-session-id: $SID" -H 'content-type: application/json' \
  -d '{"step":"goal","data":{"goal":"lose_weight"}}'
curl -s -X PATCH $BASE/api/assessment -H "x-session-id: $SID" -H 'content-type: application/json' \
  -d '{"step":"body_metrics","data":{"age":30,"heightCm":165,"weightKg":70,"targetWeightKg":60}}'
curl -s -X PATCH $BASE/api/assessment -H "x-session-id: $SID" -H 'content-type: application/json' \
  -d '{"step":"workout_frequency","data":{"workoutFrequency":"moderate"}}'

# 3) 提交计算
curl -s -X POST $BASE/api/assessment/submit -H "x-session-id: $SID"

# 4) 结果(此时非会员,脱敏 —— 无 projectionCurve / predictedDate)
curl -s $BASE/api/result -H "x-session-id: $SID"

# 5) 模拟支付(可重放;幂等)
curl -s -X POST $BASE/api/pay -H "x-session-id: $SID" -H 'content-type: application/json' -d '{"plan":"premium_monthly"}'

# 6) 结果(此时会员,完整 —— 含曲线与预测日期)
curl -s $BASE/api/result -H "x-session-id: $SID"
```

> **给阅卷人**:本地已支付测试 `sessionId` 为 `f50a4da0-4b94-4bd1-bffe-f2cc900565db`。部署后可按下方 cURL 流程在生产环境重新生成并支付一条 session,或用提交说明中的线上 paid session 直接 `GET /api/result` 验证完整结果。

---

## 测试

```bash
npm run test:unit          # 纯单元(算法),不需数据库
npm test                   # 单元 + 集成(需先 npm run db:up)
npm run test:e2e           # Playwright 端到端(需先 npm run db:up)
```

集成测试会自动把 schema 同步到 `aihealthy_test` 库并在每个用例间清表,互不污染。

### 覆盖了哪些场景(以及为什么)

- **算法单元测试**(`src/lib/health.test.ts`,40+ 断言):BMI / BMR / TDEE / 建议摄入 / 预测天数 / 曲线 的正常值,以及**边界与非法路径**——身高体重年龄越界 / 非整数 / 除零(height=0)/ NaN / Infinity / 字符串注入 / 目标体重不合理 / 变化幅度过大。
  *为什么*:算法是结果的事实来源,且是脱敏数据的源头,必须独立可验证、对脏输入零容忍。
- **集成测试**(`tests/integration/`):
  - *持久化*:分步保存、进度恢复、**乱序提交、重复提交、并发更新不丢数据**。
  - *数据验证*:越界 / 注入 / 未知字段 / 非法枚举 / 非法 JSON 一律 400。
  - *鉴权差异化*:断言非会员响应**确实不含**任何受保护字段;会员返回完整。
  - */pay 闭环*:支付后结果从脱敏变完整;重复支付幂等。
  *为什么*:这些是"流程闭环 + 状态一致性 + 权限保护"的关键路径,happy path 之外的异常才是真正的考点。
- **E2E**(`tests/e2e/funnel.spec.ts`):真实浏览器走完 funnel → 脱敏结果 → 模拟支付 → 完整结果;以及刷新后进度恢复。
  *为什么*:这正是阅卷人会在线上手动跑的那条路径。

### 暂未覆盖(及原因)

- 真实支付网关 / 鉴权体系:本题为"模拟",故 `/pay` 与会话鉴权刻意简化;生产应接入真实支付回调签名校验与用户认证。
- 负载 / 压测:超出 3 天范围;并发正确性已用集成测试覆盖逻辑层面。
- 多端浏览器矩阵:E2E 仅 Chromium,够验证流程闭环。

---

## 部署手册(Supabase + Vercel)

账号尚未注册时,按此逐步操作:

1. **Supabase**:注册 → New Project → 进入 *Project Settings → Database → Connection string*,复制 **URI**(建议用带 `pgbouncer` 的连接池串)。
2. **GitHub**:新建仓库,推送本项目。
3. **Vercel**:注册 → Import 该 GitHub 仓库 → 框架自动识别 Next.js → 在 *Environment Variables* 添加 `DATABASE_URL`(= 第 1 步的串)→ Deploy。
4. **初始化生产库**:本地执行
   ```bash
   DATABASE_URL="<supabase 串>" npx prisma migrate deploy
   ```
5. 打开 Vercel 给的公网 URL,即可完整演示。`/pay` 用上文 cURL 重放即可:
   ```bash
   BASE=https://your-vercel-domain.vercel.app
   SID=<sessionId>
   curl -s -X POST $BASE/api/pay \
     -H "x-session-id: $SID" \
     -H 'content-type: application/json' \
     -d '{"plan":"premium_monthly","provider":"manual_replay"}'
   curl -s $BASE/api/result -H "x-session-id: $SID"
   ```

> CI 中已配置 Postgres service,push 后自动跑单元/集成/E2E 并在仓库 Actions 页展示通过状态。

---

## AI 使用复盘

**如何用 AI 协作:**
- **数据建模**:让 AI 基于 BetterMe 的数据流给出初版表结构,再由我判断"结果该不该独立成表"——最终决定分离 `AssessmentResult`,因为它是被脱敏保护的载体。
- **类型与校验**:让 AI 从 Prisma 枚举生成 Zod schema 与 TS 类型,保证 DB / API / 算法三处一致。
- **Mock 数据 / 测试用例**:让 AI 列举边界场景(除零、注入、目标体重不合理、并发),我再筛选真正有意义的并补齐断言。

**一次我否决掉 AI 方案的例子:**
AI 最初给的"目标日期"公式是 `天数 = Δ体重 × 7700 / 每日热量缺口`,没有安全约束。我否决了:对体重较低的用户,固定 500kcal 缺口可能算出每周变化超过 1% 体重的危险速率,且未设摄入下限,会给出不健康建议。最终实现加入"每周变化 ≤ 当前体重 1%"的限速与 `MIN_SAFE_CALORIES` 下限,让预测曲线在极端输入下仍可控。对应测试见 `predictDaysToGoal` 的限速用例。

---

## 目录速览

```
src/lib/health.ts        # 纯算法(零依赖,可独立单测)
src/lib/schemas.ts       # Zod 校验(与算法共用 BOUNDS)
src/lib/api.ts           # withSession / 校验 / 统一错误响应
src/lib/assessment.ts    # 步骤派生 + 结果脱敏
src/app/api/*            # 7 个路由
src/app/{quiz,result}    # 前端 funnel
tests/                   # 单元 / 集成 / E2E
prisma/schema.prisma     # 4 表 + 枚举
.github/workflows/ci.yml # CI
```
