import { beforeEach, describe, expect, it } from "vitest";
import { POST as createSession } from "@/app/api/sessions/route";
import { PATCH as patchAssessment } from "@/app/api/assessment/route";
import { POST as submit } from "@/app/api/assessment/submit/route";
import { GET as getResult } from "@/app/api/result/route";
import { POST as pay } from "@/app/api/pay/route";
import { PROTECTED_RESULT_FIELDS } from "@/lib/assessment";
import { readRes, req, resetDb } from "../helpers/client";

/** 走完整个 funnel 并提交,返回 sessionId */
async function completeFunnel(): Promise<string> {
  const sessionId = (await readRes(await createSession(req("POST", "/api/sessions")))).body.data.sessionId;
  await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "female" } } }));
  await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "goal", data: { goal: "lose_weight" } } }));
  await patchAssessment(
    req("PATCH", "/api/assessment", {
      sessionId,
      body: { step: "body_metrics", data: { age: 30, heightCm: 165, weightKg: 70, targetWeightKg: 60 } },
    }),
  );
  await patchAssessment(
    req("PATCH", "/api/assessment", { sessionId, body: { step: "workout_frequency", data: { workoutFrequency: "moderate" } } }),
  );
  const submitted = await readRes(await submit(req("POST", "/api/assessment/submit", { sessionId })));
  expect(submitted.status).toBe(201);
  return sessionId;
}

beforeEach(async () => {
  await resetDb();
});

describe("提交与结果计算", () => {
  it("数据不完整时提交 -> 400 并指出缺失字段", async () => {
    const sessionId = (await readRes(await createSession(req("POST", "/api/sessions")))).body.data.sessionId;
    await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "male" } } }));
    const res = await submit(req("POST", "/api/assessment/submit", { sessionId }));
    const { status, body } = await readRes(res);
    expect(status).toBe(400);
    expect(body.error.code).toBe("INCOMPLETE_ASSESSMENT");
    expect(body.error.details.missing).toContain("goal");
  });

  it("提交前访问结果 -> 404", async () => {
    const sessionId = (await readRes(await createSession(req("POST", "/api/sessions")))).body.data.sessionId;
    const res = await getResult(req("GET", "/api/result", { sessionId }));
    expect((await readRes(res)).status).toBe(404);
  });
});

describe("订阅鉴权差异化返回", () => {
  it("非会员:仅脱敏数据,绝不包含任何受保护字段", async () => {
    const sessionId = await completeFunnel();
    const { status, body } = await readRes(await getResult(req("GET", "/api/result", { sessionId })));
    expect(status).toBe(200);
    expect(body.data.isMember).toBe(false);
    expect(body.data.requiresUpgrade).toBe(true);
    expect(body.data.bmi).toBeTypeOf("number"); // 预览字段可见
    for (const field of PROTECTED_RESULT_FIELDS) {
      expect(body.data).not.toHaveProperty(field);
    }
  });

  it("会员:返回完整数据(含曲线与预测日期)", async () => {
    const sessionId = await completeFunnel();
    await pay(req("POST", "/api/pay", { sessionId, body: {} }));
    const { body } = await readRes(await getResult(req("GET", "/api/result", { sessionId })));
    expect(body.data.isMember).toBe(true);
    expect(body.data.requiresUpgrade).toBe(false);
    expect(Array.isArray(body.data.projectionCurve)).toBe(true);
    expect(body.data.projectionCurve.length).toBeGreaterThan(0);
    expect(body.data.predictedDate).toBeTruthy();
    expect(body.data.recommendedCalories).toBeTypeOf("number");
  });
});

describe("/pay 支付回调闭环", () => {
  it("支付后结果从脱敏变为完整(端到端)", async () => {
    const sessionId = await completeFunnel();

    const before = await readRes(await getResult(req("GET", "/api/result", { sessionId })));
    expect(before.body.data).not.toHaveProperty("projectionCurve");

    const payRes = await readRes(await pay(req("POST", "/api/pay", { sessionId, body: { plan: "premium_annual" } })));
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.status).toBe("active");
    expect(payRes.body.data.transactionId).toMatch(/^mock_/);

    const after = await readRes(await getResult(req("GET", "/api/result", { sessionId })));
    expect(after.body.data).toHaveProperty("projectionCurve");
    expect(after.body.data.isMember).toBe(true);
  });

  it("重复支付是幂等的(alreadyActive)", async () => {
    const sessionId = await completeFunnel();
    const first = await readRes(await pay(req("POST", "/api/pay", { sessionId, body: {} })));
    expect(first.body.data.alreadyActive).toBe(false);
    const second = await readRes(await pay(req("POST", "/api/pay", { sessionId, body: {} })));
    expect(second.body.data.alreadyActive).toBe(true);
    expect(second.body.data.transactionId).toBe(first.body.data.transactionId);
  });
});
