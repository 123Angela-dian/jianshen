import { randomUUID } from "node:crypto";
import { ApiError, handle, ok, readJson, requireUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { paySchema } from "@/lib/schemas";

export const runtime = "nodejs";

// POST /api/pay —— 模拟支付回调:把订阅状态置为有效。幂等:重复调用不报错、不重复扣费。
export const POST = handle(async (req) => {
  const body = await readJson(req, paySchema);
  const user = await requireUser(req);
  if (!user.subscription) {
    throw new ApiError(409, "NO_SUBSCRIPTION", "该会话缺少订阅记录");
  }

  // 已是会员则原样返回(幂等),保留首次支付信息
  if (user.subscription.status === "active") {
    return ok({
      status: user.subscription.status,
      plan: user.subscription.plan,
      transactionId: user.subscription.transactionId,
      paidAt: user.subscription.paidAt,
      alreadyActive: true,
    });
  }

  const updated = await prisma.subscription.update({
    where: { userId: user.id },
    data: {
      status: "active",
      plan: body.plan ?? "premium_monthly",
      provider: body.provider ?? "mock",
      transactionId: `mock_${randomUUID()}`,
      paidAt: new Date(),
    },
  });

  return ok({
    status: updated.status,
    plan: updated.plan,
    transactionId: updated.transactionId,
    paidAt: updated.paidAt,
    alreadyActive: false,
  });
});
