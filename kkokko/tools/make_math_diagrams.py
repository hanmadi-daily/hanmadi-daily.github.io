#!/usr/bin/env python3
"""오늘의 수학 상식 삽화를 한글 글꼴로 다시 그립니다.

나눔고딕(또는 Noto Sans CJK KR)이 없으면 한글이 □□□ 로 깨지므로,
글꼴을 찾지 못하면 바로 멈춥니다.
"""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "img"
W, H = 1200, 675
BG = (247, 241, 228)
INK = (16, 47, 54)
TEAL = (11, 122, 114)
CORAL = (226, 74, 59)
GOLD = (184, 116, 26)
CREAM = (255, 250, 240)
LINE = (197, 176, 140)

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf",
    "/usr/share/fonts/truetype/nanum/NanumGothic.ttf",
    "/usr/share/fonts/truetype/nanum/NanumBarunGothicBold.ttf",
    "/usr/share/fonts/truetype/nanum/NanumBarunGothic.ttf",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
]


def font_path(bold=False):
    order = FONT_CANDIDATES if not bold else (
        [p for p in FONT_CANDIDATES if "Bold" in p] + FONT_CANDIDATES
    )
    for path in order:
        if os.path.exists(path):
            return path
    raise SystemExit("한글 글꼴(나눔고딕 또는 Noto Sans CJK KR)을 찾지 못했습니다.")


def load_font(size, bold=False):
    path = font_path(bold)
    if path.endswith(".ttc"):
        # Noto Sans CJK KR is typically index 1 in the TTC, but try a few.
        last = None
        for idx in (1, 0, 2, 3):
            try:
                font = ImageFont.truetype(path, size=size, index=idx)
                # Probe a Hangul glyph.
                if font.getmask("한").getbbox():
                    return font
            except Exception as err:  # noqa: BLE001
                last = err
        raise SystemExit(f"한글 글꼴을 열지 못했습니다: {last}")
    return ImageFont.truetype(path, size=size)


def new_canvas():
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((28, 28, W - 28, H - 28), radius=28, outline=LINE, width=4)
    return img, draw


def text(draw, xy, s, size=36, fill=INK, bold=False, anchor="lt"):
    draw.text(xy, s, font=load_font(size, bold=bold), fill=fill, anchor=anchor)


def save(img, name):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    img.save(path, "WEBP", quality=86, method=6)
    print("wrote", path)


