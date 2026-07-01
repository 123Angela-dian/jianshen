import { Prisma } from "@prisma/client";
import { ApiError, handle, ok, requireUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { computeHealthAssessment } from "@/lib/health";
import { isComplete, pickInputs, toHealthInput } from "@/lib/assessment";

export const runtime = "nodejs";

// POST /api/assessment/submit —— 提交全部数据,服务端计算并持久化结果
export const POST = handle(async (req) => {
  const user = await requireUser(req);
  if (!user.assessment) {
    throw new ApiError(409, "NO_ASSESSMENT", "该会话缺少测评记录");
  }

  const inputs = pickInputs(user.assessment);
  if (!isComplete(inputs)) {
    const missing = Object.entries(inputs)
      .filter(([, v]) => v == null)
      .map(([k]) => k);
    throw new ApiError(400, "INCOMPLETE_ASSESSMENT", "测评数据不完整", { missing });
  }

  // computeHealthAssessment 内部再做一次防御式边界校验(非法输入抛 HealthInputError -> 400)
  const result = computeHealthAssessment(toHealthInput(inputs));
  const assessmentId = user.assessment.id;
  const projectionCurve = result.projectionCurve as unknown as Prisma.InputJsonValue;

  // 结果可重算:幂等 upsert + 标记完成
  const [, saved] = await prisma.$transaction([
    prisma.assessment.update({
      where: { id: assessmentId },
      data: { status: "completed", currentStep: "completed" },
    }),
    prisma.assessmentResult.upsert({
      where: { assessmentId },
      create: {
        assessmentId,
        bmi: result.bmi,
        bmiCategory: result.bmiCategory,
        bmr: result.bmr,
        tdee: result.tdee,
        recommendedCalories: result.recommendedCalories,
        predictedDate: result.predictedDate,
        projectionCurve,
      },
      update: {
        bmi: result.bmi,
        bmiCategory: result.bmiCategory,
        bmr: result.bmr,
        tdee: result.tdee,
        recommendedCalories: result.recommendedCalories,
        predictedDate: result.predictedDate,
        projectionCurve,
      },
    }),
  ]);

  return ok({ status: "completed", resultId: saved.id, bmi: saved.bmi }, 201);
});
