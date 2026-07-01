import { ApiError, handle, ok, requireUser } from "@/lib/api";
import { fullResult, pickInputs, publicResult } from "@/lib/assessment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/result —— 结果页:按订阅状态差异化返回(非会员脱敏 / 会员完整)
export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const result = user.assessment?.result;
  if (!user.assessment || !result) {
    throw new ApiError(404, "RESULT_NOT_READY", "尚未完成测评,暂无结果");
  }

  const inputs = pickInputs(user.assessment);
  const isMember = user.subscription?.status === "active";

  return ok(isMember ? fullResult(result, inputs) : publicResult(result, inputs));
});
