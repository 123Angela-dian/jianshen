"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ProjectionChart from "@/components/ProjectionChart";
import { clearStoredSessionId, getResult, pay, type ResultData } from "@/lib/client-api";
import { BMI_LABELS } from "@/lib/funnel-content";

export default function ResultPage() {
  const router = useRouter();
  const [result, setResult] = useState<ResultData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [paying, setPaying] = useState(false);

  function load() {
    getResult()
      .then(setResult)
      .catch((e) => {
        if (e?.status === 404) router.replace("/quiz");
        else setError("Couldn't load your results.");
      });
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleUnlock() {
    setPaying(true);
    try {
      await pay("premium_monthly");
      const fresh = await getResult();
      setResult(fresh);
      setShowPaywall(false);
    } catch {
      setError("Payment failed. Please try again.");
    } finally {
      setPaying(false);
    }
  }

  function handleRetake() {
    clearStoredSessionId();
    router.push("/quiz");
  }

  if (error) {
    return (
      <main className="flex flex-1 items-center justify-center px-6 text-center">
        <p className="text-red-500">{error}</p>
      </main>
    );
  }

  if (!result) {
    return (
      <main className="flex flex-1 items-center justify-center px-6 text-center">
        <p className="text-foreground/50">Loading your plan…</p>
      </main>
    );
  }

  const bmiInfo = BMI_LABELS[result.bmiCategory] ?? { label: result.bmiCategory, color: "#666" };

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-6 py-8" data-testid="result-page">
      <h1 className="text-2xl font-bold">Your personalized plan 🎉</h1>
      <p className="mt-1 text-foreground/60">Here&apos;s what we found from your assessment.</p>

      {/* BMI — visible to everyone (teaser) */}
      <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-sm text-foreground/50">Your BMI</p>
            <p className="text-4xl font-extrabold">{result.bmi}</p>
          </div>
          <span
            className="rounded-full px-3 py-1 text-sm font-semibold text-white"
            style={{ backgroundColor: bmiInfo.color }}
          >
            {bmiInfo.label}
          </span>
        </div>
        <p className="mt-3 text-sm text-foreground/60">
          Goal: <strong>{result.goal?.replace("_", " ")}</strong> · {result.currentWeightKg}kg →{" "}
          {result.targetWeightKg}kg
        </p>
      </section>

      {/* Member: full plan */}
      {result.isMember ? (
        <div data-testid="full-result" className="mt-6 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Daily calories" value={`${result.recommendedCalories} kcal`} />
            <Stat
              label="Goal by"
              value={
                result.predictedDate
                  ? new Date(result.predictedDate).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "—"
              }
            />
            <Stat label="BMR" value={`${result.bmr} kcal`} />
            <Stat label="TDEE" value={`${result.tdee} kcal`} />
          </div>
          <section className="rounded-2xl bg-white p-6 shadow-sm" data-testid="projection-chart">
            <p className="mb-2 font-semibold">Your projected progress</p>
            {result.projectionCurve && <ProjectionChart points={result.projectionCurve} />}
          </section>
          <p className="text-center text-sm text-green-600">✓ Premium unlocked</p>
        </div>
      ) : (
        /* Non-member: locked teaser */
        <div className="mt-6" data-testid="locked-result">
          <div className="relative overflow-hidden rounded-2xl bg-white p-6 shadow-sm">
            <div className="pointer-events-none select-none blur-sm">
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Daily calories" value="•••• kcal" />
                <Stat label="Goal by" value="••• ••, ••••" />
              </div>
              <div className="mt-4 h-32 rounded-xl bg-gradient-to-br from-brand/20 to-brand/5" />
            </div>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/40">
              <span className="text-3xl">🔒</span>
              <p className="px-6 text-center text-sm font-medium">
                {result.lockedInsights?.message}
              </p>
              <button
                data-testid="open-paywall"
                onClick={() => setShowPaywall(true)}
                className="rounded-full bg-brand px-6 py-3 font-semibold text-white shadow-lg shadow-brand/30 hover:bg-brand-dark"
              >
                Unlock my full plan
              </button>
            </div>
          </div>
        </div>
      )}

      {showPaywall && (
        <Paywall paying={paying} onClose={() => setShowPaywall(false)} onPay={handleUnlock} />
      )}

      <button
        type="button"
        data-testid="retake-quiz"
        onClick={handleRetake}
        className="mt-8 w-full rounded-full border border-foreground/15 bg-white px-5 py-3 font-semibold text-foreground transition hover:border-brand/40 hover:text-brand"
      >
        Take the assessment again
      </button>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-xs text-foreground/50">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
    </div>
  );
}

function Paywall({
  paying,
  onClose,
  onPay,
}: {
  paying: boolean;
  onClose: () => void;
  onPay: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" data-testid="paywall">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-4 text-center">
          <h2 className="text-xl font-bold">Unlock your full plan ✨</h2>
          <p className="mt-1 text-sm text-foreground/60">
            Get your exact calorie target, goal date, and weekly projection.
          </p>
        </div>

        <ul className="mb-5 space-y-2 text-sm">
          {[
            "Personalized daily calorie target",
            "Predicted goal-achievement date",
            "Week-by-week weight projection",
            "Adaptive plan as you progress",
          ].map((b) => (
            <li key={b} className="flex items-center gap-2">
              <span className="text-green-500">✓</span> {b}
            </li>
          ))}
        </ul>

        <div className="mb-4 rounded-2xl border-2 border-brand bg-brand/5 p-4 text-center">
          <p className="text-sm text-foreground/60">Premium</p>
          <p className="text-2xl font-extrabold">
            $9.99<span className="text-base font-normal text-foreground/50">/mo</span>
          </p>
          <p className="text-xs text-foreground/50">Cancel anytime · 7-day money-back</p>
        </div>

        <button
          data-testid="confirm-pay"
          onClick={onPay}
          disabled={paying}
          className="w-full rounded-full bg-brand py-3.5 font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
        >
          {paying ? "Processing…" : "Start my plan — $9.99/mo"}
        </button>
        <button
          onClick={onClose}
          disabled={paying}
          className="mt-2 w-full py-2 text-sm text-foreground/50 hover:text-foreground"
        >
          Maybe later
        </button>
        <p className="mt-3 text-center text-xs text-foreground/40">
          🔒 Simulated checkout — no real charge (demo).
        </p>
      </div>
    </div>
  );
}
