import { NextRequest, NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { HealthInputError } from "./health";

/** 受控的 API 错误,被 handle() 统一转成结构化响应 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** 成功响应统一包一层 { data } */
export function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

/** 失败响应统一包一层 { error } */
export function fail(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): NextResponse {
  return NextResponse.json({ error: { code, message, details } }, { status });
}

/** 解析并校验 JSON body;失败抛 ApiError(400) */
export async function readJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "请求体不是合法 JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "请求参数校验失败", parsed.error.issues);
  }
  return parsed.data;
}

/** 从 header 取 sessionId,缺失抛 401 */
export function getSessionId(req: NextRequest): string {
  const id = req.headers.get("x-session-id");
  if (!id) {
    throw new ApiError(401, "NO_SESSION", "缺少 x-session-id 请求头");
  }
  return id;
}

export type LoadedUser = Prisma.UserGetPayload<{
  include: {
    assessment: { include: { result: true } };
    subscription: true;
  };
}>;

/** 校验会话并加载用户(含测评与订阅);不存在抛 404 */
export async function requireUser(req: NextRequest): Promise<LoadedUser> {
  const sessionId = getSessionId(req);
  const user = await prisma.user.findUnique({
    where: { id: sessionId },
    include: {
      assessment: { include: { result: true } },
      subscription: true,
    },
  });
  if (!user) {
    throw new ApiError(404, "SESSION_NOT_FOUND", "会话不存在或已过期");
  }
  return user;
}

/** 路由包装:统一异常 -> 结构化响应 */
export function handle(
  fn: (req: NextRequest) => Promise<NextResponse>,
): (req: NextRequest) => Promise<NextResponse> {
  return async (req: NextRequest) => {
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof ApiError) {
        return fail(e.status, e.code, e.message, e.details);
      }
      if (e instanceof ZodError) {
        return fail(400, "VALIDATION_ERROR", "请求参数校验失败", e.issues);
      }
      if (e instanceof HealthInputError) {
        return fail(400, "INVALID_INPUT", e.message, { field: e.field });
      }
      console.error("[API] 未处理异常:", e);
      return fail(500, "INTERNAL_ERROR", "服务器内部错误");
    }
  };
}
