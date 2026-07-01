// funnel 各步骤的可选项与文案(集中管理,前端各步复用)

export interface Choice {
  value: string;
  label: string;
  emoji: string;
  desc?: string;
}

export const GENDER_CHOICES: Choice[] = [
  { value: "female", label: "Female", emoji: "♀️" },
  { value: "male", label: "Male", emoji: "♂️" },
];

export const GOAL_CHOICES: Choice[] = [
  { value: "lose_weight", label: "Lose weight", emoji: "🔥", desc: "Shed fat and feel lighter" },
  { value: "maintain_weight", label: "Stay fit", emoji: "✨", desc: "Maintain and tone up" },
  { value: "gain_muscle", label: "Build muscle", emoji: "💪", desc: "Get stronger and sculpted" },
];

export const WORKOUT_CHOICES: Choice[] = [
  { value: "sedentary", label: "Rarely", emoji: "🛋️", desc: "Little to no exercise" },
  { value: "light", label: "1–2 / week", emoji: "🚶‍♀️", desc: "Light activity" },
  { value: "moderate", label: "3–4 / week", emoji: "🏃‍♀️", desc: "Regular workouts" },
  { value: "active", label: "5–6 / week", emoji: "🚴‍♀️", desc: "Very active" },
  { value: "very_active", label: "Daily", emoji: "🏋️‍♀️", desc: "Athlete level" },
];

export const STEP_SEQUENCE = ["gender", "goal", "body_metrics", "workout_frequency"] as const;
export type StepKey = (typeof STEP_SEQUENCE)[number];

export const STEP_TITLES: Record<StepKey, string> = {
  gender: "What's your biological sex?",
  goal: "What's your main goal?",
  body_metrics: "Tell us about your body",
  workout_frequency: "How often do you work out?",
};

export const BMI_LABELS: Record<string, { label: string; color: string }> = {
  underweight: { label: "Underweight", color: "#3b82f6" },
  normal: { label: "Healthy", color: "#16a34a" },
  overweight: { label: "Overweight", color: "#f59e0b" },
  obese: { label: "Obese", color: "#dc2626" },
};
