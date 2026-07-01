import { beforeEach, describe, expect, it } from "vitest";
import { POST as createSession } from "@/app/api/sessions/route";
import { GET as getAssessment, PATCH as patchAssessment } from "@/app/api/assessment/route";
import { readRes, req, resetDb } from "../helpers/client";

async function newSession(): Promise<string> {
  const res = await createSession(req("POST", "/api/sessions"));
  const { body } = await readRes(res);
  return body.data.sessionId as string;
}

beforeEach(async () => {
  await resetDb();
});

describe("分步保存与进度恢复", () => {
  it("逐步保存后,GET 能恢复全部已填数据与正确的当前步骤", async () => {
    const sessionId = await newSession();

    await patchAssessment(
      req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "female" } } }),
    );
    const r2 = await readRes(
      await patchAssessment(
        req("PATCH", "/api/assessment", { sessionId, body: { step: "goal", data: { goal: "lose_weight" } } }),
      ),
    );
    expect(r2.body.data.currentStep).toBe("body_metrics");

    // 模拟中途关闭后重新进入
    const recovered = await readRes(await getAssessment(req("GET", "/api/assessment", { sessionId })));
    expect(recovered.status).toBe(200);
    expect(recovered.body.data.data.gender).toBe("female");
    expect(recovered.body.data.data.goal).toBe("lose_weight");
    expect(recovered.body.data.currentStep).toBe("body_metrics");
    expect(recovered.body.data.readyToSubmit).toBe(false);
  });

  it("填齐所有步骤后 readyToSubmit 为 true", async () => {
    const sessionId = await newSession();
    await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "male" } } }));
    await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "goal", data: { goal: "gain_muscle" } } }));
    await patchAssessment(
      req("PATCH", "/api/assessment", {
        sessionId,
        body: { step: "body_metrics", data: { age: 28, heightCm: 180, weightKg: 75, targetWeightKg: 80 } },
      }),
    );
    const last = await readRes(
      await patchAssessment(
        req("PATCH", "/api/assessment", { sessionId, body: { step: "workout_frequency", data: { workoutFrequency: "active" } } }),
      ),
    );
    expect(last.body.data.readyToSubmit).toBe(true);
  });

  it("乱序提交:先填身体数据再填性别,数据均不丢失", async () => {
    const sessionId = await newSession();
    await patchAssessment(
      req("PATCH", "/api/assessment", {
        sessionId,
        body: { step: "body_metrics", data: { age: 40, heightCm: 170, weightKg: 90, targetWeightKg: 75 } },
      }),
    );
    // 此时 gender 仍空,currentStep 应仍指向 gender
    const mid = await readRes(await getAssessment(req("GET", "/api/assessment", { sessionId })));
    expect(mid.body.data.currentStep).toBe("gender");
    expect(mid.body.data.data.weightKg).toBe(90);

    await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "female" } } }));
    const after = await readRes(await getAssessment(req("GET", "/api/assessment", { sessionId })));
    expect(after.body.data.data.gender).toBe("female");
    expect(after.body.data.data.age).toBe(40); // 之前的数据仍在
  });

  it("重复提交同一步骤:幂等覆盖,不报错", async () => {
    const sessionId = await newSession();
    await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "male" } } }));
    const second = await readRes(
      await patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "female" } } })),
    );
    expect(second.status).toBe(200);
    expect(second.body.data.data.gender).toBe("female");
  });

  it("并发更新不同步骤:两个字段都被持久化(无丢失更新)", async () => {
    const sessionId = await newSession();
    await Promise.all([
      patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "gender", data: { gender: "female" } } })),
      patchAssessment(req("PATCH", "/api/assessment", { sessionId, body: { step: "goal", data: { goal: "lose_weight" } } })),
    ]);
    const after = await readRes(await getAssessment(req("GET", "/api/assessment", { sessionId })));
    expect(after.body.data.data.gender).toBe("female");
    expect(after.body.data.data.goal).toBe("lose_weight");
  });
});
