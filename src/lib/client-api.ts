"use client";

// 浏览器端 API 客户端:自动注入 x-session-id,统一错误处理。

import type { FunnelStep } from "./assessment";

const SESSION_KEY = "ah_session_id";

export class ClientApiError extends Error {
  constructor(
    message: string,
    public code?: string,
    public status?: number,
  ) {
    super(message);
  }
}

export function getStoredSessionId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(SESSION_KEY);
}

function storeSessionId(id: string): void {
  window.localStorage.setItem(SESSION_KEY, id);
}

export function clearStoredSessionId(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const sessionId = getStoredSessionId();
  if (sessionId) headers.set("x-session-id", sessionId);
  if (init?.body) headers.set("content-type", "application/json");

  const res = await fetch(path, { ...init, headers });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = payload?.error ?? {};
    throw new ClientApiError(err.message ?? "请求失败", err.code, res.status);
  }
  return payload.data as T;
}

export interface ProgressData {
  sessionId: string;
  status: "in_progress" | "completed";
  currentStep: FunnelStep;
  readyToSubmit: boolean;
  data: {
    gender: string | null;
    goal: string | null;
    age: number | null;
    heightCm: number | null;
    weightKg: number | null;
    targetWeightKg: number | null;
    workoutFrequency: string | null;
  };
  subscriptionStatus: string;
}

export interface ResultData {
  isMember: boolean;
  requiresUpgrade: boolean;
  bmi: number;
  bmiCategory: string;
  goal: string | null;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  bmr?: number;
  tdee?: number;
  recommendedCalories?: number;
  predictedDate?: string;
  projectionCurve?: { week: number; weightKg: number; date: string }[];
  lockedInsights?: { projectionWeeks: number; message: string };
}

/** 确保有可用会话:已有则校验,失效则新建 */
export async function ensureSession(): Promise<ProgressData> {
  const existing = getStoredSessionId();
  if (existing) {
    try {
      return await api<ProgressData>("/api/assessment");
    } catch {
      // 会话失效,落到新建
    }
  }
  const created = await api<{ sessionId: string }>("/api/sessions", { method: "POST" });
  storeSessionId(created.sessionId);
  return api<ProgressData>("/api/assessment");
}

export const getProgress = () => api<ProgressData>("/api/assessment");

export const saveStep = (step: string, data: Record<string, unknown>) =>
  api<ProgressData>("/api/assessment", {
    method: "PATCH",
    body: JSON.stringify({ step, data }),
  });

export const submitAssessment = () =>
  api<{ status: string; resultId: string; bmi: number }>("/api/assessment/submit", {
    method: "POST",
  });

export const getResult = () => api<ResultData>("/api/result");

export const pay = (plan?: string) =>
  api<{ status: string; plan: string; transactionId: string }>("/api/pay", {
    method: "POST",
    body: JSON.stringify(plan ? { plan } : {}),
  });
