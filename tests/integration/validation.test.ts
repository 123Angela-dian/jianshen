import { beforeEach, describe, expect, it } from "vitest";
import { POST as createSession } from "@/app/api/sessions/route";
import { GET as getAssessment, PATCH as patchAssessment } from "@/app/api/assessment/route";
import { readRes, req, resetDb } from "../helpers/client";

async function newSession(): Promise<string> {
  const res = await createSession(req("POST", "/api/sessions"));
  return (await readRes(res)).body.data.sessionId as string;
}

beforeEach(async () => {
  await resetDb();
});

describe("鉴权与会话校验", () => {
  it("缺少 x-session-id -> 401", async () => {
    const res = await getAssessment(req("GET", "/api/assessment"));
    const { status, body } = await readRes(res);
    expect(status).toBe(401);
    expect(body.error.code).toBe("NO_SESSION");
  });

  it("不存在的 sessionId -> 404", async () => {
    const res = await getAssessment(req("GET", "/api/assessment", { sessionId: "not-a-real-session" }));
    expect((await readRes(res)).status).toBe(404);
  });
});

describe("数据验证:非法/越界/注入一律 400", () => {
  it.each([
    ["年龄越上界", { step: "body_metrics", data: { age: 200, heightCm: 170, weightKg: 70, targetWeightKg: 65 } }],
    ["年龄非整数", { step: "body_metrics", data: { age: 30.5, heightCm: 170, weightKg: 70, targetWeightKg: 65 } }],
    ["身高为 0", { step: "body_metrics", data: { age: 30, heightCm: 0, weightKg: 70, targetWeightKg: 65 } }],
    ["身高负数", { step: "body_metrics", data: { age: 30, heightCm: -170, weightKg: 70, targetWeightKg: 65 } }],
    ["体重越上界", { step: "body_metrics", data: { age: 30, heightCm: 170, weightKg: 9999, targetWeightKg: 65 } }],
  ])("%s -> 400", async (_label, payload) => {
    const sessionId = await newSession();
    const res = await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: payload }));
    const { status, body } = await readRes(res);
    expect(status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("字符串注入(SQL 片段)被拒为 400", async () => {
    const sessionId = await newSession();
    const res = await patchAssessment(
      req("PATCH", "/api/assessment", {
        sessionId,
        body: { step: "body_metrics", data: { age: 30, heightCm: 170, weightKg: "70; DROP TABLE users", targetWeightKg: 65 } },
      }),
    );
    expect((await readRes(res)).status).toBe(400);
  });

  it("未知额外字段(.strict)被拒为 400", async () => {
    const sessionId = await newSession();
    const res = await patchAssessment(
      req("PATCH", "/api/assessment", {
        sessionId,
        body: { step: "gender", data: { gender: "female", isAdmin: true } },
      }),
    );
    expect((await readRes(res)).status).toBe(400);
  });

  it("非法枚举值被拒为 400", async () => {
    const sessionId = await newSession();
    const res = await patchAssessment(
      req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "alien" } } }),
    );
    expect((await readRes(res)).status).toBe(400);
  });

  it("非法 JSON body -> 400", async () => {
    const sessionId = await newSession();
    const bad = req("PATCH", "/api/assessment", { sessionId });
    bad.headers.set("content-type", "application/json");
    // 手动塞入非法 JSON
    const broken = new Request("http://localhost/api/assessment", {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-session-id": sessionId },
      body: "{not json",
    });
    const res = await patchAssessment(broken as never);
    expect((await readRes(res)).status).toBe(400);
  });
});
