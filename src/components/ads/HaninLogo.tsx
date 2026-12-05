/**
 * 자카르타 한인업소록 심볼 — 펼친 책 + 위치 핀 (업소록 CI, 2026-12).
 * 색: 진한 주황 #C77A17 · 밝은 주황 #E3A04A · 핀 BossCall 파랑 #1479C9 + 청록 #55B8A5.
 * 한인업소록 광고 배너에서만 쓴다.
 */
export const HANIN_COLORS = {
  orange: "#C77A17",
  orangeLight: "#E3A04A",
  green: "#12291D",
} as const;

export function HaninLogo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 100" className={className} role="img" aria-label="자카르타 한인업소록">
      {/* 뒤 페이지 가장자리 */}
      <path d="M110 16V74" stroke={HANIN_COLORS.orangeLight} strokeWidth="5" strokeLinecap="round" fill="none" />
      {/* 왼쪽 페이지 */}
      <path d="M8 16Q8 8 16 8Q40 7 56 20V86Q40 75 16 77Q8 77 8 70Z" fill={HANIN_COLORS.orange} />
      {/* 오른쪽 페이지 */}
      <path d="M62 20Q78 7 96 8Q103 8 103 15V70Q103 77 96 77Q78 76 62 86Z" fill={HANIN_COLORS.orangeLight} />
      {/* 받침 */}
      <path d="M8 92H112" stroke={HANIN_COLORS.orange} strokeWidth="6" strokeLinecap="round" />
      {/* 위치 핀 */}
      <path
        d="M82.5 62L71.8 46.3A13 13 0 1 1 93.2 46.3Z"
        fill="#1479C9"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="82.5" cy="39" r="5" fill="#55B8A5" />
    </svg>
  );
}
