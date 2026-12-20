"""Genera los sprites pixel-art de los divisores (safari y grove).

Uso: python scripts/build_pixel_art.py
Salida: public/images/safari/*.webp y public/images/grove/*.webp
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


def noise2(x: int, y: int, seed: int = 0) -> float:
    v = math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
    return v - math.floor(v)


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
        if path.suffix.lower() == ".webp":
            self.img.save(path, format="WEBP", lossless=True, quality=100, method=6)
        else:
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
    pal = {
        "edge": "#6b3a14", "dark": "#8f5320", "base": "#c97922", "mid": "#d98b2f",
        "light": "#eda94a", "rim": "#f5c36a",
        "face": "#6f6258", "face_l": "#8b7c6f", "face_d": "#4a423d",
        "nose": "#332d29", "hoof": "#3f3833", "hoof_d": "#2a2521",
        "far": "#9c5c1e", "far_d": "#7d4818",
    }
    if not baby:
        c = Canvas(36, 20)
        bob = 1 if frame in (1, 3) else 0
        far_legs = [(7, 0), (21, 0)]
        near_legs = [(12, 0), (25, 0)]
        if frame == 0:
            far_legs = [(6, 0), (22, 0)]; near_legs = [(13, 0), (24, 0)]
        elif frame == 1:
            far_legs = [(7, 0), (21, 1)]; near_legs = [(12, 0), (25, 1)]
        elif frame == 2:
            far_legs = [(8, 0), (20, 0)]; near_legs = [(11, 0), (26, 0)]
        else:
            far_legs = [(7, 1), (21, 0)]; near_legs = [(12, 1), (25, 0)]

        def leg(x, lift, far=False):
            top = 14
            bot = 18 - lift
            edge = pal["far_d"] if far else pal["edge"]
            body = pal["far"] if far else pal["mid"]
            dark = pal["far_d"] if far else pal["dark"]
            c.rect(x, top, x + 2, bot, edge)
            c.rect(x + (0 if far else 1), top, x + 2, bot - 1, body)
            c.vline(x + (1 if far else 2), top, bot - 1, dark)
            c.hline(x, x + 2, bot, pal["hoof_d"] if far else pal["hoof"])
        for x, lift in far_legs:
            leg(x - 1, lift, True)
        for x, lift in near_legs:
            leg(x, lift, False)

        y0 = 5 + bob
        # cuerpo bloque con esquinas suaves (sin contorno negro grueso)
        c.rect(7, y0, 23, y0, pal["edge"])
        c.rect(5, y0 + 1, 25, y0 + 1, pal["edge"])
        c.rect(4, y0 + 2, 26, y0 + 2, pal["edge"])
        c.rect(3, y0 + 3, 27, y0 + 7, pal["edge"])
        c.rect(4, y0 + 8, 26, y0 + 8, pal["edge"])
        c.rect(5, y0 + 9, 25, y0 + 9, pal["edge"])
        c.rect(7, y0 + 10, 23, y0 + 10, pal["edge"])
        c.rect(6, y0 + 1, 24, y0 + 9, pal["base"])
        c.rect(5, y0 + 3, 25, y0 + 7, pal["mid"])
        c.rect(7, y0 + 1, 22, y0 + 2, pal["light"])
        c.rect(9, y0 + 1, 19, y0 + 1, pal["rim"])
        c.rect(6, y0 + 8, 24, y0 + 9, pal["dark"])
        c.rect(8, y0 + 7, 23, y0 + 8, pal["base"])
        for yy in range(y0 + 2, y0 + 9):
            for xx in range(5, 26):
                n = noise2(xx, yy, 77)
                if n > 0.78:
                    c.px(xx, yy, pal["light"])
                elif n < 0.18:
                    c.px(xx, yy, pal["dark"])
        c.vline(4, y0 + 3, y0 + 7, pal["dark"])
        c.px(5, y0 + 3, pal["dark"]); c.px(5, y0 + 6, pal["dark"])

        # cabeza voxel: naranja atras, hocico gris marengo al frente
        hy = 4 + bob
        c.rect(26, hy, 33, hy, pal["edge"])
        c.rect(25, hy + 1, 34, hy + 1, pal["edge"])
        c.rect(24, hy + 2, 35, hy + 10, pal["edge"])
        c.rect(25, hy + 11, 34, hy + 11, pal["edge"])
        c.rect(26, hy + 12, 33, hy + 12, pal["edge"])
        c.rect(26, hy + 1, 32, hy + 2, pal["light"])
        c.rect(25, hy + 2, 31, hy + 10, pal["mid"])
        c.rect(26, hy + 2, 29, hy + 4, pal["light"])
        for yy in range(hy + 3, hy + 10):
            for xx in range(25, 31):
                n = noise2(xx, yy, 79)
                if n > 0.8: c.px(xx, yy, pal["light"])
                elif n < 0.2: c.px(xx, yy, pal["dark"])
        c.rect(30, hy + 2, 34, hy + 10, pal["face"])
        c.rect(31, hy + 2, 34, hy + 4, pal["face_l"])
        c.rect(33, hy + 4, 34, hy + 10, pal["face_d"])
        c.rect(31, hy + 7, 34, hy + 10, pal["face_d"])
        c.rect(32, hy + 8, 34, hy + 10, pal["face"])
        c.rect(33, hy + 8, 34, hy + 9, pal["nose"])
        c.hline(31, 34, hy + 11, pal["face_d"])
        c.rect(30, hy + 4, 31, hy + 5, pal["nose"])
        c.px(30, hy + 4, "#ffffff")
        # orejas bloque oscuras
        c.rect(25, hy, 27, hy + 1, pal["nose"])
        c.px(26, hy + 1, pal["face"])
        c.rect(28, hy - 1, 29, hy, pal["nose"])
        for xx, yy in [(8, y0 + 1), (15, y0 + 1), (21, y0 + 1)]:
            c.px(xx, yy, pal["rim"])
        return c

    # bebe 22x14
    c = Canvas(22, 14)
    bob = 1 if frame in (1, 3) else 0
    far_legs = [(3, 0), (12, 0)]
    near_legs = [(6, 0), (15, 0)]
    if frame == 0:
        far_legs = [(2, 0), (13, 0)]; near_legs = [(7, 0), (14, 0)]
    elif frame == 1:
        far_legs = [(3, 0), (12, 1)]; near_legs = [(6, 0), (15, 1)]
    elif frame == 2:
        far_legs = [(4, 0), (11, 0)]; near_legs = [(5, 0), (16, 0)]
    else:
        far_legs = [(3, 1), (12, 0)]; near_legs = [(6, 1), (15, 0)]

    def leg(x, lift, far=False):
        top = 9
        bot = 12 - lift
        edge = pal["far_d"] if far else pal["edge"]
        body = pal["far"] if far else pal["mid"]
        c.rect(x, top, x + 1, bot, edge)
        c.vline(x, top, bot - 1, body)
        c.hline(x, x + 1, bot, pal["hoof"])
    for x, lift in far_legs:
        leg(x, lift, True)
    for x, lift in near_legs:
        leg(x, lift, False)
    y0 = 3 + bob
    c.rect(5, y0, 13, y0, pal["edge"])
    c.rect(3, y0 + 1, 15, y0 + 5, pal["edge"])
    c.rect(4, y0 + 6, 14, y0 + 6, pal["edge"])
    c.rect(5, y0 + 7, 13, y0 + 7, pal["edge"])
    c.rect(5, y0 + 1, 13, y0 + 6, pal["base"])
    c.rect(4, y0 + 2, 14, y0 + 5, pal["mid"])
    c.rect(6, y0 + 1, 11, y0 + 2, pal["light"])
    c.rect(4, y0 + 5, 14, y0 + 6, pal["dark"])
    for yy in range(y0 + 2, y0 + 6):
        for xx in range(5, 14):
            n = noise2(xx, yy, 78)
            if n > 0.8: c.px(xx, yy, pal["light"])
            elif n < 0.2: c.px(xx, yy, pal["dark"])
    hy = 3 + bob
    c.rect(14, hy, 19, hy, pal["edge"])
    c.rect(13, hy + 1, 20, hy + 8, pal["edge"])
    c.rect(14, hy + 9, 19, hy + 9, pal["edge"])
    c.rect(14, hy + 1, 19, hy + 8, pal["mid"])
    c.rect(14, hy + 1, 18, hy + 3, pal["light"])
    c.rect(16, hy + 2, 20, hy + 8, pal["face"])
    c.rect(17, hy + 2, 20, hy + 4, pal["face_l"])
    c.rect(19, hy + 4, 20, hy + 8, pal["face_d"])
    c.rect(19, hy + 6, 20, hy + 8, pal["nose"])
    c.rect(16, hy + 4, 17, hy + 5, pal["nose"])
    c.px(16, hy + 4, "#ffffff")
    c.rect(14, hy - 1, 15, hy, pal["nose"])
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
    sheet([capybara_frame(i) for i in range(4)]).save(SAFARI / "capy-adult.webp")
    sheet([capybara_frame(i, baby=True) for i in range(4)]).save(SAFARI / "capy-baby.webp")
    sheet([monkey_frame(i) for i in range(4)]).save(SAFARI / "monkey-adult.webp")
    sheet([monkey_frame(i, juvenile=True) for i in range(4)]).save(SAFARI / "monkey-juvenile.webp")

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
        c.save(SAFARI / f"{name}.webp")

    def noise(x: int, y: int, seed: int = 0) -> float:
        v = math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
        return v - math.floor(v)

    # canopy-rail 160x10 seamless: superficie de copa para capibaras + follaje colgante
    c = Canvas(160, 10)
    deep, dark, mid, hi, fleck = "#12251d", "#1d3b2b", "#2f5d3a", "#4f8a4a", "#86b85a"
    for x in range(160):
        n0 = noise(x, 0, 1)
        c.px(x, 0, hi if n0 > 0.82 else (mid if n0 > 0.28 else dark))
        c.px(x, 1, mid if noise(x, 1, 2) > 0.45 else dark)
        for y in range(2, 7):
            col = deep if noise(x, y, 3) > 0.52 else dark
            if noise(x // 2, y // 2, 4) > 0.7:
                col = mid
            if noise(x, y, 5) > 0.94:
                col = hi
            c.px(x, y, col)
        seg = 2 + (1 if noise(x // 2, 0, 6) > 0.45 else 0) + (1 if (x // 4) % 3 == 0 else 0)
        for y in range(6, min(10, 6 + seg)):
            col = deep if noise(x, y, 7) > 0.5 else dark
            if y == min(9, 6 + seg - 1) and noise(x, y, 8) > 0.6:
                col = hi
            c.px(x, y, col)
        if noise(x, 3, 9) > 0.95:
            c.px(x, 3, fleck)
    c.save(SAFARI / "canopy-rail.webp")

    # preview
    preview = Image.new("RGBA", (700, 380), (17, 17, 19, 255))
    x = 10
    for name in ["capy-adult", "capy-baby", "monkey-adult", "monkey-juvenile"]:
        im = Image.open(SAFARI / f"{name}.webp")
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
    "zh": "#171617", "zh2": "#242424", "zh3": "#000000", "zcrown": "#050563",
    "zs": "#F7B694", "zs2": "#EBAD8D", "zs3": "#D69E80", "zhi": "#FFBC99",
    "zi": "#2229B1", "zin": "#151D63", "zw": "#FDFFFB",
    "zb": "#1936D7", "zb2": "#1B0AFF", "zk": "#020500",
    "zL": "#6F7FD8", "zv": "#5C49EE", "zP": "#3F2CD8", "zd": "#20109E", "zc": "#3C52CD",
    "zsleeve": "#101010", "zsleeve2": "#1B1B1B", "zblack": "#000000",
    "zpant": "#080808", "zpant2": "#1F1F1F", "zbelt": "#1936D7", "zshoe": "#2D28D1", "zshoe2": "#2521AD",
    "zear": "#2E35FF", "zear2": "#1B0AFF",
    "steel": "#87919D", "steel2": "#C9D1D9", "steel3": "#F5F8FB", "wood": "#5A3A20", "wood2": "#8A5A34",
}

G = Canvas  # shorthand


def generate_grove():
    # ---- ground tile 32x12 (bloque de pasto estilo Minecraft) ----
    c = Canvas(32, 12)
    G_GRASS_D, G_GRASS, G_GRASS_L, G_GRASS_H = "#35632a", "#4b8838", "#69ad4a", "#8ed15f"
    G_DIRT_D, G_DIRT, G_DIRT_L, G_DIRT_H = "#4a2f1b", "#6b4529", "#865a36", "#a1724a"
    G_STONE, G_STONE_D = "#9b9185", "#766d63"
    for x in range(32):
        lip = 2 if noise2(x // 2, 0, 1) > 0.66 else (1 if noise2(x, 0, 2) > 0.45 else 0)
        for y in range(12):
            if y == 0:
                col = G_GRASS_H if noise2(x, 0, 3) > 0.55 else G_GRASS_L
                if lip == 0 and noise2(x, 0, 4) > 0.5:
                    col = G_GRASS_L
            elif y <= 1 + lip:
                n = noise2(x, y, 5)
                col = G_GRASS_L if n > 0.6 else (G_GRASS if n > 0.2 else G_GRASS_D)
            elif y <= 2 + lip:
                col = G_GRASS_D if noise2(x, y, 6) > 0.35 else G_GRASS
                if noise2(x, y, 7) > 0.8:
                    col = G_GRASS_L
            else:
                n = noise2(x, y, 8)
                col = G_DIRT if n < 0.52 else G_DIRT_L
                if n > 0.86:
                    col = G_DIRT_H
                if n < 0.12:
                    col = G_DIRT_D
                # vetas horizontales de tierra
                if y == 4 and noise2(x, y, 9) > 0.55:
                    col = G_DIRT_D
                if y in (7, 10) and noise2(x, y, 10) > 0.78:
                    col = G_DIRT_H
                # piedritas grises como el bloque oficial
                if y in (6, 7) and 5 <= x <= 7 and (x + y) % 3 != 1:
                    col = G_STONE if (x + y) % 2 == 0 else G_STONE_D
                if y in (9, 10) and 19 <= x <= 22 and (x + y) % 3 != 0:
                    col = G_STONE if noise2(x, y, 11) > 0.3 else G_STONE_D
                if y == 8 and 12 <= x <= 13:
                    col = G_STONE_D
                # costura sutil entre bloques cada 16 px
                if x in (0, 16) and y >= 4:
                    col = G_DIRT_D
            c.px(x, y, col)
    c.save(GROVE / "ground-tile.webp")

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
    c.save(GROVE / "roots-tile.webp")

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
    c.save(GROVE / "root-knot.webp")

    # ---- sol cuadrado estilo Minecraft ----
    c = Canvas(12, 12)
    pal_sun = {"o": "#d9ad45", "y": "#f3d56b", "w": "#fff8dc"}
    c.map([
        "..oooooooo..",
        ".oyyyyyyyyo.",
        "oyywwwwwwyyo",
        "oywwwwwwwwyo",
        "oywwwwwwwwyo",
        "oywwwwwwwwyo",
        "oywwwwwwwwyo",
        "oywwwwwwwwyo",
        "oywwwwwwwwyo",
        "oyywwwwwwyyo",
        ".oyyyyyyyyo.",
        "..oooooooo..",
    ], pal_sun)
    c.save(GROVE / "sun.webp")

    # ---- nubes pixeladas ----
    def cloud(w: int, h: int, name: str, big: bool = True):
        c = Canvas(w, h)
        white, light, shade = "#f7fbff", "#e4eefb", "#bfd4ee"
        if big:
            c.rect(2, h - 3, w - 3, h - 3, light)
            c.rect(1, h - 2, w - 2, h - 2, white)
            c.rect(1, h - 1, w - 2, h - 1, shade)
            c.rect(5, h - 4, w - 6, h - 4, white)
            c.rect(4, h - 5, w - 7, h - 5, white)
            c.rect(7, h - 6, w - 8, h - 6, light)
            c.rect(w - 6, h - 3, w - 4, h - 3, shade)
            c.rect(3, h - 3, 6, h - 3, white)
        else:
            c.rect(2, h - 2, w - 3, h - 2, white)
            c.rect(1, h - 1, w - 2, h - 1, shade)
            c.rect(4, h - 3, w - 6, h - 3, white)
            c.rect(6, h - 4, w - 8, h - 4, light)
        c.save(GROVE / f"{name}.webp")

    cloud(20, 8, "cloud-a", True)
    cloud(14, 6, "cloud-b", False)

    # ---- arbusto voxel 24x11 ----
    c = Canvas(24, 11)
    # racimos de hojas en bloques escalonados
    rects = [(6, 1, 17, 3), (3, 3, 20, 7), (2, 5, 21, 9), (4, 8, 19, 10), (1, 7, 5, 9), (18, 6, 22, 9)]
    for yy in range(11):
        for xx in range(24):
            if any(x0 <= xx <= x1 and y0 <= yy <= y1 for x0, y0, x1, y1 in rects):
                n = noise2(xx // 2, yy // 2, 31)
                col = GR["l3"] if n > 0.45 else GR["l2"]
                if yy <= 3 or (xx < 9 and yy <= 6):
                    col = GR["l4"]
                if n > 0.82 and yy < 9:
                    col = GR["l5"]
                if n < 0.16 or yy >= 9:
                    col = GR["l1"]
                if yy == 10:
                    col = GR["l1"]
                c.px(xx, yy, col)
    # borde oscuro suave (sin contorno negro)
    for xx in range(24):
        for yy in range(11):
            if c.img.getpixel((xx, yy))[3] > 0:
                for nx, ny in ((xx - 1, yy), (xx + 1, yy), (xx, yy - 1), (xx, yy + 1)):
                    if 0 <= nx < 24 and 0 <= ny < 11 and c.img.getpixel((nx, ny))[3] == 0:
                        c.px(xx, yy, GR["l1"])
                        break
    for bx, by in [(7, 6), (15, 8), (18, 5)]:
        c.px(bx, by, "#f2c14e")
        c.px(bx + 1, by, "#d99a2b")
    c.save(GROVE / "bush.webp")

    # ---- tuft + flowers ----
    c = Canvas(7, 5)
    pal = {"a": GR["g3"], "b": GR["g4"], "c": GR["g5"]}
    c.map(["..b....", ".ab..b.", "acaba.b", "abacaba", ".aba.a."], pal)
    c.save(GROVE / "tuft.webp")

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
        c.save(GROVE / f"{name}.webp")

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
    c.save(GROVE / "impact-star.webp")

    def bit(rows: list[str], pal: dict[str, str], name: str):
        c = Canvas(len(rows[0]), len(rows))
        c.map(rows, pal)
        c.save(GROVE / name)

    bit(["aabb", "abbb", ".bbc"], {"a": "#F1CF96", "b": "#D6A064", "c": "#A66B3B"}, "wood-chip-a.webp")
    bit(["abb", "bbc", ".cc"], {"a": "#F1CF96", "b": "#D6A064", "c": "#A66B3B"}, "wood-chip-b.webp")
    bit(["aabbc", ".abbc"], {"a": "#8CCF5A", "b": "#5CA844", "c": "#3F7F34"}, "leaf-a.webp")
    bit(["abb", "abbb", ".bbc"], {"a": "#5CA844", "b": "#3F7F34", "c": "#2C5A2B"}, "leaf-b.webp")

    # ---- oak trunk 10x20 (corteza voxel) ----
    c = Canvas(10, 20)
    T_D, T_B, T_L, T_H = "#3f2816", "#6a4728", "#8a6038", "#a87a4a"
    for y in range(20):
        x0, x1 = (1, 8)
        if y >= 18:
            x0, x1 = 0, 9
        elif y >= 16:
            x0, x1 = 0, 9
        for x in range(x0, x1 + 1):
            col = T_B
            n = noise2(x // 1, y // 2, 41)
            if x in (x0, x1):
                col = T_D
            elif n > 0.72:
                col = T_L
            elif n > 0.5:
                col = T_B
            else:
                col = "#795230"
            if y % 5 == 0 and x not in (x0, x1):
                col = T_D if noise2(x, y, 42) > 0.45 else T_B
            if x >= x1 - 1 and x != x1:
                col = "#5a3c22"
            if noise2(x, y, 43) > 0.9 and x not in (x0, x1):
                col = T_H
            c.px(x, y, col)
    # raices en la base
    for x in (0, 9):
        c.px(x, 18, T_D); c.px(x, 19, T_D)
    # muesca de hachazo en el lado izquierdo
    for y in range(5, 9):
        for x in range(0, 4 - (y - 5) // 2):
            c.px(x, y, GR["cut2"] if y in (6, 7) else GR["cut1"])
    c.px(0, 5, T_D); c.px(0, 8, T_D)
    c.save(GROVE / "oak-trunk.webp")

    # ---- oak canopy 30x26 (copa voxel por bloques) ----
    c = Canvas(30, 26)
    # silueta escalonada de racimos cubicos
    spans = {
        1: (9, 20), 2: (8, 21), 3: (7, 22), 4: (6, 23), 5: (5, 24), 6: (4, 25),
        7: (3, 26), 8: (3, 26), 9: (2, 27), 10: (2, 27), 11: (2, 27), 12: (2, 27),
        13: (3, 26), 14: (3, 26), 15: (4, 25), 16: (4, 25), 17: (5, 24), 18: (5, 24),
        19: (6, 23), 20: (7, 22), 21: (7, 22), 22: (8, 21), 23: (9, 20), 24: (10, 19),
    }
    for y in range(26):
        if y not in spans:
            continue
        x0, x1 = spans[y]
        # recortes irregulares en el borde para look de hojas
        if y in (1, 24):
            x0 += 2; x1 -= 2
        elif y in (2, 23):
            x0 += 1 if y == 2 else 0; x1 -= 1 if y == 2 else 0
        if y in (9, 10, 11):
            x0 += 0
        for x in range(x0, x1 + 1):
            # bloques de textura 2x2 tipo hojas de Minecraft
            n = noise2(x // 2, y // 2, 51)
            col = GR["l2"]
            if n > 0.55:
                col = GR["l3"]
            if n > 0.8 and y < 16:
                col = GR["l4"]
            if y <= 5 and n > 0.5:
                col = GR["l4"]
            if y <= 3 and noise2(x, y, 52) > 0.55:
                col = GR["l5"]
            if y >= 18 or (x > 21 and y > 12):
                col = GR["l2"] if n > 0.35 else GR["l1"]
            if y >= 22:
                col = GR["l1"]
            # borde de copa: verde oscuro, sin negro
            if x == x0 or x == x1 or y == 1 or y == 24:
                col = GR["l1"]
            # pequenos huecos de hoja
            if noise2(x, y, 53) > 0.965 and x0 + 1 < x < x1 - 1 and 3 < y < 21:
                col = CLEAR
            # borde alrededor de huecos
            if col != CLEAR and noise2(x, y, 54) > 0.955 and x0 + 2 < x < x1 - 2 and 4 < y < 20:
                col = GR["l1"]
            c.px(x, y, col)
    # asegurar borde oscuro en pixeles expuestos
    for y in range(26):
        for x in range(30):
            if c.img.getpixel((x, y))[3] > 0:
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < 30 and 0 <= ny < 26 and c.img.getpixel((nx, ny))[3] == 0:
                        c.px(x, y, GR["l1"])
                        break
    c.save(GROVE / "oak-canopy.webp")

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
    sheet(frames).save(GROVE / "zzjuan-chop-sheet.webp")

    # ---- amigos chibi estilo voxel Minecraft (sin contornos negros) ----
    def draw_friend_frame(style: str, frame: int) -> Canvas:
        if style == "alex":
            c = Canvas(18, 24)
            H_L, H, H_D = "#de8231", "#b5551f", "#7e3714"
            S_L, S, S_D = "#f6cda4", "#dda479", "#c38a60"
            T_L, T, T_D = "#63a84a", "#3f7a30", "#2a5120"
            P_L, P, P_D = "#735034", "#4e3420", "#352317"
            # piernas
            for x0, x1, col in [(6, 8, P), (9, 11, P_L)]:
                c.rect(x0, 18, x1, 22, col)
                c.vline(x1, 18, 22, P_D)
            c.hline(6, 8, 22, P_D); c.hline(9, 11, 22, P)
            c.rect(5, 22, 8, 23, "#2c2019"); c.rect(9, 22, 12, 23, "#3a2a20")
            c.px(5, 23, "#1f1611"); c.px(11, 23, "#1f1611")
            # torso (tunica verde)
            c.rect(6, 12, 11, 12, T_L)
            c.rect(5, 12, 12, 17, T)
            c.rect(5, 13, 6, 16, T_L)
            c.vline(12, 12, 17, T_D)
            c.rect(5, 17, 12, 17, T_D)
            c.px(8, 12, S); c.px(9, 12, S_L)
            c.px(7, 15, T_L); c.px(9, 14, T_D); c.px(10, 16, T_D)
            # brazo izquierdo (atras)
            c.rect(4, 13, 5, 17, T_D)
            c.rect(4, 18, 5, 19, S)
            c.px(4, 19, S_D); c.px(5, 18, S_L)
            # cabeza
            c.rect(5, 2, 13, 11, S_L)
            c.rect(13, 5, 13, 10, S)
            c.rect(7, 11, 13, 11, S_D)
            # pelo naranja estilo Alex
            c.rect(4, 2, 13, 4, H)
            c.rect(5, 1, 12, 1, H_L)
            c.rect(4, 2, 6, 10, H)
            c.rect(4, 5, 5, 10, H_D)
            c.rect(7, 5, 9, 6, H)
            c.px(10, 5, H_L)
            c.px(4, 3, H_L); c.px(6, 2, H_L); c.px(8, 2, H_L); c.px(11, 3, H_L)
            c.px(13, 4, H); c.px(13, 5, H)
            c.px(12, 11, S_D)
            # ojo y boca
            c.px(10, 6, "#ffffff"); c.px(11, 6, "#40291d")
            c.px(11, 7, "#40291d")
            c.px(11, 9, S_D); c.px(12, 9, S_D)
            # brazo derecho saludando
            hands = [(14, 6), (16, 7), (15, 8), (14, 6)]
            hx, hy = hands[frame]
            c.line(12, 14, hx, hy, T_D, 2)
            c.line(12, 14, hx, hy, T, 1)
            c.rect(hx - 1, hy - 1, hx, hy, S_L)
            c.px(hx, hy, S); c.px(hx - 1, hy - 1, S_L)
            return c

        if style == "steve":
            c = Canvas(20, 18)
            H_L, H, H_D = "#7d5030", "#59381f", "#3a2414"
            S_L, S, S_D = "#d09a72", "#b07a55", "#8e5d3f"
            T_L, T, T_D = "#43b0bc", "#2a7d87", "#195860"
            P_L, P, P_D = "#4a53a8", "#343b86", "#252a60"
            # piernas sentadas hacia la derecha
            c.rect(9, 13, 17, 15, P)
            c.rect(10, 12, 14, 13, P_L)
            c.vline(10, 14, 15, P_D); c.hline(10, 17, 15, P_D)
            c.rect(17, 13, 19, 16, "#2d2a33")
            c.rect(17, 13, 18, 13, "#45414d")
            c.px(19, 16, "#1d1a21")
            # torso camiseta cyan
            c.rect(6, 7, 13, 13, T)
            c.rect(7, 7, 12, 7, T_L)
            c.rect(6, 8, 7, 12, T_L)
            c.vline(13, 7, 13, T_D)
            c.rect(6, 13, 13, 13, T_D)
            c.px(9, 11, T_L); c.px(11, 10, T_D)
            # brazo apoyado a la izquierda
            c.line(7, 9, 4, 13, T_D, 2)
            c.line(7, 9, 4, 13, T, 1)
            c.rect(3, 14, 5, 15, S)
            c.px(3, 15, S_D); c.px(5, 14, S_L)
            # cabeza
            yy = 1 if frame in (1, 3) else 0
            c.rect(6, 2 + yy, 13, 9 + yy, S_L)
            c.rect(13, 5 + yy, 13, 9 + yy, S_D)
            c.rect(8, 9 + yy, 13, 9 + yy, S_D)
            # pelo castano
            c.rect(5, 1 + yy, 13, 4 + yy, H)
            c.rect(6, 0 + yy, 12, 0 + yy, H_L)
            c.rect(5, 2 + yy, 6, 8 + yy, H)
            c.rect(5, 5 + yy, 5, 8 + yy, H_D)
            c.rect(7, 4 + yy, 9, 4 + yy, H)
            c.px(6, 1 + yy, H_L); c.px(9, 1 + yy, H_L); c.px(11, 1 + yy, H_L)
            c.px(12, 4 + yy, H_D)
            # ojos (parpadea en frames 2-3)
            if frame in (2, 3):
                c.px(10, 6 + yy, S_D); c.px(11, 6 + yy, S_D)
            else:
                c.px(10, 6 + yy, "#ffffff"); c.px(11, 6 + yy, "#3a2a20")
                c.px(10, 7 + yy, "#ffffff"); c.px(11, 7 + yy, "#3a2a20")
            c.px(11, 8 + yy, S_D)
            # nariz
            c.px(13, 7 + yy, S)
            return c

        # beanie (se dibuja mirando a la derecha y se voltea al guardar)
        c = Canvas(18, 23)
        B_L, B, B_D = "#f3cf5c", "#d2a536", "#a57a22"
        P_L, P, P_D = "#8559be", "#5a3688", "#3d2464"
        S_L, S, S_D = "#f6cda4", "#dda479", "#c38a60"
        H = "#33212b"
        # piernas
        for x0, x1, col in [(6, 8, "#262c40"), (9, 11, "#1c2032")]:
            c.rect(x0, 17, x1, 21, col)
        c.hline(5, 8, 22, "#171a27"); c.hline(9, 12, 22, "#171a27")
        c.px(5, 22, "#2b2f43"); c.px(11, 22, "#2b2f43")
        # hoodie morado
        c.rect(6, 11, 11, 11, P_L)
        c.rect(5, 11, 12, 16, P)
        c.rect(5, 12, 6, 15, P_L)
        c.vline(12, 11, 16, P_D)
        c.rect(5, 16, 12, 16, P_D)
        c.px(8, 12, P_L); c.px(9, 13, P_D); c.px(7, 15, P_L)
        c.px(7, 11, S); c.px(8, 11, S_L)
        # cabeza
        c.rect(5, 3, 13, 10, S_L)
        c.rect(13, 5, 13, 9, S_D)
        c.rect(7, 10, 13, 10, S_D)
        c.rect(4, 4, 6, 9, H)
        c.px(6, 5, H)
        # gorro amarillo
        c.rect(4, 1, 13, 3, B)
        c.rect(5, 0, 12, 0, B_L)
        c.rect(4, 3, 13, 4, B_D)
        c.rect(5, 1, 8, 1, B_L)
        c.px(13, 3, B_D); c.px(13, 4, B)
        # ojo y boca
        c.px(10, 6, "#ffffff"); c.px(11, 6, "#3a2a20")
        c.px(11, 7, "#3a2a20")
        c.px(11, 9, S_D)
        # brazos arriba (frames)
        up = [(0, 0), (0, -1), (1, -2), (0, -1)][frame % 4]
        c.line(12, 13, 15, 9 + up[1], P_D, 2)
        c.line(12, 13, 15, 9 + up[1], P, 1)
        c.rect(15, 7 + up[1], 16, 8 + up[1], S_L)
        c.px(16, 8 + up[1], S)
        c.line(5, 13, 2, 10 + up[1], P_D, 2)
        c.rect(1, 8 + up[1], 2, 9 + up[1], S_L)
        return c

    sheet([draw_friend_frame("alex", i) for i in range(4)]).save(GROVE / "friend-alex-wave-sheet.webp")
    sheet([draw_friend_frame("steve", i) for i in range(4)]).save(GROVE / "friend-steve-sit-sheet.webp")
    sheet([draw_friend_frame("beanie", i).flip_x() for i in range(4)]).save(GROVE / "friend-beanie-cheer-sheet.webp")

    # ---- gallina voxel 12x10 mirando a la izquierda ----
    def chicken_frame(frame: int) -> Canvas:
        c = Canvas(12, 10)
        W_L, W, W_D = "#ffffff", "#f4f0e6", "#cfc8ba"
        # cuerpo
        c.rect(4, 3, 9, 7, W)
        c.rect(4, 4, 8, 5, W_L)
        c.rect(4, 7, 9, 7, W_D)
        c.vline(9, 4, 6, W_D)
        # ala
        c.rect(6, 4, 8, 5, "#e2dcd0")
        c.px(7, 5, W_D)
        # cola
        c.rect(9, 2, 10, 4, W)
        c.px(10, 2, W_L); c.px(11, 2, W_D); c.px(11, 3, W)
        # patas
        c.vline(5, 8, 9, "#e39a2b"); c.vline(8, 8, 9, "#c97f1d")
        c.px(4, 9, "#e39a2b"); c.px(7, 9, "#c97f1d")
        # cabeza segun frame
        hx = [1, 2, 3, 2][frame]
        hy = [1, 2, 5, 3][frame]
        c.rect(2, hy, 4, hy + 2, W)
        c.rect(2, hy, 3, hy, W_L)
        c.px(3, hy + 1, "#33291f")
        c.px(1, hy + 1, "#f3a72f"); c.px(0, hy + 1, "#c97f1d")
        c.px(2, hy + 2, "#d8483c")
        if frame == 2:
            c.rect(2, 5, 4, 7, W)
            c.px(1, 6, "#f3a72f"); c.px(0, 7, "#c97f1d")
            c.px(3, 6, "#33291f"); c.px(3, 8, "#d8483c")
        return c

    sheet([chicken_frame(i) for i in range(4)]).save(GROVE / "chicken-peck-sheet.webp")

    # preview
    prev = Image.new("RGBA", (860, 500), (22, 23, 26, 255))
    x = 10
    for n in ["zzjuan-chop-sheet", "oak-trunk", "oak-canopy", "friend-alex-wave-sheet", "friend-steve-sit-sheet", "friend-beanie-cheer-sheet", "chicken-peck-sheet", "bush", "sun"]:
        im = Image.open(GROVE / f"{n}.webp").convert("RGBA")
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
