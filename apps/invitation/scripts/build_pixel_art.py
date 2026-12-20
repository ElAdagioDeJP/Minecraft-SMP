"""Genera los sprites pixel-art de los divisores (safari y grove).

Uso: python scripts/build_pixel_art.py
Salida: public/images/safari/*.png y public/images/grove/*.png
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SAFARI = ROOT / "public" / "images" / "safari"
GROVE = ROOT / "public" / "images" / "grove"
SAFARI.mkdir(parents=True, exist_ok=True)
GROVE.mkdir(parents=True, exist_ok=True)

CLEAR = (0, 0, 0, 0)


def hexc(c: str, alpha: int = 255) -> tuple[int, int, int, int]:
    c = c.lstrip("#")
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), alpha)


class Canvas:
    def __init__(self, w: int, h: int):
        self.w, self.h = w, h
        self.img = Image.new("RGBA", (w, h), CLEAR)
        self.p = self.img.load()

    def px(self, x: int, y: int, c, a: int = 255):
        if 0 <= x < self.w and 0 <= y < self.h:
            if isinstance(c, str):
                c = hexc(c, a)
            elif a != 255:
                c = (c[0], c[1], c[2], a)
            self.p[x, y] = c

    def rect(self, x0: int, y0: int, x1: int, y1: int, c, a: int = 255):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.px(x, y, c, a)

    def hline(self, x0: int, x1: int, y: int, c, a: int = 255):
        for x in range(min(x0, x1), max(x0, x1) + 1):
            self.px(x, y, c, a)

    def vline(self, x: int, y0: int, y1: int, c, a: int = 255):
        for y in range(min(y0, y1), max(y0, y1) + 1):
            self.px(x, y, c, a)

    def line(self, x0: int, y0: int, x1: int, y1: int, c, thick: int = 1, a: int = 255):
        dx, dy = abs(x1 - x0), abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx - dy
        x, y = x0, y0
        while True:
            if thick <= 1:
                self.px(x, y, c, a)
            else:
                r = thick // 2
                for yy in range(y - r, y + (thick - 1 - r) + 1):
                    for xx in range(x - r, x + (thick - 1 - r) + 1):
                        self.px(xx, yy, c, a)
            if x == x1 and y == y1:
                break
            e2 = 2 * err
            if e2 > -dy:
                err -= dy
                x += sx
            if e2 < dx:
                err += dx
                y += sy

    def map(self, rows: list[str], palette: dict[str, str], ox: int = 0, oy: int = 0, flip: bool = False):
        for j, row in enumerate(rows):
            cols = list(row)
            if flip:
                cols = cols[::-1]
            for i, ch in enumerate(cols):
                if ch in palette:
                    self.px(ox + i, oy + j, palette[ch])

    def flip_x(self) -> "Canvas":
        out = Canvas(self.w, self.h)
        out.img = self.img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        out.p = out.img.load()
        return out

    def save(self, path: Path):
        self.img.save(path, optimize=True)


def sheet(frames: list[Canvas]) -> Canvas:
    w, h = frames[0].w, frames[0].h
    out = Canvas(w * len(frames), h)
    for i, f in enumerate(frames):
        out.img.paste(f.img, (i * w, 0))
    return out


# ---------------------------------------------------------------------------
# SAFARI
# ---------------------------------------------------------------------------

SAF = {
    "o": "#2a1a10", "d": "#5b3a22", "m": "#8a5a32", "l": "#b98246", "h": "#d9aa68",
    "r": "#e2b35c", "e": "#1b0f08",
    "O": "#f97316", "Y": "#fdba74", "N": "#7c2d12", "G": "#65a30d", "g": "#3f6212",
    "K": "#3f2a12",
    "wo": "#2b160a", "wd": "#6b3f1d", "wm": "#9a5f2c", "wl": "#d7a36a", "wh": "#f0c995",
    "bd": "#f59e0b", "by": "#fde68a",
    "v1": "#2f5d34", "v2": "#4f8a4a", "v3": "#86b85a",
}


def draw_orange(c: Canvas, x: int, y: int, small: bool = False):
    if not small:
        # 4x4 fruit + leaf/stem, drawn around top-left (x,y)
        c.rect(x, y, x + 3, y + 3, SAF["N"])
        c.px(x + 1, y + 1, SAF["Y"])
        c.px(x + 2, y + 1, SAF["O"])
        c.px(x + 1, y + 2, SAF["O"])
        c.px(x + 2, y + 2, SAF["O"])
        c.px(x + 3, y + 2, SAF["N"])
        c.px(x + 1, y, SAF["g"])
        c.px(x + 2, y, SAF["G"])
        c.px(x + 3, y, SAF["g"])
        c.px(x + 2, y - 1, SAF["K"])
    else:
        c.rect(x, y, x + 2, y + 2, SAF["N"])
        c.px(x + 1, y + 1, SAF["O"])
        c.px(x + 1, y, SAF["G"])
        c.px(x + 2, y, SAF["g"])


def capybara_frame(frame: int, baby: bool = False) -> Canvas:
    if not baby:
        c = Canvas(36, 20)
        bob = 1 if frame in (1, 3) else 0
        # shadow
        c.rect(7, 19, 31, 19, "#000000", 70)
        c.rect(10, 18, 28, 18, "#000000", 50)
        # legs: (x, lift)
        legs_far = [(7, 0), (21, 0)]
        legs_near = [(12, 0), (25, 0)]
        if frame == 0:
            legs_far = [(6, 0), (22, 0)]
            legs_near = [(13, 0), (24, 0)]
        elif frame == 1:
            legs_far = [(7, 0), (21, 1)]
            legs_near = [(12, 0), (25, 1)]
        elif frame == 2:
            legs_far = [(8, 0), (20, 0)]
            legs_near = [(11, 0), (26, 0)]
        else:
            legs_far = [(7, 1), (21, 0)]
            legs_near = [(12, 1), (25, 0)]

        def leg(x: int, lift: int, col: str):
            top = 14
            bot = 18 - lift
            c.rect(x - 1, top, x + 3, bot, SAF["o"])
            c.rect(x, top, x + 2, bot - 1, col)
            c.hline(x, x + 3, bot, SAF["o"])

        for x, lift in legs_far:
            leg(x, lift, SAF["d"])
        for x, lift in legs_near:
            leg(x, lift, SAF["m"])
        # body (bob affects top rows only via y offset of upper body)
        y0 = 5 + bob
        # outline / rounded body block
        c.rect(6, y0, 24, y0, SAF["o"])
        c.rect(4, y0 + 1, 26, y0 + 1, SAF["o"])
        c.rect(3, y0 + 2, 27, y0 + 8, SAF["o"])
        c.rect(4, y0 + 9, 26, y0 + 9, SAF["o"])
        c.rect(6, y0 + 10, 24, y0 + 10, SAF["o"])
        # fill
        c.rect(6, y0 + 1, 24, y0 + 2, SAF["l"])
        c.rect(4, y0 + 2, 26, y0 + 8, SAF["m"])
        c.rect(6, y0 + 2, 23, y0 + 3, SAF["l"])
        c.rect(8, y0 + 1, 20, y0 + 1, SAF["r"])
        c.rect(12, y0 + 1, 18, y0 + 1, SAF["l"])
        c.rect(5, y0 + 7, 24, y0 + 8, SAF["l"])
        c.rect(8, y0 + 8, 21, y0 + 9, SAF["h"])
        c.rect(13, y0 + 8, 18, y0 + 9, SAF["l"])
        c.rect(4, y0 + 3, 5, y0 + 6, SAF["d"])
        # head (slightly lower than body top)
        hy = 6 + bob
        c.rect(26, hy, 33, hy, SAF["o"])
        c.rect(25, hy + 1, 34, hy + 1, SAF["o"])
        c.rect(24, hy + 2, 35, hy + 8, SAF["o"])
        c.rect(25, hy + 9, 34, hy + 9, SAF["o"])
        c.rect(26, hy + 10, 33, hy + 10, SAF["o"])
        c.rect(26, hy + 1, 33, hy + 1, SAF["m"])
        c.rect(25, hy + 2, 34, hy + 8, SAF["m"])
        c.rect(27, hy + 2, 31, hy + 4, SAF["l"])
        c.rect(25, hy + 5, 27, hy + 8, SAF["d"])
        c.rect(31, hy + 3, 34, hy + 8, SAF["l"])
        c.rect(32, hy + 4, 34, hy + 8, SAF["h"])
        c.rect(27, hy + 9, 34, hy + 9, SAF["h"])
        # ear
        c.rect(26, hy - 1, 27, hy, SAF["o"])
        c.px(27, hy, SAF["m"])
        # eye / nostril / mouth
        c.rect(30, hy + 4, 30, hy + 5, SAF["e"])
        c.px(33, hy + 6, SAF["o"])
        c.px(32, hy + 8, SAF["o"])
        c.px(33, hy + 8, SAF["o"])
        # orange on head
        draw_orange(c, 28, y0 - 2)
        return c

    # baby 22x14
    c = Canvas(22, 14)
    bob = 1 if frame in (1, 3) else 0
    c.rect(3, 13, 19, 13, "#000000", 65)
    legs_far = [(3, 0), (12, 0)]
    legs_near = [(6, 0), (15, 0)]
    if frame == 0:
        legs_far = [(2, 0), (13, 0)]
        legs_near = [(7, 0), (14, 0)]
    elif frame == 1:
        legs_far = [(3, 0), (12, 1)]
        legs_near = [(6, 0), (15, 1)]
    elif frame == 2:
        legs_far = [(4, 0), (11, 0)]
        legs_near = [(5, 0), (16, 0)]
    else:
        legs_far = [(3, 1), (12, 0)]
        legs_near = [(6, 1), (15, 0)]

    def leg(x: int, lift: int, col: str):
        top = 9
        bot = 12 - lift
        c.rect(x - 1, top, x + 1, bot, SAF["o"])
        c.vline(x, top, bot - 1, col)
        c.hline(x - 1, x + 1, bot, SAF["o"])
        if lift == 0:
            c.px(x, bot - 1, col)

    for x, lift in legs_far:
        leg(x, lift, SAF["d"])
    for x, lift in legs_near:
        leg(x, lift, SAF["l"])
    y0 = 3 + bob
    c.rect(5, y0, 14, y0, SAF["o"])
    c.rect(3, y0 + 1, 16, y0 + 1, SAF["o"])
    c.rect(3, y0 + 2, 16, y0 + 5, SAF["o"])
    c.rect(4, y0 + 6, 15, y0 + 6, SAF["o"])
    c.rect(5, y0 + 1, 14, y0 + 2, SAF["l"])
    c.rect(4, y0 + 2, 15, y0 + 5, SAF["m"])
    c.rect(6, y0 + 1, 11, y0 + 1, SAF["r"])
    c.rect(5, y0 + 4, 14, y0 + 5, SAF["h"])
    c.rect(4, y0 + 2, 5, y0 + 4, SAF["d"])
    # big head
    hy = 3 + bob
    c.rect(15, hy, 19, hy, SAF["o"])
    c.rect(14, hy + 1, 20, hy + 7, SAF["o"])
    c.rect(15, hy + 8, 19, hy + 8, SAF["o"])
    c.rect(15, hy + 1, 19, hy + 2, SAF["m"])
    c.rect(14, hy + 2, 20, hy + 7, SAF["m"])
    c.rect(16, hy + 2, 18, hy + 4, SAF["l"])
    c.rect(14, hy + 4, 15, hy + 7, SAF["d"])
    c.rect(17, hy + 4, 20, hy + 7, SAF["l"])
    c.rect(19, hy + 4, 20, hy + 7, SAF["h"])
    c.rect(15, hy + 8, 19, hy + 8, SAF["h"])
    c.rect(16, hy - 1, 17, hy, SAF["o"])
    c.px(17, hy, SAF["m"])
    c.px(18, hy + 4, SAF["e"])
    c.px(19, hy + 6, SAF["o"])
    draw_orange(c, 16, y0 - 3, small=True)
    return c


def monkey_frame(frame: int, juvenile: bool = False) -> Canvas:
    if not juvenile:
        c = Canvas(28, 32)
        # short vine + hands anchor (hidden under canopy)
        c.vline(13, 0, 8, SAF["v1"])
        c.vline(14, 0, 8, SAF["v2"])
        c.px(15, 3, SAF["v3"])
        c.px(12, 5, SAF["v2"])
        # hand heights per frame (left hand x=11, right hand x=16)
        hand_l = [8, 9, 10, 9][frame]
        hand_r = [10, 9, 8, 9][frame]
        # arms: shoulder left ~ (11,14), right ~ (16,14)
        c.line(11, 14, 11, hand_l, SAF["wo"], 2)
        c.line(12, 14, 11, hand_l, SAF["wd"], 1)
        c.line(16, 14, 16, hand_r, SAF["wo"], 2)
        c.line(15, 14, 16, hand_r, SAF["wd"], 1)
        # hands
        c.px(10, hand_l, SAF["wo"]); c.px(11, hand_l, SAF["wh"]); c.px(12, hand_l, SAF["wo"])
        c.px(15, hand_r, SAF["wo"]); c.px(16, hand_r, SAF["wh"]); c.px(17, hand_r, SAF["wo"])
        # tail (behind body)
        tail_paths = {
            0: [(9, 20), (6, 21), (4, 24), (5, 27), (8, 28)],
            1: [(9, 20), (6, 21), (4, 23), (4, 26), (7, 28)],
            2: [(9, 20), (6, 20), (3, 22), (2, 25), (5, 28)],
            3: [(9, 20), (6, 21), (4, 23), (4, 26), (7, 28)],
        }
        path = tail_paths[frame]
        for i in range(len(path) - 1):
            c.line(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1], SAF["wo"], 2)
        for i in range(len(path) - 1):
            c.line(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1], SAF["wm"], 1)
        # legs
        leg_dx = [0, 1, 0, -1][frame]
        for lx, col in [(11, SAF["wd"]), (15, SAF["wm"])]:
            c.rect(lx - 1, 21, lx + 2, 27, SAF["wo"])
            c.rect(lx, 21, lx + 1, 26, col)
            c.hline(lx, lx + 2, 27, SAF["wo"])
            c.px(lx, 26, SAF["wh"]); c.px(lx + 1, 26, SAF["wh"])
        c.vline(11 - leg_dx, 22, 26, SAF["wo"])
        # body
        c.rect(9, 14, 18, 14, SAF["wo"])
        c.rect(8, 15, 19, 15, SAF["wo"])
        c.rect(8, 16, 19, 21, SAF["wo"])
        c.rect(9, 22, 18, 22, SAF["wo"])
        c.rect(10, 15, 17, 15, SAF["wd"])
        c.rect(9, 16, 18, 21, SAF["wm"])
        c.rect(12, 16, 16, 21, SAF["wl"])
        c.rect(12, 19, 16, 22, SAF["wh"])
        c.rect(9, 16, 10, 21, SAF["wd"])
        # head overlaps top of body
        c.rect(11, 9, 18, 9, SAF["wo"])
        c.rect(10, 10, 19, 10, SAF["wo"])
        c.rect(9, 11, 20, 15, SAF["wo"])
        c.rect(10, 16, 19, 16, SAF["wo"])
        c.rect(11, 17, 18, 17, SAF["wo"])
        c.rect(11, 10, 18, 16, SAF["wm"])
        c.rect(12, 12, 17, 16, SAF["wl"])
        c.rect(13, 13, 16, 16, SAF["wh"])
        # ears
        c.px(8, 13, SAF["wo"]); c.px(8, 14, SAF["wo"]); c.px(9, 13, SAF["wd"])
        c.px(21, 13, SAF["wo"]); c.px(21, 14, SAF["wo"]); c.px(20, 13, SAF["wd"])
        # bandana on forehead
        c.rect(10, 11, 19, 12, SAF["bd"])
        c.px(13, 11, SAF["by"]); c.px(14, 11, SAF["by"])
        c.px(10, 12, SAF["bd"]); c.px(19, 12, SAF["bd"])
        # bandana tails
        c.px(8, 12, SAF["bd"]); c.px(7, 13, SAF["bd"]); c.px(7, 14, "#b45309")
        # eyes
        c.px(13, 13, SAF["wo"]); c.px(13, 14, SAF["wo"])
        c.px(17, 13, SAF["wo"]); c.px(17, 14, SAF["wo"])
        c.px(16, 13, SAF["wl"])
        # hair tuft on head
        c.px(12, 9, SAF["wd"]); c.px(15, 9, SAF["wd"]); c.px(13, 10, SAF["wd"])
        return c

    # juvenile 22x26 (smaller, lighter fur)
    c = Canvas(22, 26)
    c.vline(10, 0, 7, SAF["v1"])
    c.vline(11, 0, 7, SAF["v2"])
    c.px(12, 3, SAF["v3"])
    hand_l = [7, 8, 9, 8][frame]
    hand_r = [9, 8, 7, 8][frame]
    c.line(9, 12, 9, hand_l, SAF["wo"], 2)
    c.line(13, 12, 13, hand_r, SAF["wo"], 2)
    c.line(9, 12, 9, hand_l, SAF["wd"], 1)
    c.line(12, 12, 13, hand_r, SAF["wl"], 1)
    c.px(8, hand_l, SAF["wo"]); c.px(9, hand_l, SAF["wh"])
    c.px(12, hand_r, SAF["wo"]); c.px(13, hand_r, SAF["wh"])
    # tail
    tails = [
        [(8, 17), (6, 18), (4, 20), (5, 23)],
        [(8, 17), (6, 19), (5, 21), (6, 23)],
        [(8, 17), (5, 17), (3, 20), (4, 22)],
        [(8, 17), (6, 19), (5, 21), (6, 23)],
    ]
    path = tails[frame % 4]
    for i in range(len(path) - 1):
        c.line(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1], SAF["wo"], 2)
    for i in range(len(path) - 1):
        c.line(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1], SAF["wm"], 1)
    # legs
    for lx in (9, 12):
        c.rect(lx - 1, 18, lx + 1, 23, SAF["wo"])
        c.vline(lx, 18, 22, SAF["wm"] if lx == 12 else SAF["wd"])
        c.hline(lx - 1, lx + 1, 23, SAF["wo"])
        c.px(lx, 22, SAF["wh"])
    # body
    c.rect(7, 12, 15, 12, SAF["wo"])
    c.rect(6, 13, 16, 18, SAF["wo"])
    c.rect(7, 19, 15, 19, SAF["wo"])
    c.rect(7, 13, 15, 18, SAF["wm"])
    c.rect(9, 14, 13, 18, SAF["wl"])
    c.rect(9, 16, 13, 19, SAF["wh"])
    c.rect(7, 14, 8, 18, SAF["wd"])
    # head bigger
    c.rect(8, 8, 14, 8, SAF["wo"])
    c.rect(7, 9, 15, 14, SAF["wo"])
    c.rect(8, 15, 14, 15, SAF["wo"])
    c.rect(8, 9, 14, 14, SAF["wm"])
    c.rect(9, 11, 14, 14, SAF["wl"])
    c.rect(10, 12, 13, 15, SAF["wh"])
    c.px(6, 11, SAF["wo"]); c.px(6, 12, SAF["wo"]); c.px(7, 11, SAF["wd"])
    c.px(16, 11, SAF["wo"]); c.px(16, 12, SAF["wo"]); c.px(15, 11, SAF["wd"])
    c.rect(8, 10, 15, 11, SAF["bd"])
    c.px(10, 10, SAF["by"]); c.px(11, 10, SAF["by"])
    c.px(6, 11, SAF["bd"]); c.px(5, 12, SAF["bd"])
    c.px(10, 12, SAF["wo"]); c.px(10, 13, SAF["wo"])
    c.px(13, 12, SAF["wo"]); c.px(13, 13, SAF["wo"])
    return c


def generate_safari():
    sheet([capybara_frame(i) for i in range(4)]).save(SAFARI / "capy-adult.png")
    sheet([capybara_frame(i, baby=True) for i in range(4)]).save(SAFARI / "capy-baby.png")
    sheet([monkey_frame(i) for i in range(4)]).save(SAFARI / "monkey-adult.png")
    sheet([monkey_frame(i, juvenile=True) for i in range(4)]).save(SAFARI / "monkey-juvenile.png")

    # vine-a 6x22
    for name, w, h, bends in [("vine-a", 6, 22, 1), ("vine-b", 8, 28, 2)]:
        c = Canvas(w, h)
        cx = w // 2
        for y in range(h):
            x = cx + (1 if math.sin(y * 0.55 + bends) > 0.45 else 0) - (1 if math.sin(y * 0.49 + bends) < -0.55 else 0)
            c.px(x, y, SAF["v1"])
            c.px(x + 1, y, SAF["v2"])
            if y % 6 == 3:
                c.px(x + 2, y, SAF["v3"])
                c.px(x + 2, y - 1, SAF["v2"])
            if y % 9 == 5:
                c.px(x - 1, y, SAF["v2"])
                c.px(x - 2, y, SAF["v1"])
        c.save(SAFARI / f"{name}.png")

    def noise(x: int, y: int, seed: int = 0) -> float:
        v = math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
        return v - math.floor(v)

    # canopy-rail 160x10 seamless
    c = Canvas(160, 10)
    deep, dark, mid, hi, fleck = "#0c1a16", "#173128", "#254a36", "#3a6b46", "#d9a441"
    for x in range(160):
        # opaque top 5-7 rows with jagged leaf fringe
        top_h = 5 + (1 if noise(x // 2, 0, 1) > 0.55 else 0)
        for y in range(0, top_h):
            col = deep if y == 0 else dark if y < 3 else mid
            if noise(x, y, 2) > 0.75:
                col = mid if y < 3 else hi
            c.px(x, y, col)
        # jagged leaves hanging to row 9
        teeth = [2, 4, 3, 5, 2, 3, 4, 2]
        length = teeth[(x // 2) % len(teeth)]
        if noise(x, 7, 3) > 0.65:
            length += 1
        for y in range(top_h, min(10, top_h + length)):
            col = dark if noise(x, y, 4) > 0.45 else mid
            if y >= top_h + length - 1 and noise(x, y, 5) > 0.6:
                col = hi
            c.px(x, y, col)
        if noise(x, 1, 6) > 0.93:
            c.px(x, 1, fleck)
        if noise(x, 3, 7) > 0.96:
            c.px(x, 3, "#7fa650")
    c.save(SAFARI / "canopy-rail.png")

    # forest-far 160x36 seamless silhouette
    c = Canvas(160, 36)
    cols = ["#0f211d", "#12261f", "#162c23", "#1a3327"]
    for x in range(160):
        for layer, (baseh, seed, col) in enumerate([(20, 11, cols[1]), (15, 12, cols[2]), (10, 13, cols[3])]):
            h = baseh + int(7 * math.sin((x + seed * 37) * 0.09) + 4 * math.sin((x + seed * 13) * 0.23))
            for y in range(36 - h, 36):
                if noise(x, y, seed) > 0.12:
                    c.px(x, y, col)
            # trunks sparse
            if x % 23 == (seed % 5):
                for y in range(36 - h, 36):
                    c.px(x, y, "#0c1915")
                    c.px(x + 1, y, "#0c1915")
    # bottom fill
    c.rect(0, 33, 159, 35, "#0e1f1a")
    c.save(SAFARI / "forest-far.png")

    # mist 160x8 semi-transparent
    c = Canvas(160, 8)
    for x in range(160):
        for y in range(8):
            if noise(x // 3, y, 21) > 0.62:
                c.px(x, y, "#d9a441", 16 if y < 4 else 10)
    c.img = c.img.resize((160, 8))
    c.save(SAFARI / "mist.png")

    # ground 160x8 seamless
    c = Canvas(160, 8)
    for x in range(160):
        if noise(x, 0, 31) > 0.62:
            c.px(x, 0, "#5f9144")
        else:
            c.px(x, 0, "#3f6b37" if noise(x, 0, 32) > 0.3 else "#254a36")
        if noise(x, 1, 33) > 0.8:
            c.px(x, 1, "#d9a441")
        elif noise(x, 1, 34) > 0.35:
            c.px(x, 1, "#254a36")
        else:
            c.px(x, 1, "#173128")
        for y in range(2, 8):
            v = noise(x, y, 35)
            col = "#1b130e" if v < 0.45 else "#2c1d13"
            if v > 0.86:
                col = "#4a3220"
            if v > 0.97:
                col = "#5c5852"
            c.px(x, y, col)
    c.save(SAFARI / "ground.png")

    # preview contact sheet
    preview = Image.new("RGBA", (520, 420), (17, 17, 19, 255))
    x = 10
    for name in ["capy-adult", "capy-baby", "monkey-adult", "monkey-juvenile"]:
        im = Image.open(SAFARI / f"{name}.png")
        im = im.resize((im.width * 3, im.height * 3), Image.Resampling.NEAREST)
        preview.paste(im, (x, 10), im)
        x += im.width + 10
    prev_path = Path(r"C:\Users\juanr\AppData\Local\Temp\opencode\safari_preview.png")
    preview.save(prev_path)


# ---------------------------------------------------------------------------
# GROVE
# ---------------------------------------------------------------------------

GR = {
    "ink": "#17120E", "ink2": "#2B211B",
    "skin_s": "#B77E59", "skin": "#D9A377", "skin_l": "#F2C9A0", "blush": "#E58D7B",
    "g1": "#294B20", "g2": "#3E6E2C", "g3": "#5A963C", "g4": "#78B852", "g5": "#A6D96A",
    "d1": "#3C271B", "d2": "#553624", "d3": "#704A32", "d4": "#8C6243", "stone": "#9B9185",
    "r1": "#2E1F16", "r2": "#463022", "r3": "#624530", "r4": "#866145",
    "l1": "#17331D", "l2": "#285228", "l3": "#3C7A33", "l4": "#57A142", "l5": "#86C957",
    "bark1": "#4A3120", "bark2": "#6D4B2E", "bark3": "#946B43", "cut1": "#D6AA6F", "cut2": "#F1D8A8",
    # zzjuan432zz (from NovaSkin post / Mojang skin)
    "zh": "#171617", "zh2": "#242424", "zh3": "#000000", "zcrown": "#050563",
    "zs": "#F7B694", "zs2": "#EBAD8D", "zs3": "#D69E80", "zhi": "#FFBC99",
    "zi": "#2229B1", "zin": "#151D63", "zw": "#FDFFFB",
    "zb": "#1936D7", "zb2": "#1B0AFF", "zk": "#020500",
    "zL": "#6F7FD8", "zv": "#5C49EE", "zP": "#3F2CD8", "zd": "#20109E", "zc": "#3C52CD",
    "zsleeve": "#101010", "zsleeve2": "#1B1B1B", "zblack": "#000000",
    "zpant": "#080808", "zpant2": "#1F1F1F", "zbelt": "#1936D7", "zshoe": "#2D28D1", "zshoe2": "#2521AD",
    "zear": "#2E35FF", "zear2": "#1B0AFF",
    # axe / steel
    "steel": "#87919D", "steel2": "#C9D1D9", "steel3": "#F5F8FB", "wood": "#5A3A20", "wood2": "#8A5A34",
}

G = Canvas  # shorthand


def noise2(x: int, y: int, seed: int = 0) -> float:
    v = math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
    return v - math.floor(v)


def generate_grove():
    # ---- ground tile 32x12 ----
    c = Canvas(32, 12)
    for x in range(32):
        lip = 2 if noise2(x, 0, 1) > 0.72 else 0
        for y in range(12):
            if y <= 1 + lip:
                if y == 0:
                    col = GR["g5"] if noise2(x, 0, 2) > 0.78 else GR["g4"]
                elif y == 1:
                    col = GR["g3"] if noise2(x, 1, 3) > 0.35 else GR["g4"]
                else:
                    col = GR["g2"]
                c.px(x, y, col)
            elif y <= 3 + lip:
                c.px(x, y, GR["g2"] if noise2(x, y, 4) > 0.45 else GR["g1"])
            else:
                v = noise2(x, y, 5)
                col = GR["d2"] if v < 0.5 else GR["d3"]
                if v > 0.86:
                    col = GR["d4"]
                if v > 0.965:
                    col = GR["stone"]
                if v < 0.08:
                    col = GR["d1"]
                c.px(x, y, col)
    c.save(GROVE / "ground-tile.png")

    # ---- roots tile 64x8 (transparent, hangs from top) ----
    c = Canvas(64, 8)
    # rama/raiz horizontal visible a lo largo de toda la linea
    for x in range(64):
        y = 0 if (x // 5) % 2 == 0 else 1
        c.px(x, y, "#6e4f37")
        c.px(x, y + 1 if noise2(x, 0, 8) > 0.45 else y, "#9a7650" if noise2(x, 1, 9) > 0.55 else "#4a3222")
        if noise2(x, 2, 7) > 0.86:
            c.px(x, 2, "#7a5a3c")
    roots = [(4, 6), (11, 4), (17, 7), (24, 5), (31, 3), (37, 6), (44, 5), (51, 7), (58, 4)]
    for rx, depth in roots:
        c.vline(rx, 1, depth, "#5f4430")
        c.vline(rx + 1, 1, max(1, depth - 2), "#9a7650")
        c.px(rx, depth, "#b08c60")
        if depth >= 5:
            c.px(rx - 1, depth - 2, "#5f4430")
            c.px(rx - 2, depth - 1, "#7a5a3c")
            c.px(rx + 2, depth - 1, "#5f4430")
            c.px(rx + 2, depth, "#9a7650")
        if rx % 2 == 0:
            c.px(rx + 1, depth, "#3b291d")
    c.save(GROVE / "roots-tile.png")

    # ---- root knot 16x9 ----
    c = Canvas(16, 9)
    rows = [
        "................",
        "..rrrr....rrrr..",
        ".rrrrrr..rrrrrr.",
        ".rrrrrrrrrrrrrr.",
        "..rrrrrrrrrrrr..",
        "...rrrrrrrrrr...",
        "....rrrrrrrr....",
        ".....rrrrrr.....",
        "......rrrr......",
    ]
    pal = {"r": GR["r3"]}
    c.map(rows, pal)
    for y in range(1, 8):
        for x in range(16):
            if c.img.getpixel((x, y))[3] > 0:
                if noise2(x, y, 12) > 0.72:
                    c.px(x, y, GR["r4"])
                elif noise2(x, y, 13) > 0.8:
                    c.px(x, y, GR["r1"])
    c.save(GROVE / "root-knot.png")

    # ---- sun 12x12 ----
    c = Canvas(12, 12)
    for y in range(12):
        for x in range(12):
            d = math.hypot(x - 5.5, y - 5.5)
            if d <= 5.2:
                col = GR["l5"]  # placeholder replaced below
                col = "#FFE27A" if d < 2.6 else "#F2B84B"
                if x + y > 12 and d < 4.6:
                    col = "#A86A24"
                if d < 1.6:
                    col = "#FFF4BC"
                c.px(x, y, col)
    c.save(GROVE / "sun.png")

    # ---- clouds ----
    def cloud(w: int, h: int, seed: int, name: str):
        c = Canvas(w, h)
        for y in range(h):
            for x in range(w):
                cx1 = w * 0.30
                cx2 = w * 0.68
                if y >= h - 3 and x >= 1 and x <= w - 2:
                    c.px(x, y, "#D5DDE8" if y == h - 3 else "#9CA9BC")
                if (math.hypot((x - cx1) / (w * 0.30), (y - (h - 3)) / (h * 0.55)) < 1.0
                        or math.hypot((x - cx2) / (w * 0.34), (y - (h - 4)) / (h * 0.75)) < 1.0):
                    c.px(x, y, "#F3F6FA" if y < h - 4 else "#D5DDE8")
        c.save(GROVE / f"{name}.png")

    cloud(18, 7, 1, "cloud-a")
    cloud(14, 6, 2, "cloud-b")

    # ---- bush 24x11 ----
    c = Canvas(24, 11)
    for y in range(11):
        for x in range(24):
            inside = math.hypot((x - 8) / 7.2, (y - 7.5) / 4.6) < 1.0 or math.hypot((x - 15) / 8.0, (y - 7.0) / 5.0) < 1.0
            if inside:
                col = GR["l2"]
                if y < 5 or (x < 10 and y < 8):
                    col = GR["l3"]
                if y < 3 or (x < 8 and y < 6):
                    col = GR["l4"]
                if noise2(x, y, 31) > 0.86:
                    col = GR["l5"]
                if noise2(x, y, 32) > 0.94:
                    col = GR["l1"]
                c.px(x, y, col)
    # berries
    for bx, by in [(7, 6), (15, 8), (18, 5)]:
        c.px(bx, by, "#F2C14E")
        c.px(bx + 1, by, "#D99A2B")
    c.save(GROVE / "bush.png")

    # ---- tuft + flowers ----
    c = Canvas(7, 5)
    pal = {"a": GR["g3"], "b": GR["g4"], "c": GR["g5"]}
    c.map(["..b....", ".ab..b.", "acaba.b", "abacaba", ".aba.a."], pal)
    c.save(GROVE / "tuft.png")

    for name, petal, center in [("flower-a", "#E85D4A", "#F4D35E"), ("flower-b", "#6EC5FF", "#F4D35E")]:
        c = Canvas(5, 7)
        pal = {"p": petal, "c": center, "s": GR["g2"], "l": GR["g4"]}
        rows = [
            ".ppp.",
            "ppc.p",
            ".pcc.",
            "..p..",
            "..s..",
            ".ls..",
            "..s..",
        ] if name == "flower-a" else [
            ".ppp.",
            "ppcpp",
            ".ppp.",
            "..s..",
            ".ls..",
            "..s..",
            "..s..",
        ]
        c.map(rows, pal)
        c.save(GROVE / f"{name}.png")

    # ---- impact + particles ----
    c = Canvas(7, 7)
    pal = {"y": "#FFD866", "w": "#FFF4BC", "o": "#F2A93B"}
    c.map([
        "...y...",
        "...w...",
        "y.www.y",
        ".wwwww.",
        "y.www.y",
        "...w...",
        "...o...",
    ], pal)
    c.save(GROVE / "impact-star.png")

    def bit(rows: list[str], pal: dict[str, str], name: str):
        c = Canvas(len(rows[0]), len(rows))
        c.map(rows, pal)
        c.save(GROVE / name)

    bit(["aabb", "abbb", ".bbc"], {"a": "#F1CF96", "b": "#D6A064", "c": "#A66B3B"}, "wood-chip-a.png")
    bit(["abb", "bbc", ".cc"], {"a": "#F1CF96", "b": "#D6A064", "c": "#A66B3B"}, "wood-chip-b.png")
    bit(["aabbc", ".abbc"], {"a": "#8CCF5A", "b": "#5CA844", "c": "#3F7F34"}, "leaf-a.png")
    bit(["abb", "abbb", ".bbc"], {"a": "#5CA844", "b": "#3F7F34", "c": "#2C5A2B"}, "leaf-b.png")

    # ---- oak trunk 10x20 ----
    c = Canvas(10, 20)
    for y in range(20):
        for x in range(10):
            # trunk body x1..8, root flare bottom
            flare = y >= 16
            x0, x1 = (0, 9) if y >= 18 else ((1, 8) if not flare else (0, 9))
            if y >= 19:
                x0, x1 = 0, 9
            if x0 <= x <= x1:
                col = GR["bark2"]
                if x == x0 or x == x1:
                    col = GR["bark1"]
                if noise2(x, y, 41) > 0.78:
                    col = GR["bark3"]
                if noise2(x, y, 42) > 0.88:
                    col = GR["bark1"]
                if x == 2 or x == 6:
                    if (y + x) % 4 != 0:
                        col = GR["bark1"]
                c.px(x, y, col)
    # cut notch left cols 0..2 rows 4..7
    for y in range(4, 8):
        for x in range(0, 4 - (y - 4) // 2):
            c.px(x, y, GR["cut2"] if y in (5, 6) else GR["cut1"])
    c.px(0, 4, GR["bark1"]); c.px(0, 7, GR["bark1"])
    c.save(GROVE / "oak-trunk.png")

    # ---- oak canopy 28x24 ----
    c = Canvas(28, 24)
    blobs = [(14, 10, 9.5), (8, 10, 6.5), (20, 10, 6.5), (13, 5, 6.5), (18, 5, 5.2), (10, 15, 6.0), (18, 15, 6.0), (14, 17, 5.0)]
    for y in range(24):
        for x in range(28):
            inside = any(math.hypot(x - bx, (y - by) * 1.08) <= br for bx, by, br in blobs)
            if not inside:
                continue
            # rough pixel edge
            if noise2(x, y, 51) > 0.86 and not any(math.hypot(x - bx, (y - by) * 1.08) <= br - 1.6 for bx, by, br in blobs):
                continue
            edge = not all(
                any(math.hypot(nx - bx, (ny - by) * 1.08) <= br - 0.4 for bx, by, br in blobs)
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
            )
            col = GR["l2"]
            if y < 9:
                col = GR["l3"]
            if y < 6 or (x < 9 and y < 12):
                col = GR["l4"]
            if y < 3 or (x < 6 and y < 8):
                col = GR["l5"]
            if noise2(x, y, 52) > 0.82:
                col = GR["l3"] if y > 7 else GR["l4"]
            if noise2(x, y, 53) > 0.93:
                col = GR["l1"]
            if edge:
                col = GR["l1"]
            if y >= 19:
                col = GR["l1"]
            c.px(x, y, col)
    # leaf clusters highlights
    for hx, hy in [(6, 5), (12, 3), (19, 5), (4, 10), (23, 11), (10, 11), (16, 12)]:
        c.px(hx, hy, GR["l5"])
        c.px(hx + 1, hy, GR["l4"])
        c.px(hx, hy + 1, GR["l4"])
    c.save(GROVE / "oak-canopy.png")

    # ---- zzjuan432zz chibi chopper ----
    Z = GR

    def draw_zzjuan_frame(frame: int) -> Canvas:
        c = Canvas(24, 30)
        # pose: dx, dy, hand_l, hand_r, axe_head, blade_side
        poses = [
            (0, 0, (10, 17), (13, 17), (18, 25), -1),   # F0 ready
            (0, 1, (9, 18), (12, 18), (16, 25), -1),    # F1 crouch / pull back
            (-1, 0, (9, 11), (12, 11), (8, 6), -1),     # F2 windup
            (-1, -1, (9, 8), (12, 8), (6, 2), -1),      # F3 peak
            (1, 0, (14, 12), (16, 11), (17, 9), -1),    # F4 downswing
            (2, 1, (15, 16), (17, 15), (20, 18), -1),   # F5 impact
            (2, 1, (15, 17), (17, 16), (20, 19), -1),   # F6 recoil
            (1, 0, (13, 17), (15, 16), (18, 22), -1),   # F7 pull back
            (0, 0, (10, 17), (13, 17), (18, 25), -1),   # F8 return
            (0, 0, (10, 17), (13, 17), (18, 25), -1),   # F9 settle
        ]
        dx, dy, hl, hr, ah, bside = poses[frame]
        # ---- legs (anchored to ground y=29; slight lunge offset dx) ----
        lx = dx
        # pants left leg x=6..9, right leg x=10..13
        for x0, x1 in [(6 + lx, 9 + lx), (10 + lx, 13 + lx)]:
            c.rect(x0, 21, x1, 27, Z["zpant"])
            c.vline(x0, 22, 26, "#000000")
            c.px(x0 + 1, 24, Z["zpant2"])
            c.px(x1 - 1, 25, Z["zpant2"])
        # blue belt / hip line
        c.rect(6 + lx, 21, 13 + lx, 21, Z["zbelt"])
        c.px(7 + lx, 21, "#152CB1"); c.px(12 + lx, 21, Z["zd"])
        # shoes
        for x0, x1 in [(5 + lx, 9 + lx), (10 + lx, 14 + lx)]:
            c.rect(x0, 27, x1, 28, Z["zblack"])
            c.rect(x0 + 1, 27, x1 - (1 if x0 < 8 else 0), 28, Z["zshoe"])
            c.hline(x0 + 1, x1 - 1, 29, Z["zblack"])
            c.px(x0 + 1, 27, Z["zshoe2"]); c.px(x1 - 1, 28, Z["zshoe2"])
        # ---- body / head group offset by dx,dy ----
        ox, oy = dx, dy
        # torso x=6..13 (8 wide), y=13..22
        tx0, tx1 = 6 + ox, 13 + ox
        ty0 = 13 + oy
        # checkered scarf/collar rows 13..15
        for yy in range(3):
            for xx in range(8):
                col = Z["zb"] if (xx + yy) % 2 == 0 else Z["zk"]
                c.px(tx0 + xx, ty0 + yy, col)
        c.px(tx0 + 1, ty0, Z["zb2"]); c.px(tx0 + 5, ty0 + 1, Z["zb2"])
        # shoulders purple yoke rows 16..17
        for yy, cols in [(3, [Z["zL"], Z["zv"], Z["zv"], Z["zP"], Z["zP"], Z["zv"], Z["zv"], Z["zL"]]),
                         (4, [Z["zv"], Z["zP"], Z["zd"], Z["zP"], Z["zP"], Z["zd"], Z["zP"], Z["zv"]])]:
            for xx, col in enumerate(cols):
                c.px(tx0 + xx, ty0 + yy, col)
        # torso stripes rows 18..22 (ty0+5..ty0+9)
        stripe = [Z["zblack"], Z["zd"], Z["zP"], Z["zc"], Z["zL"], Z["zP"], Z["zd"], Z["zblack"]]
        for yy in range(5, 10):
            for xx, col in enumerate(stripe):
                if yy == 9 and xx in (0, 7):
                    continue
                c.px(tx0 + xx, ty0 + yy, col)
        # head 12x12 at x=4..15, y=1..12 (offset ox,oy)
        hx0, hy0 = 4 + ox, 1 + oy
        # hair silhouette top rows
        for yy in range(12):
            for xx in range(12):
                c.px(hx0 + xx, hy0 + yy, Z["zh"])
        # round corners
        for cxx, cyy in [(0, 0), (11, 0), (0, 11), (11, 11)]:
            c.px(hx0 + cxx, hy0 + cyy, CLEAR)
        # hair texture
        for yy in range(0, 6):
            for xx in range(12):
                if noise2(xx, yy, 61) > 0.8:
                    c.px(hx0 + xx, hy0 + yy, Z["zh2"])
        # crown checker band (headphone band / crown overlay) rows 1..2
        for xx in range(1, 11):
            c.px(hx0 + xx, hy0 + 1, Z["zcrown"] if xx % 2 == 0 else Z["zh3"])
            c.px(hx0 + xx, hy0 + 2, Z["zh3"] if xx % 2 == 0 else Z["zcrown"])
        # face skin right side x=6..10, y=4..8
        c.rect(hx0 + 6, hy0 + 3, hx0 + 10, hy0 + 8, Z["zs"])
        c.rect(hx0 + 8, hy0 + 4, hx0 + 10, hy0 + 7, Z["zs2"])
        c.px(hx0 + 9, hy0 + 8, Z["zs3"]); c.px(hx0 + 10, hy0 + 8, Z["zs3"])
        c.px(hx0 + 9, hy0 + 4, Z["zhi"]); c.px(hx0 + 8, hy0 + 4, Z["zhi"])
        # hair fringe covering viewer-left and forehead rows 3..5
        c.rect(hx0 + 1, hy0 + 3, hx0 + 5, hy0 + 8, Z["zh"])
        c.px(hx0 + 5, hy0 + 4, Z["zh2"]); c.px(hx0 + 6, hy0 + 3, Z["zh"])
        c.px(hx0 + 1, hy0 + 4, Z["zh2"]); c.px(hx0 + 2, hy0 + 5, Z["zh3"])
        # eye: visible single eye at x=8..9 (relative), y=5..6
        c.px(hx0 + 8, hy0 + 5, Z["zw"]); c.px(hx0 + 8, hy0 + 6, Z["zw"])
        c.px(hx0 + 7, hy0 + 5, Z["zi"]); c.px(hx0 + 7, hy0 + 6, Z["zin"])
        # brow hair over eye
        c.px(hx0 + 7, hy0 + 4, Z["zh"]); c.px(hx0 + 8, hy0 + 4, Z["zh"])
        # ear defenders left/right 2x4
        for ey in range(4, 8):
            c.px(hx0 - 1, hy0 + ey, Z["zear"] if ey in (4, 7) else Z["zear2"])
            c.px(hx0 - 2, hy0 + ey, Z["zear"] if ey in (5, 6) else Z["zh3"])
            c.px(hx0 + 12, hy0 + ey, Z["zear"] if ey in (4, 7) else Z["zear2"])
            c.px(hx0 + 13, hy0 + ey, Z["zear"] if ey in (5, 6) else Z["zh3"])
        # checker mask rows 9..11 across x=1..10
        for yy in range(9, 12):
            for xx in range(1 + (1 if yy == 11 else 0), 11 - (1 if yy == 11 else 0)):
                col = Z["zb"] if (xx + yy) % 2 == 0 else Z["zk"]
                c.px(hx0 + xx, hy0 + yy, col)
        c.px(hx0 + 5, hy0 + 9, Z["zb2"]); c.px(hx0 + 8, hy0 + 10, Z["zb2"])
        # ---- axe + arms ----
        # handle from grip midpoint to axe head
        gx, gy = round((hl[0] + hr[0]) / 2), round((hl[1] + hr[1]) / 2)
        c.line(gx, gy, ah[0], ah[1], Z["wood"], 2)
        c.line(gx, gy, ah[0], ah[1], Z["wood2"], 1)
        # blade: perpendicular to handle at head
        vx, vy = ah[0] - gx, ah[1] - gy
        ln = math.hypot(vx, vy) or 1
        ux, uy = vx / ln, vy / ln
        px_, py_ = -uy * bside, ux * bside
        for yy in range(max(0, ah[1] - 6), min(30, ah[1] + 7)):
            for xx in range(max(0, ah[0] - 6), min(24, ah[0] + 7)):
                rx, ry = xx - ah[0], yy - ah[1]
                t = rx * ux + ry * uy
                s = rx * px_ + ry * py_
                if -1.8 <= t <= 1.8 and -1.0 <= s <= 4.6:
                    col = Z["steel"]
                    if s >= 3.2:
                        col = Z["steel2"]
                    if s >= 4.0:
                        col = Z["steel3"]
                    if t <= -1.0 or s <= -0.3:
                        col = GR["ink2"]
                    c.px(xx, yy, col)
        # arms: from shoulders to hands (sleeves black, skin hands)
        sl = (tx0 + 0, ty0 + 3)
        sr = (tx0 + 7, ty0 + 3)
        # far arm first (left hand)
        c.line(sl[0], sl[1], hl[0], hl[1], "#000000", 2)
        c.line(sl[0], sl[1], hl[0], hl[1], Z["zsleeve"], 1)
        c.rect(hl[0] - 1, hl[1] - 1, hl[0], hl[1], Z["zs"])
        c.px(hl[0] - 1, hl[1] - 1, Z["zhi"])
        # near arm (right hand)
        c.line(sr[0], sr[1], hr[0], hr[1], "#000000", 2)
        c.line(sr[0], sr[1], hr[0], hr[1], Z["zsleeve2"], 1)
        c.rect(hr[0] - 1, hr[1] - 1, hr[0], hr[1], Z["zs"])
        c.px(hr[0] - 1, hr[1] - 1, Z["zhi"])
        # re-draw axe grip over hands slightly? keep hands on top
        return c

    frames = [draw_zzjuan_frame(i) for i in range(10)]
    sheet(frames).save(GROVE / "zzjuan-chop-sheet.png")

    # ---- simple chibi friend builder ----
    def draw_friend_frame(style: str, frame: int) -> Canvas:
        if style == "alex":
            w, h = 18, 24
            c = Canvas(w, h)
            # legs
            c.rect(6, 18, 8, 22, "#49301F"); c.rect(9, 18, 11, 22, "#49301F")
            c.rect(5, 22, 8, 23, "#35261D"); c.rect(9, 22, 12, 23, "#35261D")
            # tunic body
            c.rect(5, 12, 12, 17, "#3C6E2E")
            c.rect(6, 12, 11, 12, "#5A9A43")
            c.rect(5, 14, 12, 14, "#294D20")
            c.rect(7, 15, 10, 17, "#3C6E2E")
            c.px(8, 13, "#5A9A43"); c.px(9, 13, "#5A9A43")
            # head
            c.rect(4, 2, 13, 11, "#E9974A")
            c.rect(5, 3, 12, 6, "#C7682B")
            c.rect(6, 7, 12, 11, GR["skin_l"])
            c.rect(11, 8, 12, 10, GR["skin"])
            c.rect(4, 4, 5, 10, "#C7682B")
            c.px(12, 8, "#3A2418"); c.px(12, 9, "#3A2418")
            c.px(10, 10, GR["blush"])
            # left arm static (viewer left)
            c.line(5, 14, 3, 18, "#294D20", 2)
            c.px(3, 19, GR["skin"]); c.px(2, 19, GR["skin"])
            # waving arm frames (viewer right)
            hands = [(14, 6), (16, 7), (15, 8), (14, 6)]
            hx, hy = hands[frame]
            c.line(12, 14, hx, hy, "#294D20", 2)
            c.line(12, 14, hx, hy, "#3C6E2E", 1)
            c.rect(hx - 1, hy - 1, hx, hy, GR["skin_l"])
            return c

        if style == "steve":
            w, h = 20, 18
            c = Canvas(w, h)
            # seated legs to the right on ground
            c.rect(10, 13, 17, 15, "#292D62")
            c.rect(17, 14, 19, 16, "#2A2420")
            c.rect(11, 12, 14, 13, "#3C4390")
            # torso cyan
            c.rect(6, 7, 13, 13, "#23727E")
            c.rect(7, 7, 12, 8, "#34A3B0")
            c.rect(6, 11, 13, 11, "#174F59")
            # arm leaning behind
            c.line(8, 9, 5, 14, "#23727E", 2)
            c.rect(4, 14, 5, 15, GR["skin"])
            # head
            yy = 1 if frame in (1, 3) else 0
            c.rect(5, 1 + yy, 13, 9 + yy, "#5B3A24")
            c.rect(6, 2 + yy, 12, 4 + yy, "#3B2418")
            c.rect(7, 4 + yy, 13, 9 + yy, "#C88E62")
            c.rect(9, 5 + yy, 10, 9 + yy, "#9B6644")
            if frame in (2, 3):
                c.px(11, 6 + yy, "#2A1B15"); c.px(11, 7 + yy, "#2A1B15")
            else:
                c.px(11, 6 + yy, "#2A1B15")
                c.px(11, 7 + yy, "#3A2418")
            c.px(13, 8 + yy, "#9B6644")
            return c

        # beanie (drawn facing right, flipped later)
        w, h = 18, 23
        c = Canvas(w, h)
        c.rect(6, 17, 8, 21, "#1F2333"); c.rect(9, 17, 11, 21, "#1F2333")
        c.rect(5, 21, 8, 22, "#201A1C"); c.rect(9, 21, 12, 22, "#201A1C")
        # hoodie
        c.rect(5, 11, 12, 16, "#583586")
        c.rect(6, 11, 11, 12, "#7E52B8")
        c.rect(5, 14, 12, 14, "#3D2464")
        c.rect(7, 15, 10, 16, "#3D2464")
        # head
        c.rect(5, 3, 12, 10, GR["skin_l"])
        c.rect(5, 4, 6, 9, "#2A1B24")
        c.rect(10, 6, 10, 9, GR["skin"])
        c.px(11, 6, "#2A1B24"); c.px(12, 6, "#2A1B24")
        c.px(12, 8, GR["blush"])
        # beanie
        c.rect(4, 0, 13, 3, "#EAC24C")
        c.rect(4, 3, 13, 4, "#B68B2B")
        c.rect(5, 1, 12, 1, "#F4D35E" if frame % 2 == 0 else "#EAC24C")
        # arms up cheer (both sides), frames vary heights
        up = [(0, 0), (0, -1), (1, -2), (0, -1)][frame % 4]
        # right arm (toward facing direction)
        c.line(12, 13, 15, 9 + up[1], "#583586", 2)
        c.rect(15, 7 + up[1], 16, 8 + up[1], GR["skin_l"])
        # left arm behind
        c.line(5, 13, 2, 10 + up[1], "#3D2464", 2)
        c.rect(1, 8 + up[1], 2, 9 + up[1], GR["skin_l"])
        return c

    sheet([draw_friend_frame("alex", i) for i in range(4)]).save(GROVE / "friend-alex-wave-sheet.png")
    sheet([draw_friend_frame("steve", i) for i in range(4)]).save(GROVE / "friend-steve-sit-sheet.png")
    sheet([draw_friend_frame("beanie", i).flip_x() for i in range(4)]).save(GROVE / "friend-beanie-cheer-sheet.png")

    # ---- chicken 12x10 facing left ----
    def chicken_frame(frame: int) -> Canvas:
        c = Canvas(12, 10)
        # body
        c.rect(4, 3, 9, 7, "#F6F2E8")
        c.rect(9, 2, 10, 4, "#F6F2E8")
        c.px(4, 4, "#C9C2B4"); c.px(5, 7, "#C9C2B4"); c.px(9, 7, "#C9C2B4")
        # wing
        c.rect(6, 4, 8, 5, "#D9D3C7")
        # tail
        c.px(10, 1, "#F6F2E8"); c.px(11, 1, "#C9C2B4"); c.px(11, 2, "#F6F2E8")
        # legs
        c.vline(5, 8, 9, "#D08A26"); c.vline(8, 8, 9, "#D08A26")
        c.px(4, 9, "#D08A26"); c.px(7, 9, "#D08A26")
        # head positions
        hx = [1, 2, 3, 2][frame]
        hy = [1, 2, 5, 3][frame]
        c.rect(2, hy, 4, hy + 2, "#F6F2E8")
        c.px(2, hy + 2, "#D8483C")
        # beak
        c.px(1, hy + 1, "#F0A62E"); c.px(1, hy + 1, "#F0A62E")
        c.px(0, hy + 1, "#C67B1E")
        # eye
        c.px(3, hy + 1, "#3A3029")
        if frame == 2:
            # pecking: head lowered near ground
            c.rect(2, 5, 4, 7, "#F6F2E8")
            c.px(1, 6, "#F0A62E"); c.px(0, 7, "#C67B1E")
            c.px(3, 6, "#3A3029"); c.px(3, 8, "#D8483C")
        return c

    sheet([chicken_frame(i) for i in range(4)]).save(GROVE / "chicken-peck-sheet.png")

    # preview
    prev = Image.new("RGBA", (860, 500), (22, 23, 26, 255))
    x = 10
    for n in ["zzjuan-chop-sheet", "oak-trunk", "oak-canopy", "friend-alex-wave-sheet", "friend-steve-sit-sheet", "friend-beanie-cheer-sheet", "chicken-peck-sheet", "bush", "sun"]:
        im = Image.open(GROVE / f"{n}.png").convert("RGBA")
        im2 = im.resize((im.width * 3, im.height * 3), Image.Resampling.NEAREST)
        if x + im2.width > 850:
            x = 10
        prev.alpha_composite(im2, (x, 10))
        x += im2.width + 8
    prev.save(Path(r"C:\Users\juanr\AppData\Local\Temp\opencode\grove_preview.png"))


if __name__ == "__main__":
    generate_safari()
    generate_grove()
    print("sprites generated")
