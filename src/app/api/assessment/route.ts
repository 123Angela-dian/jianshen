import { ApiError, handle, ok, readJson, requireUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { patchAssessmentSchema } from "@/lib/schemas";
import {
  deriveCurrentStep,
  isComplete,
  pickInputs,
  type AssessmentInputs,
} from "@/lib/assessment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function progressPayload(args: {
  sessionId: string;
  inputs: AssessmentInputs;
  status: "in_progress" | "completed";
  subscriptionStatus: string;
}) {
  const { sessionId, inputs, status, subscriptionStatus } = args;
  return {
    sessionId,
    status,
    currentStep: deriveCurrentStep(inputs, status),
    readyToSubmit: status === "in_progress" && isComplete(inputs),
    data: inputs,
    subscriptionStatus,
  };
}

// GET /api/assessment —— 进度恢复:返回已填写数据 + 应继续的步骤
export const GET = handle(async (req) => {
  const user = await requireUser(req);
  if (!user.assessment) {
    throw new ApiError(409, "NO_ASSESSMENT", "该会话缺少测评记录");
  }
  return ok(
    progressPayload({
      sessionId: user.id,
      inputs: pickInputs(user.assessment),
      status: user.assessment.status,
      subscriptionStatus: user.subscription?.status ?? "none",
    }),
  );
});

// PATCH /api/assessment —— 分步保存:按 step 增量写入,字段级合并
export const PATCH = handle(async (req) => {
  const body = await readJson(req, patchAssessmentSchema);
  const user = await requireUser(req);

  if (!user.assessment) {
    throw new ApiError(409, "NO_ASSESSMENT", "该会话缺少测评记录");
  }
  if (user.assessment.status === "completed") {
    throw new ApiError(
      409,
      "ALREADY_COMPLETED",
      "测评已完成,如需修改请重新开始",
    );
  }

  // 只写入本步字段(disjoint columns)=> 不同步骤的并发 PATCH 不会互相覆盖
  const merged: AssessmentInputs = { ...pickInputs(user.assessment), ...body.data };
  const nextStep = deriveCurrentStep(merged, "in_progress");

  const updated = await prisma.assessment.update({
    where: { id: user.assessment.id },
    data: {
      ...body.data,
      currentStep: nextStep,
      version: { increment: 1 },
    },
  });

  return ok(
    progressPayload({
      sessionId: user.id,
      inputs: pickInputs(updated),
      status: updated.status,
      subscriptionStatus: user.subscription?.status ?? "none",
    }),
  );
});
