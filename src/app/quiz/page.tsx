"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ChoiceCard from "@/components/ChoiceCard";
import ProgressBar from "@/components/ProgressBar";
import {
  ensureSession,
  saveStep,
  submitAssessment,
  type ProgressData,
} from "@/lib/client-api";
import {
  GENDER_CHOICES,
  GOAL_CHOICES,
  STEP_SEQUENCE,
  STEP_TITLES,
  WORKOUT_CHOICES,
} from "@/lib/funnel-content";

const STEP_INDEX: Record<string, number> = {
  gender: 0,
  goal: 1,
  body_metrics: 2,
  workout_frequency: 3,
};

export default function QuizPage() {
  const router = useRouter();
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [calculating, setCalculating] = useState(false);

  // 挂载:恢复进度,跳到应继续的步骤
  useEffect(() => {
    ensureSession()
      .then((p) => {
        if (p.status === "completed") {
          router.replace("/result");
          return;
        }
        setProgress(p);
        if (p.readyToSubmit) {
          finalize();
        } else {
          setStepIndex(STEP_INDEX[p.currentStep] ?? 0);
        }
      })
      .catch(() => setError("Couldn't start the quiz. Please refresh."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function finalize() {
    setCalculating(true);
    try {
      await submitAssessment();
      router.push("/result");
    } catch (e) {
      setCalculating(false);
      setError(e instanceof Error ? e.message : "Submit failed");
    }
  }

  async function persist(step: string, data: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const updated = await saveStep(step, data);
      setProgress(updated);
      const idx = STEP_INDEX[step];
      if (idx === STEP_SEQUENCE.length - 1) {
        await finalize();
      } else {
        setStepIndex(idx + 1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (calculating) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
        <h2 className="text-xl font-semibold">Building your personalized plan…</h2>
        <p className="text-foreground/60">Crunching your numbers with AI.</p>
      </main>
    );
  }

  if (!progress) {
    return (
      <main className="flex flex-1 items-center justify-center px-6 text-center">
        {error ? <p className="text-red-500">{error}</p> : <p className="text-foreground/50">Loading…</p>}
      </main>
    );
  }

  const stepKey = STEP_SEQUENCE[stepIndex];

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-6 py-8">
      <div className="mb-8">
        <ProgressBar current={stepIndex} total={STEP_SEQUENCE.length} />
      </div>

      <h2 className="mb-6 text-2xl font-bold">{STEP_TITLES[stepKey]}</h2>

      {stepKey === "gender" && (
        <div className="flex flex-col gap-3">
          {GENDER_CHOICES.map((c) => (
            <ChoiceCard
              key={c.value}
              choice={c}
              selected={progress.data.gender === c.value}
              disabled={busy}
              onClick={() => persist("gender", { gender: c.value })}
            />
          ))}
        </div>
      )}

      {stepKey === "goal" && (
        <div className="flex flex-col gap-3">
          {GOAL_CHOICES.map((c) => (
            <ChoiceCard
              key={c.value}
              choice={c}
              selected={progress.data.goal === c.value}
              disabled={busy}
              onClick={() => persist("goal", { goal: c.value })}
            />
          ))}
        </div>
      )}

      {stepKey === "body_metrics" && (
        <BodyMetricsForm
          initial={progress.data}
          busy={busy}
          onSubmit={(data) => persist("body_metrics", data)}
        />
      )}

      {stepKey === "workout_frequency" && (
        <div className="flex flex-col gap-3">
          {WORKOUT_CHOICES.map((c) => (
            <ChoiceCard
              key={c.value}
              choice={c}
              selected={progress.data.workoutFrequency === c.value}
              disabled={busy}
              onClick={() => persist("workout_frequency", { workoutFrequency: c.value })}
            />
          ))}
        </div>
      )}

      {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

      {stepIndex > 0 && (
        <button
          onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
          disabled={busy}
          className="mt-8 self-start text-sm font-medium text-foreground/50 hover:text-foreground"
        >
          ← Back
        </button>
      )}

      <p className="mt-auto pt-8 text-center text-xs text-foreground/40">
        🔒 Your answers are saved automatically — you can close and resume anytime.
      </p>
    </main>
  );
}

function BodyMetricsForm({
  initial,
  busy,
  onSubmit,
}: {
  initial: ProgressData["data"];
  busy: boolean;
  onSubmit: (data: Record<string, number>) => void;
}) {
  const [age, setAge] = useState(initial.age?.toString() ?? "");
  const [heightCm, setHeightCm] = useState(initial.heightCm?.toString() ?? "");
  const [weightKg, setWeightKg] = useState(initial.weightKg?.toString() ?? "");
  const [targetWeightKg, setTargetWeightKg] = useState(
    initial.targetWeightKg?.toString() ?? "",
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const fields = [
    { label: "Age", value: age, set: setAge, unit: "years", min: 13, max: 100 },
    { label: "Height", value: heightCm, set: setHeightCm, unit: "cm", min: 50, max: 250 },
    { label: "Current weight", value: weightKg, set: setWeightKg, unit: "kg", min: 20, max: 500 },
    { label: "Target weight", value: targetWeightKg, set: setTargetWeightKg, unit: "kg", min: 20, max: 500 },
  ];

  function handleSubmit() {
    const nums = {
      age: Number(age),
      heightCm: Number(heightCm),
      weightKg: Number(weightKg),
      targetWeightKg: Number(targetWeightKg),
    };
    for (const [k, v] of Object.entries(nums)) {
      if (!Number.isFinite(v) || v <= 0) {
        setLocalError(`Please enter a valid ${k}`);
        return;
      }
    }
    setLocalError(null);
    onSubmit(nums);
  }

  return (
    <div className="flex flex-col gap-4">
      {fields.map((f) => (
        <label key={f.label} className="flex flex-col gap-1">
          <span className="text-sm font-medium text-foreground/70">{f.label}</span>
          <div className="flex items-center rounded-xl border-2 border-transparent bg-white px-4 focus-within:border-brand/40">
            <input
              type="number"
              inputMode="numeric"
              aria-label={f.label}
              value={f.value}
              min={f.min}
              max={f.max}
              onChange={(e) => f.set(e.target.value)}
              className="flex-1 bg-transparent py-3 outline-none"
              placeholder="—"
            />
            <span className="text-sm text-foreground/40">{f.unit}</span>
          </div>
        </label>
      ))}
      {localError && <p className="text-sm text-red-500">{localError}</p>}
      <button
        onClick={handleSubmit}
        disabled={busy}
        className="mt-2 rounded-full bg-brand py-3.5 font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
      >
        {busy ? "Saving…" : "Continue"}
      </button>
    </div>
  );
}
