"""Genera los sprites pixel-art de los divisores (safari y diorama Minecraft).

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

    def map(
        self,
        rows: list[str],
        palette: dict[str, str],
        ox: int = 0,
        oy: int = 0,
        scale: int = 1,
        flip: bool = False,
    ):
        for j, row in enumerate(rows):
            cols = list(row)
            if flip:
                cols = cols[::-1]
            for i, ch in enumerate(cols):
                if ch in palette:
                    col = palette[ch]
                    if scale == 1:
                        self.px(ox + i, oy + j, col)
                    else:
                        self.rect(
                            ox + i * scale,
                            oy + j * scale,
                            ox + (i + 1) * scale - 1,
                            oy + (j + 1) * scale - 1,
                            col,
                        )

    def blit(self, other: "Canvas", ox: int = 0, oy: int = 0):
        self.img.alpha_composite(other.img, (ox, oy))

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
# SAFARI (solo monos y lianas colgando de la copa)
# ---------------------------------------------------------------------------

SAF = {
    "wo": "#2b160a", "wd": "#6b3f1d", "wm": "#9a5f2c", "wl": "#d7a36a", "wh": "#f0c995",
    "bd": "#f59e0b", "by": "#fde68a",
    "v1": "#2f5d34", "v2": "#4f8a4a", "v3": "#86b85a",
}


def monkey_frame(frame: int, juvenile: bool = False) -> Canvas:
    if not juvenile:
        c = Canvas(28, 32)
        c.vline(13, 0, 8, SAF["v1"])
        c.vline(14, 0, 8, SAF["v2"])
        c.px(15, 3, SAF["v3"])
        c.px(12, 5, SAF["v2"])
        hand_l = [8, 9, 10, 9][frame]
        hand_r = [10, 9, 8, 9][frame]
        c.line(11, 14, 11, hand_l, SAF["wo"], 2)
        c.line(12, 14, 11, hand_l, SAF["wd"], 1)
        c.line(16, 14, 16, hand_r, SAF["wo"], 2)
        c.line(15, 14, 16, hand_r, SAF["wd"], 1)
        c.px(10, hand_l, SAF["wo"]); c.px(11, hand_l, SAF["wh"]); c.px(12, hand_l, SAF["wo"])
        c.px(15, hand_r, SAF["wo"]); c.px(16, hand_r, SAF["wh"]); c.px(17, hand_r, SAF["wo"])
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
        leg_dx = [0, 1, 0, -1][frame]
        for lx, col in [(11, SAF["wd"]), (15, SAF["wm"])]:
            c.rect(lx - 1, 21, lx + 2, 27, SAF["wo"])
            c.rect(lx, 21, lx + 1, 26, col)
            c.hline(lx, lx + 2, 27, SAF["wo"])
            c.px(lx, 26, SAF["wh"]); c.px(lx + 1, 26, SAF["wh"])
        c.vline(11 - leg_dx, 22, 26, SAF["wo"])
        c.rect(9, 14, 18, 14, SAF["wo"])
        c.rect(8, 15, 19, 15, SAF["wo"])
        c.rect(8, 16, 19, 21, SAF["wo"])
        c.rect(9, 22, 18, 22, SAF["wo"])
        c.rect(10, 15, 17, 15, SAF["wd"])
        c.rect(9, 16, 18, 21, SAF["wm"])
        c.rect(12, 16, 16, 21, SAF["wl"])
        c.rect(12, 19, 16, 22, SAF["wh"])
        c.rect(9, 16, 10, 21, SAF["wd"])
        c.rect(11, 9, 18, 9, SAF["wo"])
        c.rect(10, 10, 19, 10, SAF["wo"])
        c.rect(9, 11, 20, 15, SAF["wo"])
        c.rect(10, 16, 19, 16, SAF["wo"])
        c.rect(11, 17, 18, 17, SAF["wo"])
        c.rect(11, 10, 18, 16, SAF["wm"])
        c.rect(12, 12, 17, 16, SAF["wl"])
        c.rect(13, 13, 16, 16, SAF["wh"])
        c.px(8, 13, SAF["wo"]); c.px(8, 14, SAF["wo"]); c.px(9, 13, SAF["wd"])
        c.px(21, 13, SAF["wo"]); c.px(21, 14, SAF["wo"]); c.px(20, 13, SAF["wd"])
        c.rect(10, 11, 19, 12, SAF["bd"])
        c.px(13, 11, SAF["by"]); c.px(14, 11, SAF["by"])
        c.px(10, 12, SAF["bd"]); c.px(19, 12, SAF["bd"])
        c.px(8, 12, SAF["bd"]); c.px(7, 13, SAF["bd"]); c.px(7, 14, "#b45309")
        c.px(13, 13, SAF["wo"]); c.px(13, 14, SAF["wo"])
        c.px(17, 13, SAF["wo"]); c.px(17, 14, SAF["wo"])
        c.px(16, 13, SAF["wl"])
        c.px(12, 9, SAF["wd"]); c.px(15, 9, SAF["wd"]); c.px(13, 10, SAF["wd"])
        return c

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
    for lx in (9, 12):
        c.rect(lx - 1, 18, lx + 1, 23, SAF["wo"])
        c.vline(lx, 18, 22, SAF["wm"] if lx == 12 else SAF["wd"])
        c.hline(lx - 1, lx + 1, 23, SAF["wo"])
        c.px(lx, 22, SAF["wh"])
    c.rect(7, 12, 15, 12, SAF["wo"])
    c.rect(6, 13, 16, 18, SAF["wo"])
    c.rect(7, 19, 15, 19, SAF["wo"])
    c.rect(7, 13, 15, 18, SAF["wm"])
    c.rect(9, 14, 13, 18, SAF["wl"])
    c.rect(9, 16, 13, 19, SAF["wh"])
    c.rect(7, 14, 8, 18, SAF["wd"])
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
    sheet([monkey_frame(i) for i in range(4)]).save(SAFARI / "monkey-adult.webp")
    sheet([monkey_frame(i, juvenile=True) for i in range(4)]).save(SAFARI / "monkey-juvenile.webp")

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

    c = Canvas(160, 10)
    deep, dark, mid, hi, fleck = "#12251d", "#1d3b2b", "#2f5d3a", "#4f8a4a", "#86b85a"
    for x in range(160):
        n0 = noise2(x, 0, 1)
        c.px(x, 0, hi if n0 > 0.82 else (mid if n0 > 0.28 else dark))
        c.px(x, 1, mid if noise2(x, 1, 2) > 0.45 else dark)
        for y in range(2, 7):
            col = deep if noise2(x, y, 3) > 0.52 else dark
            if noise2(x // 2, y // 2, 4) > 0.7:
                col = mid
            if noise2(x, y, 5) > 0.94:
                col = hi
            c.px(x, y, col)
        seg = 2 + (1 if noise2(x // 2, 0, 6) > 0.45 else 0) + (1 if (x // 4) % 3 == 0 else 0)
        for y in range(6, min(10, 6 + seg)):
            col = deep if noise2(x, y, 7) > 0.5 else dark
            if y == min(9, 6 + seg - 1) and noise2(x, y, 8) > 0.6:
                col = hi
            c.px(x, y, col)
        if noise2(x, 3, 9) > 0.95:
            c.px(x, 3, fleck)
    c.save(SAFARI / "canopy-rail.webp")


# ---------------------------------------------------------------------------
# GROVE: Reinterpretacion 1:1 de Minecraft "Play With Friends Online" + Capibaras
#
# Sistema de dos escalas identico al key-art oficial de Mojang (168x90 logicos):
#   - Plano medio (izquierda): 1x1 px logico (bloques de 8x8), paleta fria atmosferica.
#   - Primer plano (derecha/base): 2x2 px logico (bloques de 16x16), paleta calida vibrante.
#   - Cielo en 3 bandas planas (#a6cdff / #8dc0ff / #75b2ff), dejando 8u transparentes arriba
#     para que la copa del roble gigante sobresalga del horizonte.
# ---------------------------------------------------------------------------

BLOCK_8X8 = [
    "ABCCBDCE",
    "FGFACFAF",
    "HFIFFIFJ",
    "JHJHKJHK",
    "JFIIJJJH",
    "IHJKHJIH",
    "FHFHIHHJ",
    "HJHJJFJI",
]

FG_BLOCK_PAL = {
    "A": "#61a137", "B": "#73b349", "C": "#6aaa40", "D": "#509026", "E": "#83b253", "G": "#5f9f35",
    "F": "#593d29", "H": "#79553a", "I": "#b9855c", "J": "#966c4a", "K": "#745844",
}

MG_BLOCK_PAL = {
    "A": "#62a256", "B": "#72b265", "C": "#6aaa5d", "D": "#539448", "E": "#7fb16d", "G": "#60a054",
    "F": "#5b4e4a", "H": "#776258", "I": "#ad8a75", "J": "#8f7566", "K": "#736561",
}

MG_DIRT_ONLY = [
    "HFIFFIFJ",
    "JHJHKJHK",
    "JFIIJJJH",
    "IHJKHJIH",
    "FHFHIHHJ",
    "HJHJJFJI",
    "IHFJJHFI",
    "FJIHKFHJ",
]

MG_STONE_8X8 = [
    "ABCCBDAB",
    "CCDEABCC",
    "BAACCEBD",
    "DECBBAAC",
    "ABDDCEBA",
    "CCBAADEC",
    "BDCECBBA",
    "EAABDDCE",
]
MG_STONE_PAL = {
    "A": "#8a7d7e", "B": "#756d72", "C": "#636169", "D": "#52525d", "E": "#484b58",
}


def draw_block(c: Canvas, ox: int, oy: int, rows: list[str], pal: dict[str, str], scale: int = 1, flip: bool = False):
    c.map(rows, pal, ox=ox, oy=oy, scale=scale, flip=flip)


def build_sun() -> Canvas:
    """Sol cuadrado iconico 32x32 de Play_With_Friends_Online."""
    c = Canvas(32, 32)
    c.rect(0, 0, 31, 31, "#e8d89e")
    c.rect(4, 4, 27, 27, "#e8e1bc")
    c.rect(6, 6, 25, 25, "#e8f2ff")
    return c


def build_clouds() -> tuple[Canvas, Canvas]:
    """Nubes escalonadas planas en #cde3ff como el arte oficial."""
    ca = Canvas(16, 8)
    ca.rect(4, 0, 15, 3, "#cde3ff")
    ca.rect(0, 4, 11, 7, "#cde3ff")

    cb = Canvas(16, 8)
    cb.rect(4, 0, 15, 3, "#cde3ff")
    cb.rect(0, 4, 15, 7, "#cde3ff")
    return ca, cb


