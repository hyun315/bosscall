import { requireMember, requireUser } from "@/lib/server/auth";
import { appUrl, readJson, routeWithParams } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rateLimit";
import { requireId, requireRecord } from "@/lib/validation";
import { issueDriverLink, revokeDriverLink } from "@/services/server/driverLinks";

/** 기사 바로가기 링크 발급·재발급 — Owner 전용. 이전 링크는 즉시 무효 */
export const POST = routeWithParams<{ driverId: string }>(async (req, params) => {
  const user = await requireUser(req);
  await rateLimit(user.uid, "driver_link", 20, 3600);
  const body = requireRecord(await readJson(req));
  const groupId = requireId(body.groupId, "field.group");
  await requireMember(groupId, user.uid, ["OWNER"]);
  const { token } = await issueDriverLink(groupId, requireId(params.driverId, "field.driver"), user.uid);
  return { url: appUrl(`/d/${token}`) };
});

/** 기사 바로가기 링크 해제 — Owner 전용 */
export const DELETE = routeWithParams<{ driverId: string }>(async (req, params) => {
  const user = await requireUser(req);
  const groupId = requireId(new URL(req.url).searchParams.get("groupId"), "field.group");
  await requireMember(groupId, user.uid, ["OWNER"]);
  await revokeDriverLink(groupId, requireId(params.driverId, "field.driver"), user.uid);
  return { ok: true };
});
