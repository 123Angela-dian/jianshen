/**
 * 健康评估算法 —— 纯函数,零外部依赖,便于单元测试与服务端复用。
 *
 * 设计原则:
 *  - 所有输入在此处做"防御式校验"(与 API 层 Zod 校验互为双保险),非法输入抛 HealthInputError。
 *  - 不在内部读取系统时间:`now` 作为参数注入(默认当前时间),保证可确定性测试。
 *  - 输出包含被订阅鉴权保护的字段(projectionCurve / predictedDate),由上层决定是否脱敏。
 */

export type Gender = "male" | "female";
export type Goal = "lose_weight" | "maintain_weight" | "gain_muscle";
export type WorkoutFrequency =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "very_active";
export type BmiCategory = "underweight" | "normal" | "overweight" | "obese";

export interface HealthInput {
  gender: Gender;
  goal: Goal;
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  workoutFrequency: WorkoutFrequency;
}

export interface ProjectionPoint {
  week: number;
  /** 该周预测体重(kg),保留 1 位小数 */
  weightKg: number;
  /** ISO 日期字符串 */
  date: string;
}

export interface HealthResult {
  bmi: number;
  bmiCategory: BmiCategory;
  bmr: number;
  tdee: number;
  recommendedCalories: number;
  /** 受保护字段:预计达成目标日期 */
  predictedDate: Date;
  /** 受保护字段:每周体重预测曲线 */
  projectionCurve: ProjectionPoint[];
}

/** 输入边界(人类合理范围),API 与算法共用 */
export const BOUNDS = {
  age: { min: 13, max: 100 },
  heightCm: { min: 50, max: 250 },
  weightKg: { min: 20, max: 500 },
  targetWeightKg: { min: 20, max: 500 },
} as const;

/** 每公斤体脂约等于的热量(kcal) */
export const KCAL_PER_KG = 7700;
/** 安全摄入下限(kcal/天),避免极端节食建议 */
export const MIN_SAFE_CALORIES = 1200;
/** 每周体重变化安全上限:不超过当前体重的 1% */
export const MAX_WEEKLY_CHANGE_RATIO = 0.01;
/** 预测曲线最多生成的周数(2 年),避免极端输入产生超长数组 */
export const MAX_PROJECTION_WEEKS = 104;
/** 维持目标展示 4 周平稳曲线,避免结果页没有可视化 */
export const MAINTAIN_PROJECTION_WEEKS = 4;

/** 活动系数(Mifflin-St Jeor 配套) */
const ACTIVITY_FACTOR: Record<WorkoutFrequency, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export class HealthInputError extends Error {
  constructor(
    message: string,
    public readonly field?: string,
  ) {
    super(message);
    this.name = "HealthInputError";
  }
}

function assertFiniteNumber(value: unknown, field: string): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new HealthInputError(`${field} 必须是有限数值`, field);
  }
}

function assertInRange(
  value: number,
  field: keyof typeof BOUNDS,
): void {
  const { min, max } = BOUNDS[field];
  if (value < min || value > max) {
    throw new HealthInputError(
      `${field} 超出允许范围 [${min}, ${max}]`,
      field,
    );
  }
}

/** 校验完整输入(达成提交条件时调用) */
export function validateHealthInput(input: HealthInput): void {
  const { gender, goal, age, heightCm, weightKg, targetWeightKg, workoutFrequency } =
    input;

  if (gender !== "male" && gender !== "female") {
    throw new HealthInputError("gender 非法", "gender");
  }
  if (!["lose_weight", "maintain_weight", "gain_muscle"].includes(goal)) {
    throw new HealthInputError("goal 非法", "goal");
  }
  if (!(workoutFrequency in ACTIVITY_FACTOR)) {
    throw new HealthInputError("workoutFrequency 非法", "workoutFrequency");
  }

  assertFiniteNumber(age, "age");
  assertFiniteNumber(heightCm, "heightCm");
  assertFiniteNumber(weightKg, "weightKg");
  assertFiniteNumber(targetWeightKg, "targetWeightKg");

  if (!Number.isInteger(age)) {
    throw new HealthInputError("age 必须是整数", "age");
  }
  assertInRange(age, "age");
  assertInRange(heightCm, "heightCm");
  assertInRange(weightKg, "weightKg");
  assertInRange(targetWeightKg, "targetWeightKg");

  // 目标体重与目标方向的一致性
  if (goal === "lose_weight" && targetWeightKg >= weightKg) {
    throw new HealthInputError(
      "减脂目标的目标体重必须小于当前体重",
      "targetWeightKg",
    );
  }
  if (goal === "gain_muscle" && targetWeightKg <= weightKg) {
    throw new HealthInputError(
      "增肌目标的目标体重必须大于当前体重",
      "targetWeightKg",
    );
  }
  // 防止不切实际的极端目标:体重变化不超过当前体重的 50%
  if (Math.abs(targetWeightKg - weightKg) > weightKg * 0.5) {
    throw new HealthInputError(
      "目标体重变化幅度过大(超过当前体重的 50%)",
      "targetWeightKg",
    );
  }
}

