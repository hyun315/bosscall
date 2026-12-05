"""BossCall CI (2026-12, 핀 + B + 탭 물결) — 로고·아이콘 파일 생성기.

이 스크립트가 로고의 원본입니다. 모양을 바꾸려면 여기 숫자를 고치고 다시 실행하세요.
  pip install fonttools brotli cairosvg
  npm pack @fontsource/inter@5 && tar xzf fontsource-inter-*.tgz   (Inter Bold 글꼴)
  python3 scripts/brand/gen_brand.py path/to/inter-latin-700-normal.woff

만드는 것: public/brand/*.svg, public/brand/png/*.png, public/icons/*,
그리고 src/components/brand/Logo.tsx 에 붙여 넣을 SYMBOL 좌표(화면에 출력).
"""
import io
import math
import os
import sys

import cairosvg
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
font = TTFont(sys.argv[1])
gs = font.getGlyphSet()
cmap = font.getBestCmap()
UPM = font["head"].unitsPerEm
CAP = font["OS/2"].sCapHeight

BLUE, NAVY, TEAL, WHITE = "#1479C9", "#102A43", "#55B8A5", "#FFFFFF"

# ---------- 심볼 기하 (기본 좌표: 가로 0~100, 세로 0~122) ----------
CX, CY, R, TIPY = 50, 42, 34, 100          # 핀 머리 원, 핀 끝
DISC_R = 22                                # 핀 안 흰 원
B_CAP = 25.0                               # 핀 안 B 글자 높이
RIP_CY, RIP_W = 105, 5.5                   # 물결 중심 높이, 선 굵기
RINGS = [(23, 6.5), (43, 13)]              # 물결 두 겹 (가로반지름, 세로반지름)
GAP = 6.0                                  # 핀과 물결 사이 띄움

_d = TIPY - CY
_phi = math.acos(R / _d)
LX, LY = CX - R * math.sin(_phi), CY + R * math.cos(_phi)
RX = CX + R * math.sin(_phi)
PIN = f"M{CX} {TIPY}L{LX:.2f} {LY:.2f}A{R} {R} 0 1 1 {RX:.2f} {LY:.2f}Z"


def _dist_to_pin(x, y):
    """핀 모양(원 + 삼각형)까지의 거리. 안쪽이면 0."""
    dc = math.hypot(x - CX, y - CY) - R
    tri = [(CX, TIPY), (LX, LY), (RX, LY)]

    def seg(px, py, ax, ay, bx, by):
        vx, vy = bx - ax, by - ay
        t = max(0, min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)))
        return math.hypot(px - ax - t * vx, py - ay - t * vy)

    def inside(px, py):
        s = 0
        for i in range(3):
            ax, ay = tri[i]
            bx, by = tri[(i + 1) % 3]
            c = (bx - ax) * (py - ay) - (by - ay) * (px - ax)
            s += 1 if c > 0 else -1
        return abs(s) == 3

    dt = 0 if inside(x, y) else min(seg(x, y, *tri[i], *tri[(i + 1) % 3]) for i in range(3))
    return max(0, min(dc, dt))


def ring_path(rx, ry):
    """핀과 겹치는 위쪽 부분을 비운 타원 호 (마스크 없이 어디서나 같게 보이도록)."""
    clear = GAP + RIP_W / 2 - 1.5
    # 위쪽(핀 쪽) 가운데에서 양옆으로 넓혀 가며 비울 각도를 찾는다
    t = 0.0
    while t < math.pi / 2:
        x = CX + rx * math.sin(t)
        y = RIP_CY - ry * math.cos(t)
        if _dist_to_pin(x, y) > clear:
            break
        t += 0.002
    sx, sy = CX + rx * math.sin(t), RIP_CY - ry * math.cos(t)   # 오른쪽 끝
    ex = CX - rx * math.sin(t)                                  # 왼쪽 끝
    large = 1 if t < math.pi / 2 else 0
    return f"M{sx:.2f} {sy:.2f}A{rx} {ry} 0 {large} 1 {ex:.2f} {sy:.2f}"


def b_path():
    bp = BoundsPen(gs)
    g = gs[cmap[ord("B")]]
    g.draw(bp)
    xmin, ymin, xmax, ymax = bp.bounds
    s = B_CAP / (ymax - ymin)
    x = CX - (xmax - xmin) * s / 2 - xmin * s + 0.6   # 눈으로 볼 때 가운데로 살짝
    base = CY + B_CAP / 2
    pen = SVGPathPen(gs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    g.draw(TransformPen(pen, (s, 0, 0, -s, x, base + ymin * s)))
    return pen.getCommands()


B_D = b_path()
RING_D = [ring_path(*r) for r in RINGS]


def symbol(pin=BLUE, disc=WHITE, letter=BLUE, ripple=TEAL, with_ripple=True):
    out = ""
    if with_ripple:
        out += (f'<g fill="none" stroke="{ripple}" stroke-width="{RIP_W}" stroke-linecap="round">'
                + "".join(f'<path d="{d}"/>' for d in RING_D) + "</g>")
    out += f'<path d="{PIN}" fill="{pin}"/>'
    out += f'<circle cx="{CX}" cy="{CY}" r="{DISC_R}" fill="{disc}"/>'
    out += f'<path d="{B_D}" fill="{letter}"/>'
    return out


def wordmark(x, base, cap, tracking=-0.01):
    s = cap / CAP
    pen = SVGPathPen(gs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    cx = 0.0
    for ch in "BossCall":
        g = cmap[ord(ch)]
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, x + cx, base)))
        cx += font["hmtx"][g][0] * s + tracking * UPM * s
    return pen.getCommands(), cx - tracking * UPM * s


