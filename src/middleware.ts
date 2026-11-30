import { NextResponse, type NextRequest } from "next/server";

/**
 * 원치 않는 로봇 차단 — robots.txt 를 무시하는 수집기(SEO·AI 학습·대량 크롤러)를 화면 요청에서 403 으로 막는다.
 * 검색엔진(구글·네이버·빙·다음)과 링크 미리보기 로봇, 실제 사용자는 그대로 통과한다.
 * AI 검색 로봇(OAI-SearchBot·ChatGPT-User·PerplexityBot·Perplexity-User·Claude-SearchBot·Claude-User)도 통과 —
 * AI 답변에 보스콜이 소개되도록. AI 학습용 수집기(GPTBot·ClaudeBot·CCBot 등)는 계속 막는다.
 * API·정적 파일·로그인 경로는 검사하지 않는다(정기 실행 curl, 서버 호출 보호).
 */
const BLOCKED = new RegExp(
  [
    "AhrefsBot",
    "SemrushBot",
    "MJ12bot",
    "DotBot",
    "PetalBot",
    "Bytespider",
    "GPTBot",
    "ClaudeBot",
    "Claude-Web",
    "anthropic-ai",
    "CCBot",
    "Amazonbot",
    "Applebot-Extended",
    "Google-Extended",
    "meta-externalagent",
    "ImagesiftBot",
    "DataForSeoBot",
    "BLEXBot",
    "serpstatbot",
    "SeekportBot",
    "MegaIndex",
    "Barkrowler",
    "Sogou",
    "YandexBot",
    "Baiduspider",
    "HeadlessChrome",
    "PhantomJS",
    "python-requests",
    "python-urllib",
    "aiohttp",
    "Go-http-client",
    "Scrapy",
    "node-fetch",
    "axios",
    "libwww-perl",
    "Wget",
    "zgrab",
    "masscan",
    "Nmap",
  ].join("|"),
  "i",
);

/** 검색엔진 로봇 — 공식 주소가 아닌 곳으로 오면 공식 주소로 보낸다 */
const SEARCH_BOT = /Googlebot|Google-InspectionTool|Yeti|Bingbot|Daumoa|DuckDuckBot/i;
const OFFICIAL_HOST = "www.bosscallapp.com";

export function middleware(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BLOCKED.test(ua)) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  const host = (req.headers.get("host") ?? "").toLowerCase();
  if (host && host !== OFFICIAL_HOST && !host.startsWith("localhost")) {
    // 옛 주소(bosscall-ten.vercel.app)·배포별 주소는 검색 결과에서 빼고 공식 주소 하나만 남긴다.
    // 실제 사용자는 그대로 쓰게 두고(홈 화면 앱·알림 유지), 검색 로봇만 공식 주소로 영구 이동시킨다.
    if (SEARCH_BOT.test(ua)) {
      const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${OFFICIAL_HOST}`);
      return NextResponse.redirect(url, 301);
    }
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex");
    return res;
  }
  return NextResponse.next();
}

export const config = {
  // 화면 요청만 검사 — API, Next 정적 파일, 로그인 프록시, 확장자가 있는 파일(robots.txt·sitemap.xml·이미지·PDF 등)은 제외
  matcher: ["/((?!api/|_next/|__/|_vercel/|.*\\..*).*)"],
};
