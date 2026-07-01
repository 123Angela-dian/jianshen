import { handle, ok } from "@/lib/api";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

// POST /api/sessions —— 创建匿名会话(随机 UserID),同时初始化测评与订阅记录
export const POST = handle(async () => {
  const user = await prisma.user.create({
    data: {
      assessment: { create: {} },
      subscription: { create: {} },
    },
    include: { assessment: true },
  });

  return ok(
    {
      sessionId: user.id,
      currentStep: user.assessment!.currentStep,
      status: user.assessment!.status,
    },
    201,
  );
});
