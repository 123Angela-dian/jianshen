import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";

interface TestAssessmentData {
  gender?: string;
  goal?: string;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  targetWeightKg?: number;
  workoutFrequency?: string;
}

interface TestResponseData {
  sessionId: string;
  currentStep?: string;
  readyToSubmit?: boolean;
  status?: string;
  transactionId?: string;
  alreadyActive?: boolean;
  isMember?: boolean;
  requiresUpgrade?: boolean;
  bmi?: number;
  projectionCurve: unknown[];
  predictedDate?: string;
  recommendedCalories?: number;
  data: TestAssessmentData;
  [key: string]: unknown;
}

interface TestErrorData {
  code?: string;
  details: {
    missing?: string[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

interface TestResponseBody {
  data: TestResponseData;
  error: TestErrorData;
}

// 直接以 NextRequest 调用路由 handler(无需起 HTTP 服务器)
export function req(
  method: string,
  path: string,
  opts: { sessionId?: string; body?: unknown } = {},
): NextRequest {
  const headers = new Headers();
  if (opts.sessionId) headers.set("x-session-id", opts.sessionId);
  const init: { method: string; headers: Headers; body?: string } = { method, headers };
  if (opts.body !== undefined) {
    headers.set("content-type", "application/json");
    init.body = JSON.stringify(opts.body);
  }
  return new NextRequest(`http://localhost${path}`, init);
}

export async function readRes(
  res: Response,
): Promise<{ status: number; body: TestResponseBody }> {
  return { status: res.status, body: await res.json() };
}

/** 清空所有表,保证用例间隔离 */
export async function resetDb(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "AssessmentResult","Assessment","Subscription","User" RESTART IDENTITY CASCADE;',
  );
}

export { prisma };