export function calcBmi(weightKg: number, heightCm: number): number {
  assertFiniteNumber(weightKg, "weightKg");
  assertFiniteNumber(heightCm, "heightCm");
  if (heightCm <= 0) {
    throw new HealthInputError("heightCm 必须为正数", "heightCm");
  }
  const heightM = heightCm / 100;
  return round1(weightKg / (heightM * heightM));
}

export function bmiCategory(bmi: number): BmiCategory {
  if (bmi < 18.5) return "underweight";
  if (bmi < 25) return "normal";
  if (bmi < 30) return "overweight";
  return "obese";
}

/** Mifflin-St Jeor 基础代谢率 */
export function calcBmr(input: Pick<HealthInput, "gender" | "age" | "heightCm" | "weightKg">): number {
  const { gender, age, heightCm, weightKg } = input;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(base + (gender === "male" ? 5 : -161));
}

export function calcTdee(bmr: number, workoutFrequency: WorkoutFrequency): number {
  return Math.round(bmr * ACTIVITY_FACTOR[workoutFrequency]);
}

/** 每日建议摄入:减脂 -500(下限保护)/ 增肌 +300 / 维持 = TDEE */
export function recommendedCalories(tdee: number, goal: Goal): number {
  switch (goal) {
    case "lose_weight":
      return Math.max(tdee - 500, MIN_SAFE_CALORIES);
    case "gain_muscle":
      return tdee + 300;
    case "maintain_weight":
    default:
      return tdee;
  }
}

/**
 * 预测达成目标所需天数。
 * 受安全限速约束(每周变化 ≤ 当前体重 1%)。维持目标返回 0。
 */
export function predictDaysToGoal(params: {
  weightKg: number;
  targetWeightKg: number;
  tdee: number;
  recommended: number;
}): number {
  const { weightKg, targetWeightKg, tdee, recommended } = params;
  const deltaKg = Math.abs(targetWeightKg - weightKg);
  if (deltaKg === 0) return 0;

  const dailyEnergyDelta = Math.abs(recommended - tdee); // kcal/天
  // 维持热量但目标非维持(理论不会发生,防御)
  if (dailyEnergyDelta === 0) return 0;

  let weeklyKg = (dailyEnergyDelta * 7) / KCAL_PER_KG;
  const maxWeeklyKg = weightKg * MAX_WEEKLY_CHANGE_RATIO;
  weeklyKg = Math.min(weeklyKg, maxWeeklyKg);

  const weeks = deltaKg / weeklyKg;
  return Math.ceil(weeks * 7);
}

/** 生成每周体重预测曲线(含起点 week 0) */
export function buildProjectionCurve(params: {
  weightKg: number;
  targetWeightKg: number;
  totalDays: number;
  now: Date;
}): ProjectionPoint[] {
  const { weightKg, targetWeightKg, totalDays, now } = params;
  const points: ProjectionPoint[] = [];

  let totalWeeks = Math.min(Math.ceil(totalDays / 7), MAX_PROJECTION_WEEKS);
  if (totalWeeks === 0 || weightKg === targetWeightKg) {
    totalWeeks = MAINTAIN_PROJECTION_WEEKS;
  }

  const perWeekDelta = (targetWeightKg - weightKg) / totalWeeks;
  for (let week = 0; week <= totalWeeks; week++) {
    const raw = weightKg + perWeekDelta * week;
    // 最后一点对齐目标体重,避免浮点误差
    const w = week === totalWeeks ? targetWeightKg : raw;
    points.push({
      week,
      weightKg: round1(w),
      date: toISODate(addDays(now, week * 7)),
    });
  }
  return points;
}

/** 计算完整评估结果 */
export function computeHealthAssessment(
  input: HealthInput,
  now: Date = new Date(),
): HealthResult {
  validateHealthInput(input);

  const bmi = calcBmi(input.weightKg, input.heightCm);
  const bmr = calcBmr(input);
  const tdee = calcTdee(bmr, input.workoutFrequency);
  const recommended = recommendedCalories(tdee, input.goal);

  const totalDays = predictDaysToGoal({
    weightKg: input.weightKg,
    targetWeightKg: input.targetWeightKg,
    tdee,
    recommended,
  });

  const predictedDate = addDays(now, totalDays);
  const projectionCurve = buildProjectionCurve({
    weightKg: input.weightKg,
    targetWeightKg: input.targetWeightKg,
    totalDays,
    now,
  });

  return {
    bmi,
    bmiCategory: bmiCategory(bmi),
    bmr,
    tdee,
    recommendedCalories: recommended,
    predictedDate,
    projectionCurve,
  };
}

// ---- 小工具 ----
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
