import { describe, it, expect } from "vitest";
import {
  BOUNDS,
  HealthInputError,
  MIN_SAFE_CALORIES,
  bmiCategory,
  buildProjectionCurve,
  calcBmi,
  calcBmr,
  calcTdee,
  computeHealthAssessment,
  predictDaysToGoal,
  recommendedCalories,
  validateHealthInput,
  type HealthInput,
} from "./health";

const FIXED_NOW = new Date("2026-01-01T00:00:00.000Z");

const baseInput: HealthInput = {
  gender: "female",
  goal: "lose_weight",
  age: 30,
  heightCm: 165,
  weightKg: 70,
  targetWeightKg: 60,
  workoutFrequency: "moderate",
};

describe("calcBmi", () => {
  it("计算正常 BMI 并保留 1 位小数", () => {
    // 70 / (1.65^2) = 25.7
    expect(calcBmi(70, 165)).toBe(25.7);
  });

  it("身高为 0 抛错(防除零)", () => {
    expect(() => calcBmi(70, 0)).toThrow(HealthInputError);
  });

  it("非有限数值抛错", () => {
    expect(() => calcBmi(NaN, 165)).toThrow(HealthInputError);
    expect(() => calcBmi(70, Infinity)).toThrow(HealthInputError);
  });
});

describe("bmiCategory", () => {
  it.each([
    [17, "underweight"],
    [18.5, "normal"],
    [24.9, "normal"],
    [25, "overweight"],
    [29.9, "overweight"],
    [30, "obese"],
    [40, "obese"],
  ])("BMI %s -> %s", (bmi, expected) => {
    expect(bmiCategory(bmi as number)).toBe(expected);
  });
});

describe("calcBmr (Mifflin-St Jeor)", () => {
  it("女性公式 -161", () => {
    // 10*70 + 6.25*165 - 5*30 - 161 = 700 + 1031.25 - 150 - 161 = 1420.25 -> 1420
    expect(calcBmr({ gender: "female", age: 30, heightCm: 165, weightKg: 70 })).toBe(
      1420,
    );
  });
  it("男性公式 +5", () => {
    // 700 + 1031.25 - 150 + 5 = 1586.25 -> 1586
    expect(calcBmr({ gender: "male", age: 30, heightCm: 165, weightKg: 70 })).toBe(
      1586,
    );
  });
});

describe("calcTdee", () => {
  it("按活动系数放大", () => {
    expect(calcTdee(1420, "sedentary")).toBe(Math.round(1420 * 1.2));
    expect(calcTdee(1420, "very_active")).toBe(Math.round(1420 * 1.9));
  });
});

describe("recommendedCalories", () => {
  it("减脂 = TDEE - 500", () => {
    expect(recommendedCalories(2200, "lose_weight")).toBe(1700);
  });
  it("减脂触发安全下限 1200", () => {
    expect(recommendedCalories(1500, "lose_weight")).toBe(MIN_SAFE_CALORIES);
  });
  it("增肌 = TDEE + 300", () => {
    expect(recommendedCalories(2200, "gain_muscle")).toBe(2500);
  });
  it("维持 = TDEE", () => {
    expect(recommendedCalories(2200, "maintain_weight")).toBe(2200);
  });
});

describe("predictDaysToGoal", () => {
  it("维持目标返回 0 天", () => {
    expect(
      predictDaysToGoal({ weightKg: 70, targetWeightKg: 70, tdee: 2000, recommended: 2000 }),
    ).toBe(0);
  });

  it("减脂正常计算且为正天数", () => {
    const days = predictDaysToGoal({
      weightKg: 70,
      targetWeightKg: 60,
      tdee: 2200,
      recommended: 1700,
    });
    expect(days).toBeGreaterThan(0);
    expect(Number.isFinite(days)).toBe(true);
  });

  it("受每周 1% 体重的安全限速约束(更慢=>天数更多)", () => {
    // 极小体重 + 固定 500 kcal 缺口会被 1% 限速拉长周期
    const capped = predictDaysToGoal({
      weightKg: 40,
      targetWeightKg: 36,
      tdee: 1700,
      recommended: 1200,
    });
    const uncappedWeekly = (500 * 7) / 7700; // ~0.45kg/周
    const cappedWeekly = 40 * 0.01; // 0.4kg/周 < 0.45 => 限速生效
    expect(cappedWeekly).toBeLessThan(uncappedWeekly);
    const expected = Math.ceil((4 / cappedWeekly) * 7);
    expect(capped).toBe(expected);
  });
});

