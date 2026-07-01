import type { Assessment, AssessmentResult } from "@prisma/client";
import type {
  Gender,
  Goal,
  HealthInput,
  ProjectionPoint,
  WorkoutFrequency,
} from "./health";

export type FunnelStep =
  | "gender"
  | "goal"
  | "body_metrics"
  | "workout_frequency"
  | "completed";

/** 测评原始输入(各字段在分步阶段可为空) */
export interface AssessmentInputs {
  gender: Gender | null;
  goal: Goal | null;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  workoutFrequency: WorkoutFrequency | null;
}

export function pickInputs(a: Assessment): AssessmentInputs {
  return {
    gender: a.gender as Gender | null,
    goal: a.goal as Goal | null,
    age: a.age,
    heightCm: a.heightCm,
    weightKg: a.weightKg,
    targetWeightKg: a.targetWeightKg,
    workoutFrequency: a.workoutFrequency as WorkoutFrequency | null,
  };
}

export function bodyMetricsComplete(i: AssessmentInputs): boolean {
  return (
    i.age != null &&
    i.heightCm != null &&
    i.weightKg != null &&
    i.targetWeightKg != null
  );
}

/** 是否已填齐所有输入(可提交) */
export function isComplete(i: AssessmentInputs): boolean {
  return (
    i.gender != null && i.goal != null && bodyMetricsComplete(i) && i.workoutFrequency != null
  );
}

/**
 * 由实际填写内容派生"下一步应填的步骤"。
 * 由内容派生而非自增 => 进度恢复始终正确,且 PATCH 并发下不会因陈旧指针而回退数据。
 */
export function deriveCurrentStep(
  i: AssessmentInputs,
  status: "in_progress" | "completed",
): FunnelStep {
  if (status === "completed") return "completed";
  if (i.gender == null) return "gender";
  if (i.goal == null) return "goal";
  if (!bodyMetricsComplete(i)) return "body_metrics";
  if (i.workoutFrequency == null) return "workout_frequency";
  // 全部填齐但未提交:停在最后一步,前端据 readyToSubmit 展示提交
  return "workout_frequency";
}

/** 转成算法输入(要求已填齐,否则抛错由上层捕获为 400) */
export function toHealthInput(i: AssessmentInputs): HealthInput {
  if (!isComplete(i)) {
    throw new Error("测评数据不完整,无法计算");
  }
  return {
    gender: i.gender!,
    goal: i.goal!,
    age: i.age!,
    heightCm: i.heightCm!,
    weightKg: i.weightKg!,
    targetWeightKg: i.targetWeightKg!,
    workoutFrequency: i.workoutFrequency!,
  };
}

// ---- 结果脱敏 ----
// 受保护字段:仅会员可见。非会员响应中"完全不包含"这些键。
export const PROTECTED_RESULT_FIELDS = [
  "bmr",
  "tdee",
  "recommendedCalories",
  "predictedDate",
  "projectionCurve",
] as const;

/** 会员:完整结果 */
export function fullResult(result: AssessmentResult, inputs: AssessmentInputs) {
  return {
    isMember: true,
    requiresUpgrade: false,
    bmi: result.bmi,
    bmiCategory: result.bmiCategory,
    goal: inputs.goal,
    currentWeightKg: inputs.weightKg,
    targetWeightKg: inputs.targetWeightKg,
    bmr: result.bmr,
    tdee: result.tdee,
    recommendedCalories: result.recommendedCalories,
    predictedDate: result.predictedDate,
    projectionCurve: result.projectionCurve as unknown as ProjectionPoint[],
  };
}

/** 非会员:仅脱敏预览,绝不含受保护字段 */
export function publicResult(result: AssessmentResult, inputs: AssessmentInputs) {
  return {
    isMember: false,
    requiresUpgrade: true,
    bmi: result.bmi,
    bmiCategory: result.bmiCategory,
    goal: inputs.goal,
    currentWeightKg: inputs.weightKg,
    targetWeightKg: inputs.targetWeightKg,
    // 透出曲线长度作为"付费可见"的钩子,但不泄露任何具体数据点
    lockedInsights: {
      projectionWeeks: (result.projectionCurve as unknown as ProjectionPoint[]).length,
      message: "升级会员以查看完整的卡路里建议、达成日期与每周体重曲线",
    },
  };
}
