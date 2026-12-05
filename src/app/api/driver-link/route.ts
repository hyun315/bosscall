import { readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rateLimit";
import { requireRecord, requireString } from "@/lib/validation";
import { redeemDriverLink } from "@/services/server/driverLinks";

/**
 * 기사 바로가기 링크 열기 — 로그인 없이 호출한다 (링크 자체가 비밀번호 역할).
 * WhatsApp 미리보기 로봇이 링크를 열어도 이 API는 화면에서 POST 로만 부르므로 연결되지 않는다.
 */
export const POST = route(async (req) => {
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0]!.trim().replace(/[^0-9a-zA-Z]/g, "_");
  await rateLimit(`ip_${ip}`, "driver_link_open", 30, 600);
  const body = requireRecord(await readJson(req));
  const token = requireString(body.token, "field.link", { max: 64 });
  return redeemDriverLink(token);
});
