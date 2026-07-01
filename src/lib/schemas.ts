import { z } from "zod";
import { BOUNDS } from "./health";

// 单一事实来源:边界与 health.ts 共用 BOUNDS,避免两处漂移。

export const genderEnum = z.enum(["male", "female"]);
export const goalEnum = z.enum(["lose_weight", "maintain_weight", "gain_muscle"]);
export const workoutEnum = z.enum([
  "sedentary",
  "light",
  "moderate",
  "active",
  "very_active",
]);

/** 严格有限数值 + 区间;拒绝字符串/NaN/Infinity(防注入与越界) */
function boundedNumber(min: number, max: number, opts?: { int?: boolean }) {
  let s = z
    .number({ message: "必须是数字" })
    .refine((n) => Number.isFinite(n), { message: "必须是有限数值" });
  if (opts?.int) s = s.refine((n) => Number.isInteger(n), { message: "必须是整数" });
  return s.refine((n) => n >= min && n <= max, {
    message: `必须在 [${min}, ${max}] 范围内`,
  });
}

export const ageSchema = boundedNumber(BOUNDS.age.min, BOUNDS.age.max, { int: true });
export const heightSchema = boundedNumber(BOUNDS.heightCm.min, BOUNDS.heightCm.max);
export const weightSchema = boundedNumber(BOUNDS.weightKg.min, BOUNDS.weightKg.max);
export const targetWeightSchema = boundedNumber(
  BOUNDS.targetWeightKg.min,
  BOUNDS.targetWeightKg.max,
);

// .strict() 拒绝未知字段(防止额外字段注入)
export const bodyMetricsSchema = z
  .object({
    age: ageSchema,
    heightCm: heightSchema,
    weightKg: weightSchema,
    targetWeightKg: targetWeightSchema,
  })
  .strict();

/** 分步保存:按 step 区分 data 形状(可辨识联合) */
export const patchAssessmentSchema = z.discriminatedUnion("step", [
  z.object({
    step: z.literal("gender"),
    data: z.object({ gender: genderEnum }).strict(),
  }),
  z.object({
    step: z.literal("goal"),
    data: z.object({ goal: goalEnum }).strict(),
  }),
  z.object({
    step: z.literal("body_metrics"),
    data: bodyMetricsSchema,
  }),
  z.object({
    step: z.literal("workout_frequency"),
    data: z.object({ workoutFrequency: workoutEnum }).strict(),
  }),
]);

export type PatchAssessmentInput = z.infer<typeof patchAssessmentSchema>;

export const paySchema = z
  .object({
    plan: z.string().min(1).max(50).optional(),
    provider: z.string().min(1).max(50).optional(),
  })
  .strict();

export type PayInput = z.infer<typeof paySchema>;