describe("buildProjectionCurve", () => {
  it("起点为当前体重,终点对齐目标体重", () => {
    const curve = buildProjectionCurve({
      weightKg: 70,
      targetWeightKg: 60,
      totalDays: 70,
      now: FIXED_NOW,
    });
    expect(curve[0].weightKg).toBe(70);
    expect(curve[0].week).toBe(0);
    expect(curve[curve.length - 1].weightKg).toBe(60);
  });

  it("totalDays 为 0(维持)时返回平稳曲线", () => {
    const curve = buildProjectionCurve({
      weightKg: 70,
      targetWeightKg: 70,
      totalDays: 0,
      now: FIXED_NOW,
    });
    expect(curve.length).toBeGreaterThan(1);
    expect(curve.every((p) => p.weightKg === 70)).toBe(true);
  });

  it("日期按周递增", () => {
    const curve = buildProjectionCurve({
      weightKg: 70,
      targetWeightKg: 60,
      totalDays: 14,
      now: FIXED_NOW,
    });
    expect(curve[0].date).toBe("2026-01-01");
    expect(curve[1].date).toBe("2026-01-08");
  });
});

describe("validateHealthInput 边界与非法路径", () => {
  it("合法输入通过", () => {
    expect(() => validateHealthInput(baseInput)).not.toThrow();
  });

  it.each([
    ["age 低于下限", { age: BOUNDS.age.min - 1 }],
    ["age 高于上限", { age: BOUNDS.age.max + 1 }],
    ["age 非整数", { age: 30.5 }],
    ["heightCm 低于下限", { heightCm: BOUNDS.heightCm.min - 1 }],
    ["heightCm 高于上限", { heightCm: BOUNDS.heightCm.max + 1 }],
    ["weightKg 低于下限", { weightKg: BOUNDS.weightKg.min - 1 }],
    ["weightKg 高于上限", { weightKg: BOUNDS.weightKg.max + 1 }],
  ])("%s 抛错", (_label, patch) => {
    expect(() => validateHealthInput({ ...baseInput, ...patch })).toThrow(
      HealthInputError,
    );
  });

  it("缺失/非法 gender 抛错", () => {
    expect(() =>
      validateHealthInput({ ...baseInput, gender: undefined as never }),
    ).toThrow(HealthInputError);
    expect(() =>
      validateHealthInput({ ...baseInput, gender: "other" as never }),
    ).toThrow(HealthInputError);
  });

  it("非数字(注入字符串)抛错", () => {
    expect(() =>
      validateHealthInput({ ...baseInput, weightKg: "70; DROP TABLE" as never }),
    ).toThrow(HealthInputError);
  });

  it("NaN / Infinity 抛错", () => {
    expect(() => validateHealthInput({ ...baseInput, weightKg: NaN })).toThrow();
    expect(() => validateHealthInput({ ...baseInput, heightCm: Infinity })).toThrow();
  });

  it("减脂目标体重不小于当前体重 -> 抛错", () => {
    expect(() =>
      validateHealthInput({ ...baseInput, goal: "lose_weight", targetWeightKg: 70 }),
    ).toThrow(/目标体重必须小于/);
  });

  it("增肌目标体重不大于当前体重 -> 抛错", () => {
    expect(() =>
      validateHealthInput({
        ...baseInput,
        goal: "gain_muscle",
        weightKg: 70,
        targetWeightKg: 70,
      }),
    ).toThrow(/必须大于/);
  });

  it("目标变化幅度过大(>50%)-> 抛错", () => {
    expect(() =>
      validateHealthInput({ ...baseInput, weightKg: 100, targetWeightKg: 40 }),
    ).toThrow(/幅度过大/);
  });
});

describe("computeHealthAssessment 端到端(纯函数)", () => {
  it("产出完整且自洽的结果", () => {
    const r = computeHealthAssessment(baseInput, FIXED_NOW);
    expect(r.bmi).toBe(25.7);
    expect(r.bmiCategory).toBe("overweight");
    expect(r.bmr).toBe(1420);
    expect(r.tdee).toBe(calcTdee(1420, "moderate"));
    expect(r.recommendedCalories).toBe(r.tdee - 500);
    expect(r.predictedDate.getTime()).toBeGreaterThan(FIXED_NOW.getTime());
    expect(r.projectionCurve[0].weightKg).toBe(70);
    expect(r.projectionCurve.at(-1)?.weightKg).toBe(60);
  });

  it("非法输入直接抛错(不产出结果)", () => {
    expect(() =>
      computeHealthAssessment({ ...baseInput, heightCm: 0 }, FIXED_NOW),
    ).toThrow(HealthInputError);
  });

  it("维持目标:预测日期为今天,曲线为平稳趋势", () => {
    const r = computeHealthAssessment(
      { ...baseInput, goal: "maintain_weight", targetWeightKg: 70 },
      FIXED_NOW,
    );
    expect(r.projectionCurve.length).toBeGreaterThan(1);
    expect(r.projectionCurve.every((p) => p.weightKg === 70)).toBe(true);
    expect(r.predictedDate.toISOString().slice(0, 10)).toBe("2026-01-01");
  });
});