def draw_20261224():
    img, d = new_canvas()
    text(d, (W // 2, 78), "구슬 아홉, 저울 두 번", 44, TEAL, True, "mt")
    # nine marbles, one lighter
    colors = [TEAL] * 9
    colors[4] = (232, 168, 74)
    for i, col in enumerate(colors):
        x = 150 + (i % 5) * 78
        y = 210 + (i // 5) * 88
        d.ellipse((x, y, x + 58, y + 58), fill=col, outline=INK, width=3)
    text(d, (150, 400), "가벼운 구슬 하나", 28, GOLD, True)
    # balance
    cx, cy = 860, 300
    d.line((cx, cy - 90, cx, cy + 70), fill=INK, width=8)
    d.polygon([(cx - 70, cy + 70), (cx + 70, cy + 70), (cx + 40, cy + 108), (cx - 40, cy + 108)], fill=TEAL)
    d.line((cx - 150, cy - 70, cx + 150, cy - 70), fill=INK, width=8)
    d.polygon([(cx - 150, cy - 70), (cx - 190, cy + 10), (cx - 110, cy + 10)], outline=INK)
    d.polygon([(cx + 150, cy - 70), (cx + 110, cy + 10), (cx + 190, cy + 10)], outline=INK)
    d.arc((cx - 190, cy - 10, cx - 110, cy + 50), 0, 180, fill=INK, width=4)
    d.arc((cx + 110, cy - 10, cx + 190, cy + 50), 0, 180, fill=INK, width=4)
    text(d, (860, 470), "양팔 저울은 두 번만", 30, CORAL, True, "mt")
    text(d, (W // 2, 600), "세 개씩 나누어 가벼운 쪽을 가려요", 30, INK, False, "mt")
    save(img, "math-20261224.webp")


def draw_20261225():
    img, d = new_canvas()
    text(d, (W // 2, 74), "달력의 크리스마스는 왜 12월 25일일까", 40, TEAL, True, "mt")
    # calendar card
    d.rounded_rectangle((90, 140, 560, 560), radius=24, fill=CREAM, outline=TEAL, width=5)
    d.rounded_rectangle((90, 140, 560, 220), radius=24, fill=TEAL)
    d.rectangle((90, 190, 560, 220), fill=TEAL)
    text(d, (325, 180), "12월", 40, (255, 255, 255), True, "mm")
    days = ["일", "월", "화", "수", "목", "금", "토"]
    for i, name in enumerate(days):
        text(d, (130 + i * 60, 250), name, 22, GOLD, True, "mm")
    # Dec 2026 starts on Tuesday
    start = 2
    for day in range(1, 32):
        idx = start + day - 1
        r, c = divmod(idx, 7)
        x = 130 + c * 60
        y = 300 + r * 48
        if day == 25:
            d.ellipse((x - 22, y - 22, x + 22, y + 22), fill=CORAL)
            text(d, (x, y), str(day), 24, (255, 255, 255), True, "mm")
        else:
            text(d, (x, y), str(day), 22, INK, False, "mm")
    # sun / day length
    d.ellipse((760, 180, 980, 400), fill=(255, 214, 102), outline=GOLD, width=5)
    for ang in range(0, 360, 30):
        import math
        rad = math.radians(ang)
        x1 = 870 + int(130 * math.cos(rad))
        y1 = 290 + int(130 * math.sin(rad))
        x2 = 870 + int(158 * math.cos(rad))
        y2 = 290 + int(158 * math.sin(rad))
        d.line((x1, y1, x2, y2), fill=GOLD, width=6)
    text(d, (870, 470), "낮이 다시 길어지는 무렵", 30, CORAL, True, "mt")
    text(d, (870, 530), "한 해의 끝자락 축일", 28, INK, False, "mt")
    save(img, "math-20261225.webp")


def draw_20261226():
    img, d = new_canvas()
    text(d, (W // 2, 80), "백 년씩 떨어진 세 해", 44, TEAL, True, "mt")
    years = [("1392", "가"), ("1492", "나"), ("1592", "다")]
    for i, (year, lab) in enumerate(years):
        x = 140 + i * 340
        d.rounded_rectangle((x, 200, x + 260, 430), radius=22, fill=CREAM, outline=TEAL, width=5)
        text(d, (x + 130, 280), year, 56, INK, True, "mm")
        text(d, (x + 130, 370), lab + " 해의 사건", 28, GOLD, True, "mm")
    text(d, (W // 2, 530), "숫자만 보면 백 년 간격이에요", 32, CORAL, True, "mt")
    text(d, (W // 2, 590), "해와 사건을 짝지어 보세요", 28, INK, False, "mt")
    save(img, "math-20261226.webp")


def draw_20261227():
    img, d = new_canvas()
    text(d, (W // 2, 80), "앞의 두 수를 더하면 다음 수", 42, TEAL, True, "mt")
    seq = [1, 1, 2, 3, 5, 8, 13]
    for i, n in enumerate(seq):
        x = 90 + i * 155
        d.rounded_rectangle((x, 230, x + 120, 370), radius=18, fill=CREAM, outline=TEAL, width=4)
        text(d, (x + 60, 300), str(n), 48, CORAL if i >= 5 else INK, True, "mm")
        if i < len(seq) - 1:
            text(d, (x + 138, 300), "→", 36, GOLD, True, "mm")
    text(d, (W // 2, 470), "1, 1, 2, 3, 5, 8처럼 이어져요", 32, INK, True, "mt")
    text(d, (W // 2, 540), "꽃잎이나 솔방울에서도 비슷한 수가 보여요", 28, GOLD, False, "mt")
    save(img, "math-20261227.webp")


def draw_20261228():
    img, d = new_canvas()
    text(d, (W // 2, 80), "세 사건을 일어난 차례로", 44, TEAL, True, "mt")
    cards = [("가", "첫 번째 사건"), ("나", "두 번째 사건"), ("다", "세 번째 사건")]
    for i, (lab, cap) in enumerate(cards):
        x = 120 + i * 350
        d.rounded_rectangle((x, 200, x + 280, 430), radius=22, fill=CREAM, outline=TEAL, width=5)
        d.ellipse((x + 100, 230, x + 180, 310), fill=CORAL)
        text(d, (x + 140, 270), lab, 40, (255, 255, 255), True, "mm")
        text(d, (x + 140, 370), cap, 28, INK, True, "mm")
        if i < 2:
            text(d, (x + 315, 310), "→", 40, GOLD, True, "mm")
    text(d, (W // 2, 530), "숫자만 외우면 앞뒤가 바뀌기 쉬워요", 30, INK, False, "mt")
    text(d, (W // 2, 590), "일어난 차례가 바른 보기를 골라 보세요", 28, GOLD, True, "mt")
    save(img, "math-20261228.webp")


def draw_20261229():
    img, d = new_canvas()
    text(d, (W // 2, 78), "신문고는 왜 북이었을까", 44, TEAL, True, "mt")
    # drum
    d.ellipse((430, 180, 770, 300), fill=(196, 122, 62), outline=INK, width=5)
    d.rectangle((430, 240, 770, 430), fill=(168, 96, 48), outline=INK, width=5)
    d.ellipse((430, 370, 770, 490), fill=(214, 150, 82), outline=INK, width=5)
    d.ellipse((500, 205, 700, 275), fill=(232, 196, 140), outline=INK, width=3)
    text(d, (600, 560), "북소리는 멀리까지 퍼져요", 32, CORAL, True, "mt")
    text(d, (180, 250), "궁궐 앞", 30, TEAL, True)
    text(d, (860, 250), "억울한 일을", 30, TEAL, True)
    text(d, (860, 300), "알리는 북", 30, TEAL, True)
    save(img, "math-20261229.webp")


def draw_20261230():
    img, d = new_canvas()
    text(d, (W // 2, 78), "가짜 동전 하나, 저울 한 번", 42, TEAL, True, "mt")
    for i, lab in enumerate(["가", "나", "다"]):
        x = 160 + i * 160
        d.ellipse((x, 200, x + 110, 310), fill=(232, 196, 90), outline=INK, width=4)
        text(d, (x + 55, 255), lab, 36, INK, True, "mm")
    text(d, (240, 350), "둘은 같고, 하나만 가벼워요", 28, GOLD, True)
    cx, cy = 860, 320
    d.line((cx, cy - 90, cx, cy + 70), fill=INK, width=8)
    d.polygon([(cx - 70, cy + 70), (cx + 70, cy + 70), (cx + 40, cy + 108), (cx - 40, cy + 108)], fill=TEAL)
    d.line((cx - 150, cy - 70, cx + 150, cy - 70), fill=INK, width=8)
    d.arc((cx - 190, cy - 10, cx - 110, cy + 50), 0, 180, fill=INK, width=4)
    d.arc((cx + 110, cy - 10, cx + 190, cy + 50), 0, 180, fill=INK, width=4)
    text(d, (860, 500), "저울은 딱 한 번", 30, CORAL, True, "mt")
    text(d, (W // 2, 600), "두 개를 올려 가벼운 쪽을 가려요", 30, INK, False, "mt")
    save(img, "math-20261230.webp")


def draw_20261231():
    img, d = new_canvas()
    text(d, (W // 2, 78), "1년은 왜 365일일까", 44, TEAL, True, "mt")
    d.rounded_rectangle((120, 170, 620, 540), radius=24, fill=CREAM, outline=TEAL, width=5)
    text(d, (370, 230), "한 해 달력", 34, TEAL, True, "mm")
    text(d, (370, 330), "365일", 72, CORAL, True, "mm")
    text(d, (370, 430), "남는 시간은 모아 두었다가", 26, INK, False, "mm")
    text(d, (370, 480), "4년마다 하루를 더해요", 26, INK, False, "mm")
    d.ellipse((760, 200, 1040, 480), outline=GOLD, width=10)
    d.pieslice((760, 200, 1040, 480), start=300, end=20, fill=(255, 214, 102))
    text(d, (900, 340), "지구가", 28, INK, True, "mm")
    text(d, (900, 385), "한 바퀴", 28, INK, True, "mm")
    text(d, (900, 560), "약 365일 하고도 조금 더", 28, GOLD, True, "mt")
    save(img, "math-20261231.webp")


def main():
    # Fail fast if Hangul cannot be drawn.
    probe = Image.new("RGB", (200, 80), BG)
    draw = ImageDraw.Draw(probe)
    draw.text((10, 10), "한글확인", font=load_font(36, bold=True), fill=INK)
    draw_20261224()
    draw_20261225()
    draw_20261226()
    draw_20261227()
    draw_20261228()
    draw_20261229()
    draw_20261230()
    draw_20261231()


if __name__ == "__main__":
    main()