def svg(w, h, body, bg=None, rx=0):
    b = f'<rect width="{w}" height="{h}" rx="{rx}" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" width="{w:g}" height="{h:g}">'
            f'<title>BossCall</title>{b}{body}</svg>\n')


def write(rel, text):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as f:
        f.write(text)


def png(rel_svg_text, rel_out, w=None, h=None):
    p = os.path.join(ROOT, rel_out)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    cairosvg.svg2png(bytestring=rel_svg_text.encode(), write_to=p, output_width=w, output_height=h)


# ---------- 로고 ----------
SYM_W, SYM_H, PAD = 100, 122, 6

def horizontal(dark):
    cap = 40
    _, tw = wordmark(0, 0, cap)
    tx = PAD + SYM_W + 14
    d, _ = wordmark(tx, PAD + 58 + cap / 2, cap)
    body = f'<g transform="translate({PAD},{PAD})">{symbol()}</g><path d="{d}" fill="{WHITE if dark else NAVY}"/>'
    return svg(round(tx + tw + PAD), SYM_H + 2 * PAD, body, NAVY if dark else None)


def vertical(dark):
    cap = 30
    _, tw = wordmark(0, 0, cap)
    W = max(tw, SYM_W) + 28
    base = 14 + SYM_H + 22 + cap
    d, _ = wordmark((W - tw) / 2, base, cap)
    body = (f'<g transform="translate({(W - SYM_W) / 2:.2f},14)">{symbol()}</g>'
            f'<path d="{d}" fill="{WHITE if dark else NAVY}"/>')
    return svg(round(W), round(base + 16), body, NAVY if dark else None)


def icon(size, k_ratio, rounded, fg=WHITE, bg=BLUE):
    """앱 아이콘: 파란 바탕 + 흰 핀 + 파란 원 + 흰 B (물결 없음). k_ratio = 핀 높이 / 아이콘 크기."""
    pin_top = CY - R
    k = size * k_ratio / (TIPY - pin_top)
    ox = size / 2 - CX * k
    oy = (size - (TIPY - pin_top) * k) / 2 - pin_top * k + size * 0.008
    body = (f'<g transform="translate({ox:.2f},{oy:.2f}) scale({k:.4f})">'
            + symbol(pin=fg, disc=bg, letter=fg, with_ripple=False) + "</g>")
    return svg(size, size, body, bg, rx=round(size * 0.225) if rounded else 0)


def badge(size=96):
    """안드로이드 알림 배지: 흰색 실루엣만(투명 바탕). B 는 뚫린 모양."""
    pin_top = CY - R
    k = size * 0.84 / (TIPY - pin_top)
    ox = size / 2 - CX * k
    oy = (size - (TIPY - pin_top) * k) / 2 - pin_top * k
    body = (f'<g transform="translate({ox:.2f},{oy:.2f}) scale({k:.4f})">'
            f'<path fill-rule="evenodd" fill="#fff" d="{PIN}M{CX - DISC_R} {CY}a{DISC_R} {DISC_R} 0 1 0 {2 * DISC_R} 0a{DISC_R} {DISC_R} 0 1 0 {-2 * DISC_R} 0Z"/>'
            f'<path d="{B_D}" fill="#fff"/></g>')
    return svg(size, size, body)


files = {
    "public/brand/bosscall-symbol.svg": svg(SYM_W, SYM_H, symbol()),
    "public/brand/bosscall-logo.svg": horizontal(False),
    "public/brand/bosscall-logo-dark.svg": horizontal(True),
    "public/brand/bosscall-logo-vertical.svg": vertical(False),
    "public/brand/bosscall-logo-vertical-dark.svg": vertical(True),
    "public/brand/bosscall-app-icon.svg": icon(1024, 0.56, True),
    "public/icons/icon.svg": icon(512, 0.56, True),
}
for rel, text in files.items():
    write(rel, text)

png(files["public/brand/bosscall-logo.svg"], "public/brand/png/bosscall-logo.png", h=512)
png(files["public/brand/bosscall-logo-dark.svg"], "public/brand/png/bosscall-logo-dark.png", h=512)
png(files["public/brand/bosscall-symbol.svg"], "public/brand/png/bosscall-symbol.png", h=1024)

png(icon(512, 0.56, True), "public/icons/icon-512.png")
png(icon(192, 0.56, True), "public/icons/icon-192.png")
png(icon(32, 0.62, True), "public/icons/favicon-32.png")
png(icon(512, 0.50, False), "public/icons/icon-maskable-512.png")   # 안전 영역(가운데 80%) 안
png(icon(180, 0.56, False), "public/icons/apple-touch-icon.png")    # iOS 가 모서리를 깎음
png(badge(96), "public/icons/badge-96.png")

# Logo.tsx 용 좌표 (심볼을 1.9배, (61,24) 로 옮긴 값을 그대로 씀)
print("SYMBOL for Logo.tsx: scale 1.9, translate(61,24)")
print("RING_D =", RING_D)
print("PIN =", PIN)
print("B_D =", B_D)
