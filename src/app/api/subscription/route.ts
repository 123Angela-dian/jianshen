import { handle, ok, requireUser } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/subscription —— 查询当前会话订阅状态(辅助)
export const GET = handle(async (req) => {
  const user = await requireUser(req);
  return ok({
    status: user.subscription?.status ?? "none",
    plan: user.subscription?.plan ?? null,
    paidAt: user.subscription?.paidAt ?? null,
  });
});