def build_horizon_hills() -> Canvas:
    """Silueta voxel de colinas/arboles lejanos en #6aa7f5 y #5393e4 (128x36 seamless)."""
    c = Canvas(128, 36)
    far_h = [
        10, 10, 14, 14, 18, 18, 18, 14, 10, 10, 6, 6, 10, 16, 20, 20,
        16, 16, 10, 10, 14, 22, 22, 18, 14, 8, 8, 14, 18, 18, 14, 10,
    ]
    for i, h in enumerate(far_h):
        c.rect(i * 4, 36 - h, i * 4 + 3, 35, "#6aa7f5")
    mid_h = [
        6, 10, 10, 14, 14, 10, 8, 8, 6, 10, 14, 14, 14, 10, 10, 6,
        10, 12, 16, 16, 12, 12, 8, 8, 12, 16, 16, 12, 10, 6, 6, 8,
    ]
    for i, h in enumerate(mid_h):
        c.rect(i * 4, 36 - h, i * 4 + 3, 35, "#5393e4")
    return c


def build_oak_tree(scale: int) -> Canvas:
    """Roble Minecraft 1:1 en T cubica con cara derecha sombreada en pizarra.
    scale=1 -> 36x32 (plano medio frio), scale=2 -> 72x64 (primer plano calido).
    """
    w, h = 36 * scale, 32 * scale
    c = Canvas(w, h)

    if scale == 1:
        leaf_lit = ["#28825c", "#207668", "#1b7a53", "#14725b", "#136e5f", "#136a5d"]
        leaf_dark = "#10615d"
        leaf_shade = ["#324c5e", "#2d4557", "#364f60"]
        bark_cols = ["#726155", "#6a5a4e", "#5a4e46", "#4b433f"]
        bark_shade = ["#453a42", "#3d343c", "#4a3e48"]
    else:
        leaf_lit = ["#1c7b3e", "#157147", "#136d4c", "#0d7233", "#05683d", "#036342", "#045e40"]
        leaf_dark = "#005440"
        leaf_shade = ["#36474b", "#3a4b49", "#314249"]
        bark_cols = ["#795c39", "#735436", "#6a4b2e", "#583d24", "#46301c"]
        bark_shade = ["#452a26", "#3f2520", "#351f18", "#2a1814"]

    def put(gx: int, gy: int, col: str):
        c.rect(gx * scale, gy * scale, (gx + 1) * scale - 1, (gy + 1) * scale - 1, col)

    # Tronco: gx=12..23 (12 texels), gy=16..31 (16 texels)
    for gy in range(16, 32):
        for gx in range(12, 24):
            nv = noise2(gx, gy // 3, 21 + scale)
            if gx >= 20:
                col = bark_shade[int(nv * len(bark_shade)) % len(bark_shade)]
            else:
                col = bark_cols[int(nv * len(bark_cols)) % len(bark_cols)]
                if gy == 16:
                    col = bark_shade[0]
            put(gx, gy, col)

    # Copa superior: gx=8..27 (20 texels), gy=0..7 (8 texels), cara derecha sombreada 3 texels
    for gy in range(0, 8):
        for gx in range(8, 28):
            n = noise2(gx, gy, 31 + scale)
            if gx >= 25:
                col = leaf_shade[int(n * len(leaf_shade)) % len(leaf_shade)]
            else:
                col = leaf_lit[int(n * len(leaf_lit)) % len(leaf_lit)]
                if (gx + gy) % 5 == 0 and n < 0.35:
                    col = leaf_dark
            put(gx, gy, col)

    # Copa inferior: gx=0..35 (36 texels), gy=8..15 (8 texels), cara derecha sombreada 3 texels
    for gy in range(8, 16):
        for gx in range(0, 36):
            n = noise2(gx, gy, 41 + scale)
            if gx >= 33:
                col = leaf_shade[int(n * len(leaf_shade)) % len(leaf_shade)]
            elif gy == 15 and n < 0.55:
                col = leaf_dark
            else:
                col = leaf_lit[int(n * len(leaf_lit)) % len(leaf_lit)]
                if n < 0.16:
                    col = leaf_dark
            put(gx, gy, col)

    return c


def build_fg_terrace_upper() -> Canvas:
    """Tile 32x26 seamless: bloque superior 16x16 (y=0..15) + borde de tierra inferior (y=16..25)."""
    c = Canvas(32, 26)
    draw_block(c, 0, 0, BLOCK_8X8, FG_BLOCK_PAL, scale=2, flip=False)
    draw_block(c, 16, 0, BLOCK_8X8, FG_BLOCK_PAL, scale=2, flip=True)
    # Segunda terraza justo debajo (y=16..25, 5 texels de altura visibles)
    draw_block(c, 0, 16, BLOCK_8X8[:5], FG_BLOCK_PAL, scale=2, flip=True)
    draw_block(c, 16, 16, BLOCK_8X8[:5], FG_BLOCK_PAL, scale=2, flip=False)
    return c


def build_fg_terrace_lower() -> Canvas:
    """Tile 32x10 seamless: terraza inferior del primer plano (y=80..89)."""
    c = Canvas(32, 10)
    draw_block(c, 0, 0, BLOCK_8X8[:5], FG_BLOCK_PAL, scale=2, flip=False)
    draw_block(c, 16, 0, BLOCK_8X8[:5], FG_BLOCK_PAL, scale=2, flip=True)
    return c


def build_mg_hill_tile() -> Canvas:
    """Tile 32x38 seamless para extender la colina izquierda del plano medio en pantallas anchas."""
    c = Canvas(32, 38)
    for bx in range(4):
        flip = (bx % 2 == 1)
        draw_block(c, bx * 8, 0, BLOCK_8X8, MG_BLOCK_PAL, scale=1, flip=flip)
        draw_block(c, bx * 8, 8, MG_DIRT_ONLY, MG_BLOCK_PAL, scale=1, flip=not flip)
        draw_block(c, bx * 8, 16, MG_DIRT_ONLY, MG_BLOCK_PAL, scale=1, flip=flip)
        draw_block(c, bx * 8, 24, BLOCK_8X8[:6], MG_BLOCK_PAL, scale=1, flip=not flip)
        draw_block(c, bx * 8, 30, MG_STONE_8X8, MG_STONE_PAL, scale=1, flip=flip)
    return c


def build_mg_cliff_cave() -> Canvas:
    """Terreno 1:1 izquierdo del plano medio (74x38, de y=52 a y=89) con cueva y roca."""
    c = Canvas(74, 38)
    # Nivel superior colina: x=0..34, y=0..7 (logico y=52..59)
    for bx in range(5):
        draw_block(c, bx * 8, 0, BLOCK_8X8, MG_BLOCK_PAL, scale=1, flip=(bx % 2 == 1))
    # Recorte limpio en x=35..39
    c.rect(35, 0, 39, 7, CLEAR)

    # Nivel cueva: y=8..23 (logico y=60..75)
    # Pilar izquierdo x=0..10
    draw_block(c, 0, 8, MG_DIRT_ONLY, MG_BLOCK_PAL, scale=1)
    draw_block(c, 8, 8, MG_DIRT_ONLY, MG_BLOCK_PAL, scale=1, flip=True)
    draw_block(c, 0, 16, BLOCK_8X8, MG_BLOCK_PAL, scale=1, flip=True)
    draw_block(c, 8, 16, BLOCK_8X8, MG_BLOCK_PAL, scale=1)
    # Pilar derecho de la cueva x=27..34
    draw_block(c, 27, 8, MG_DIRT_ONLY, MG_BLOCK_PAL, scale=1)
    draw_block(c, 27, 16, MG_DIRT_ONLY, MG_BLOCK_PAL, scale=1, flip=True)

    # Boca de la cueva 16x16: x=11..26, y=8..23
    cave_cols = ["#232741", "#282b47", "#2b2f48", "#30314b", "#35354d"]
    for yy in range(8, 24):
        for xx in range(11, 27):
            n = noise2(xx, yy, 91)
            col = cave_cols[int(n * len(cave_cols)) % len(cave_cols)]
            c.px(xx, yy, col)
    # Borde calido superior de la cueva (luz de la antorcha en el dintel)
    for xx in range(11, 27):
        c.px(xx, 7, "#b59f71" if noise2(xx, 7, 92) > 0.45 else "#998558")
        if xx in range(16, 25):
            c.px(xx, 8, "#413d50" if xx % 2 == 0 else "#333349")

    # Cornisa de pasto a la derecha de la cueva (donde se sienta el capibara y esta el arbol chico):
    # x=35..66, y=16..23 (logico y=68..75)
    for bx in range(4):
        draw_block(c, 35 + bx * 8, 16, BLOCK_8X8, MG_BLOCK_PAL, scale=1, flip=(bx % 2 == 1))

    # Brizna de pasto pixelada junto al tronco del arbol chico (x=51..58, y=12..15)
    tuft = [
        "....g...",
        ".g..g.l.",
        ".lg.lgl.",
        "glgglggl",
    ]
    c.map(tuft, {"g": "#539448", "l": "#72b265"}, ox=51, oy=12)

    # Terraza baja de pasto/tierra x=0..69, y=24..31 (logico y=76..83)
    for bx in range(9):
        draw_block(c, bx * 8, 24, BLOCK_8X8, MG_BLOCK_PAL, scale=1, flip=(bx % 2 == 0))
    c.rect(70, 24, 73, 31, CLEAR)

    # Estrato de piedra/cobblestone en esquina inferior izquierda x=0..23, y=30..37 (logico y=82..89)
    for bx in range(3):
        draw_block(c, bx * 8, 30, MG_STONE_8X8, MG_STONE_PAL, scale=1, flip=(bx % 2 == 1))
    return c


def build_steve_sheet() -> Canvas:
    """Steve 1:1 en primer plano (22x32, texeles 2x2) visto 3/4 de espaldas, 4 frames sutiles."""
    base_rows = [
        "AAABBBBBBBB",
        "AAABBBBBBBB",
        "AAABBBBBBBB",
        "AAABBBBBBBB",
        "ACABBBBBBBB",
        "CCABBBBBBBB",
        "CAABBBBBBBB",
        "CCCDBBBBBBD",
        ".FFGHGGGGH.",
        ".FFGHGGGGH.",
        ".CCDHGGGGJ.",
        ".CCDHGGGGJ.",
        ".CCDKLGGMJ.",
        "..NNLLLMM..",
        "..NNLLLMM..",
        "..OOPPPQQ..",
    ]
    pal = {
        "A": "#4a2b17", "B": "#2b170e", "C": "#b07e64", "D": "#a76a46",
        "F": "#00afaf", "G": "#1b7370", "H": "#186267", "J": "#9b5635",
        "K": "#36215e", "L": "#422c68", "M": "#3c2667", "N": "#463aa5",
        "O": "#6b6b6b", "P": "#4f443a", "Q": "#4b4037",
    }
    frames = []
    for f in range(4):
        c = Canvas(22, 32)
        c.map(base_rows, pal, scale=2)
        # Sutil respiracion en hombros/cabeza en frame 2 (1 px logico)
        if f == 2:
            c = Canvas(22, 32)
            # piernas fijas (filas 13..15 -> y=26..31)
            c.map(base_rows[13:], pal, ox=0, oy=26, scale=2)
            # torso y cabeza suben/bajan 1 px logico
            c.map(base_rows[:13], pal, ox=0, oy=1, scale=2)
        frames.append(c)
    return sheet(frames)


def build_chicken_sheet() -> Canvas:
    """Gallina 1:1 en primer plano (16x14, texeles 2x2), 4 frames con cabeceo/picoteo suave."""
    pal = {
        "B": "#ecebfa", "C": "#e0ddec", "H": "#cfcae0",
        "G": "#efd97d", "J": "#e8c669",
    }
    f0 = [
        ".BBCCC..",
        ".BBCCC..",
        "GBBCCC..",
        ".BBBBCCC",
        ".BBCBCHC",
        ".BBCBCCC",
        "...J.J..",
    ]
    f1 = [
        "........",
        ".BBCCC..",
        "GBBCCC..",
        ".BBBBCCC",
        ".BBCBCHC",
        ".BBCBCCC",
        "...J.J..",
    ]
    f2 = [
        ".BBCCC..",
        ".BBCCC..",
        "GBBCCC..",
        ".BBBBCCC",
        ".BBCBCHC",
        ".BBCBCCC",
        "..J..J..",
    ]
    frames = []
    for rows in (f0, f0, f1, f2):
        c = Canvas(16, 14)
        c.map(rows, pal, scale=2)
        frames.append(c)
    return sheet(frames)


def build_crafter_sheet() -> Canvas:
    """Amiga rubia + mesa de crafteo + pico flotante 1:1 (24x18 plano medio), 4 frames."""
    # Cuerpo + cabeza + mesa de crafteo (exacto de Play_With_Friends_Online)
    pal = {
        "A": "#cea76c", "B": "#dcd88b", "D": "#685c41", "E": "#9aa3b0", "F": "#7e8794",
        "G": "#b38666", "H": "#dae4f0", "I": "#36655d", "J": "#63493d", "K": "#1d2447",
        "L": "#2d2e5c", "M": "#9a6853", "N": "#bd956e", "O": "#675e4d", "P": "#ac9778",
        "Q": "#4e4042", "R": "#724a42", "S": "#433f35", "T": "#363137", "U": "#534b3d",
        "V": "#5a4645", "W": "#403538", "X": "#3f363a", "Y": "#323431", "Z": "#413871",
        "a": "#6d4f98", "c": "#131d31", "d": "#c7d1de", "e": "#aab4c0", "f": "#525c69",
        "g": "#606a78", "h": "#a97f64", "i": "#482834", "j": "#8f5448", "k": "#7c4842",
    }
    base = [
        "AAABBBBBBBB.............",
        "AAABBBBBAAB.............",
        "AAABBBBGGGB.............",
        "AAABGGGGGGB.............",
        "AAABHIGGHIB.............",
        "AAABGGGGGGB.............",
        "AAABGGJJGGB.............",
        "AAABBGGGGBB.............",
        ".KKLKMNNLKLMOPPQRQPOSTT.",
        ".KKLKMNNLKLMOPPPQPPOSUU.",
        ".KKLKMNNLKLMOVWOXOVOSYS.",
        "..ZZaaKaa...OVWPQPVOSYU.",
        "..ccLLKLL...dddeQddOSfU.",
        "..ccKKKKK...dVWOXddOSgS.",
        "..MMGGGhh...OPPPQddOSgU.",
        "..iijjjkk...OPPPQPPOSUU.",
    ]
    pickaxe = [
        "....D....",
        ".EEEEEEF.",
        "EEF.D.EEF",
        "....D....",
        "....D....",
        "....D....",
        "....D....",
    ]
    frames = []
    for f in range(4):
        c = Canvas(24, 18)
        rows = list(base)
        if f == 3:
            # Parpadeo suave en frame 3
            rows[4] = "AAABGGGGGGB............."
        c.map(rows, pal, ox=0, oy=2)
        # Pico flotando y subiendo/bajando suavemente sobre la mesa de crafteo
        py = [1, 0, 1, 2][f]
        c.map(pickaxe, pal, ox=13, oy=py)
        frames.append(c)
    return sheet(frames)


def build_miner_sheet() -> Canvas:
    """Minero en la cueva sosteniendo antorcha animada 1:1 (18x16 plano medio), 4 frames."""
    pal = {
        "b": "#455861", "c": "#23303c",
        "o": "#e8f2ff", "p": "#b98969", "q": "#74514c", "u": "#9a6853",
        "1": "#246a4d", "2": "#387a45", "3": "#4882c5", "4": "#67903f", "5": "#287253",
        "6": "#94a19e", "7": "#385da7", "8": "#67728c", "9": "#434e66",
        "$": "#3d475d", "%": "#232e3f", "&": "#a97f64", "*": "#303b4b", "=": "#445162",
        "x": "#b2874f", "y": "#8b6243", "z": "#a48266", "0": "#68544c",
        "f1": "#fff4bc", "f2": "#ffdc6b", "f3": "#e8b528", "f4": "#e8803d", "f5": "#c55f28",
        "s1": "#6a645a", "s2": "#4e4b52",
    }
    miner_body = [
        ".......bbbbbbbccc.",
        ".......bbbbbbbccc.",
        ".......bbbbbbbccc.",
        ".......bbbbbbbccc.",
        "......coppcopcqq..",
        "......pppppppuuu..",
        "......ppqqpppuuu..",
        "......pppppppuuu..",
        "....uu123222445...",
        "....uu126222445...",
        "....uu337763889...",
        "......337733$$%...",
        "......&&uu33889*..",
        "......==**3337u*..",
    ]
    frames = []
    for f in range(4):
        c = Canvas(18, 16)
        c.map(miner_body, pal, ox=0, oy=2)
        # Mano sosteniendo la antorcha
        c.rect(3, 10, 4, 12, "#b98969")
        c.px(4, 12, "#9a6853")
        # Palo de la antorcha
        c.vline(2, 8, 12, "#8b6243")
        c.vline(3, 8, 10, "#b2874f")
        # Llama parpadeante de 4 frames + chispita de humo
        if f == 0:
            c.rect(2, 5, 3, 7, pal["f3"])
            c.px(2, 6, pal["f1"]); c.px(3, 6, pal["f2"])
            c.px(2, 4, pal["f4"]); c.px(3, 5, pal["f4"])
            c.px(2, 2, pal["s1"]); c.px(3, 1, pal["s2"])
        elif f == 1:
            c.rect(2, 5, 3, 7, pal["f2"])
            c.px(2, 6, pal["f1"]); c.px(3, 7, pal["f3"])
            c.px(3, 4, pal["f4"]); c.px(1, 6, pal["f5"])
            c.px(3, 2, pal["s1"]); c.px(2, 0, pal["s2"])
        elif f == 2:
            c.rect(2, 6, 3, 7, pal["f3"])
            c.px(2, 6, pal["f1"]); c.px(3, 5, pal["f2"])
            c.px(2, 4, pal["f5"]); c.px(4, 6, pal["f4"])
            c.px(2, 3, pal["s1"]); c.px(3, 1, pal["s2"])
        else:
            c.rect(2, 5, 3, 7, pal["f2"])
            c.px(3, 6, pal["f1"]); c.px(2, 5, pal["f4"])
            c.px(1, 5, pal["f4"]); c.px(3, 4, pal["f5"])
            c.px(1, 2, pal["s1"]); c.px(2, 1, pal["s2"])
        frames.append(c)
    return sheet(frames)


def build_wheat_sheet() -> Canvas:
    """Trigo dorado 1:1 en primer plano (16x28, texeles 2x2), 4 frames mecidos por el viento."""
    pal = {
        "E": "#ffdc6b", "O": "#ecc650", "J": "#ad9637", "P": "#93851e",
        "S": "#746813", "U": "#798d00",
    }
    base = [
        ".E......",
        ".OE.....",
        ".EO...E.",
        ".PJ..EE.",
        ".JOO.OO.",
        "..JJ..J.",
        "..O...P.",
        ".EO.P.J.",
        ".OJP.PP.",
        ".SP.O.J.",
        "SPJ.J.O.",
        ".POOP.O.",
        ".PUJ..O.",
        ".P.U.U.J",
    ]
    sway = [
        "..E.....",
        "..OE....",
        ".EO...E.",
        ".PJ..EE.",
        ".JOO.OO.",
        "..JJ..J.",
        "..O...P.",
        ".EO.P.J.",
        ".OJP.PP.",
        ".SP.O.J.",
        "SPJ.J.O.",
        ".POOP.O.",
        ".PUJ..O.",
        ".P.U.U.J",
    ]
    frames = []
    for rows in (base, base, sway, base):
        c = Canvas(16, 28)
        c.map(rows, pal, scale=2)
        frames.append(c)
    return sheet(frames)


# ---------------------------------------------------------------------------
# CAPIBARAS REDISEÑADOS EN ESTILO VOXEL MINECRAFT (Play_With_Friends_Online)
# Sin contornos negros; combinan la silueta tierna pixel-art con el modelo
# Minecraft 3D (pelaje ambar/ocre moteado, hocico gris cuadrado, ojo horizontal
# chill, orejas negras pequenas y pezuñas gris oscuro).
# ---------------------------------------------------------------------------

CAPY_FG_PAL = {
    "H": "#f2b554",  # brillo lomo/coronilla
    "L": "#e59938",  # ambar claro
    "M": "#cf7e22",  # ambar principal
    "D": "#b06218",  # sombra ambar
    "S": "#8c4a12",  # sombra profunda/patas lejanas
    "G": "#7d7970",  # hocico gris claro
    "g": "#5c5952",  # hocico gris medio
    "n": "#3b3935",  # hocico sombra / pezuña
    "K": "#242220",  # oreja / ojo chill / fosa nasal
    "p": "#4c4a46",  # pezuña delantera
    "q": "#33312e",  # pezuña trasera/sombra
}

CAPY_MG_PAL = {
    "H": "#e3ae62",
    "L": "#d49444",
    "M": "#bc7c32",
    "D": "#9a6126",
    "S": "#7b4d20",
    "G": "#7b7876",
    "g": "#5e5c5c",
    "n": "#424044",
    "K": "#28282f",
    "p": "#525054",
    "q": "#3a3940",
}


def build_capy_fg_stand_sheet() -> Canvas:
    """Capibara heroe en primer plano (22x14, texeles 2x2), mirando a la izquierda hacia el valle.
    Misma altura que la gallina (14u), proporcion Minecraft real respecto a Steve (32u).
    """
    # Ojo horizontal K claramente sobre la mejilla ambar (col 2), hocico gris compacto (cols 0..1)
    f0 = [
        "..K.K......",
        "GGHLM......",
        "gMLKHHLLMD.",
        "ngMMMLMMLMD",
        "...DMMLMDDD",
        "...SDD..SDD",
        "...qpp..qpp",
    ]
    # Frame 1: guiño sutil de oreja
    f1 = [
        "..K..K.....",
        "GGHLM......",
        "gMLKHHLLMD.",
        "ngMMMLMMLMD",
        "...DMMLMDDD",
        "...SDD..SDD",
        "...qpp..qpp",
    ]
    # Frame 2: leve inclinacion chill de cabeza
    f2 = [
        "...........",
        "..K.K......",
        "GGHLHHLLMD.",
        "gMLKMLMMLMD",
        ".ngDMMLMDDD",
        "...SDD..SDD",
        "...qpp..qpp",
    ]
    frames = []
    for rows in (f0, f0, f1, f2):
        c = Canvas(22, 14)
        c.map(rows, CAPY_FG_PAL, scale=2)
        frames.append(c)
    return sheet(frames)


def build_capy_fg_loaf_sheet() -> Canvas:
    """Capibara acostado/loaf en primer plano (22x12, texeles 2x2) para la pradera derecha."""
    f0 = [
        "......K.K..",
        ".....MLHGG.",
        ".DLLHHLKLMg",
        "DMMLMLMMMgn",
        "DDMMLMMDD..",
        ".qqpDDpqq..",
    ]
    f1 = [
        ".....K..K..",
        ".....MLHGG.",
        ".DLLHHLKLMg",
        "DMMLMLMMMgn",
        "DDMMLMMDD..",
        ".qqpDDpqq..",
    ]
    f2 = [
        "...........",
        "......K.K..",
        ".DLLHHMLHGG",
        "DMMLMLMKLgn",
        "DDMMLMMDD..",
        ".qqpDDpqq..",
    ]
    frames = []
    for rows in (f0, f0, f1, f2):
        c = Canvas(22, 12)
        c.map(rows, CAPY_FG_PAL, scale=2)
        frames.append(c)
    return sheet(frames)


def build_capy_fg_baby_sheet() -> Canvas:
    """Capibara bebe en primer plano (16x10, texeles 2x2) junto al adulto acostado."""
    f0 = [
        "..K.K...",
        "GGHL....",
        "gMLKHLLD",
        "ngMMMLMD",
        "..qpp.qp",
    ]
    f1 = [
        "........",
        "..K.K...",
        "GGHLHLL.",
        "gMLKMLMD",
        "..qpp.qp",
    ]
    frames = []
    for rows in (f0, f0, f1, f0):
        c = Canvas(16, 10)
        c.map(rows, CAPY_FG_PAL, scale=2)
        frames.append(c)
    return sheet(frames)


def build_capy_mid_sit_sheet() -> Canvas:
    """Capibara sentado chill en plano medio (14x13, escala 1x1) sobre la cornisa junto a la cueva."""
    # Inspirado en el capibara sentado de la referencia pixel-art + paleta voxel Minecraft fria
    f0 = [
        ".......K.K....",
        "......HHLLG...",
        ".....HLLMLGG..",
        ".....LMLKKggn.",
        "....HLMMLMggn.",
        "...HLLMMMDgnn.",
        "..HLMMLMMMD...",
        ".DLMLMMLMMD...",
        ".DMMMLMMMD....",
        ".DMMMDMMMD....",
        ".SDDDDMDMD....",
        "..SSDDpDp.....",
        "..qqp.q.p.....",
    ]
    f1 = [
        "......K..K....",
        "......HHLLG...",
        ".....HLLMLGG..",
        ".....LMLKKggn.",
        "....HLMMLMggn.",
        "...HLLMMMDgnn.",
        "..HLMMLMMMD...",
        ".DLMLMMLMMD...",
        ".DMMMLMMMD....",
        ".DMMMDMMMD....",
        ".SDDDDMDMD....",
        "..SSDDpDp.....",
        "..qqp.q.p.....",
    ]
    f2 = [
        "..............",
        ".......K.K....",
        "......HHLLG...",
        ".....HLLMLGG..",
        "....HLMLKKggn.",
        "...HLLMMLMggn.",
        "..HLMMLMMDgnn.",
        ".DLMLMMLMMD...",
        ".DMMMLMMMD....",
        ".DMMMDMMMD....",
        ".SDDDDMDMD....",
        "..SSDDpDp.....",
        "..qqp.q.p.....",
    ]
    frames = []
    for rows in (f0, f0, f1, f2):
        c = Canvas(14, 13)
        c.map(rows, CAPY_MG_PAL, scale=1)
        frames.append(c)
    return sheet(frames)


def build_capy_mid_walk_sheet() -> Canvas:
    """Capibara en plano medio (18x12, escala 1x1) para la terraza izquierda en pantallas anchas."""
    f0 = [
        "...........K.K....",
        "..........HHLLGG..",
        "...HHHLLLHLMLMGGg.",
        "..HLLMMMLMLKKMggn.",
        ".DLMMMLMMLMLMMggn.",
        ".DMMMLMMLMLMMDgnn.",
        ".DMMMMLMMMLMMMD...",
        ".SDDDDDDDDDDDD....",
        "..SDD..SD..SDD....",
        "..SDD..SD..SDD....",
        "..qpp..qp..qpp....",
        "..................",
    ]
    f1 = [
        "..........K..K....",
        "..........HHLLGG..",
        "...HHHLLLHLMLMGGg.",
        "..HLLMMMLMLKKMggn.",
        ".DLMMMLMMLMLMMggn.",
        ".DMMMLMMLMLMMDgnn.",
        ".DMMMMLMMMLMMMD...",
        ".SDDDDDDDDDDDD....",
        "..SDD..SD..SDD....",
        "...SD..SDD..SD....",
        "...qp..qpp..qp....",
        "..................",
    ]
    frames = []
    for rows in (f0, f1, f0, f1):
        c = Canvas(18, 12)
        c.map(rows, CAPY_MG_PAL, scale=1)
        frames.append(c)
    return sheet(frames)


def generate_grove():
    build_sun().save(GROVE / "sun.webp")
    ca, cb = build_clouds()
    ca.save(GROVE / "cloud-a.webp")
    cb.save(GROVE / "cloud-b.webp")
    build_horizon_hills().save(GROVE / "horizon-hills.webp")

    build_oak_tree(scale=1).save(GROVE / "small-tree.webp")
    build_oak_tree(scale=2).save(GROVE / "big-tree.webp")

    build_fg_terrace_upper().save(GROVE / "fg-terrace-upper.webp")
    build_fg_terrace_lower().save(GROVE / "fg-terrace-lower.webp")
    build_mg_hill_tile().save(GROVE / "mg-hill-tile.webp")
    build_mg_cliff_cave().save(GROVE / "mg-cliff-cave.webp")

    build_steve_sheet().save(GROVE / "steve-sheet.webp")
    build_chicken_sheet().save(GROVE / "chicken-sheet.webp")
    build_crafter_sheet().save(GROVE / "crafter-sheet.webp")
    build_miner_sheet().save(GROVE / "miner-sheet.webp")
    build_wheat_sheet().save(GROVE / "wheat-sheet.webp")

    build_capy_fg_stand_sheet().save(GROVE / "capy-fg-stand-sheet.webp")
    build_capy_fg_loaf_sheet().save(GROVE / "capy-fg-loaf-sheet.webp")
    build_capy_fg_baby_sheet().save(GROVE / "capy-fg-baby-sheet.webp")
    build_capy_mid_sit_sheet().save(GROVE / "capy-mid-sit-sheet.webp")
    build_capy_mid_walk_sheet().save(GROVE / "capy-mid-walk-sheet.webp")


if __name__ == "__main__":
    generate_safari()
    generate_grove()
    print("sprites generated")
