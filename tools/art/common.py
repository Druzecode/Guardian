"""Shared helpers for the Guardian art pipeline.

All scripts are run from the repo root (see tools/art/README.md) and are
deterministic: the same original BMPs always produce the same PNGs.
"""
import os
import random
from collections import deque

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))   # repo root
ORIGINAL = os.path.join(ROOT, "Original")          # the C++ game: its BMPs are the source art
CONTENT = os.path.join(ROOT, "Guardian.Game", "Content")
TEX = os.path.join(CONTENT, "Textures")
CLASSIC_DIR = os.path.join(TEX, "classic")
MODERN_DIR = os.path.join(TEX, "modern")
FX_DIR = os.path.join(TEX, "fx")
PREVIEW_DIR = os.path.join(ROOT, "docs", "art-preview")

SEED = 20011130  # fixed seed -> reproducible procedural art

# name -> (original BMP, cut-out mode, DRAW size in logical px)
# The draw size is what the game blits, which is not always the bitmap size
# (ship 74 of 75, shot 29 of 30, cargo: we deliberately draw all 70 rows where
# the original drew 50). Textures keep the full bitmap (x1 classic, x2 modern);
# the game draws the source rectangle (0, 0, draw_w * s, draw_h * s).
# check_sizes.py verifies these against independent gameplay-reference values.
# modes: flood = remove edge-connected black (keeps black inside the sprite)
#        key   = every pure-black pixel becomes transparent
SPRITES = {
    "ship":             ("bmp00001.bmp", "flood", (74, 74)),
    "enemy_rock_small": ("BMP00002.BMP", "flood", (50, 45)),
    "enemy_rock_big":   ("BIG.BMP",      "flood", (95, 45)),
    "enemy_comet":      ("BMP00003.BMP", "flood", (40, 90)),
    "enemy_alien":      ("BMP00007.BMP", "flood", (98, 45)),
    "shot":             ("BMP00005.BMP", "key",   (8, 29)),
    "cargo_ship":       ("BMP00011.BMP", "flood", (790, 70)),   # modern draw size; classic keeps its 400x70 bitmap
}
CLASSIC_FRAMES = {
    "explosion_ship_00":  ("id_shipe.bmp", "flood"),
    "explosion_ship_01":  ("bmp00012.bmp", "flood"),
    "explosion_ship_02":  ("bmp00013.bmp", "flood"),
    "explosion_ship_03":  ("bmp00014.bmp", "flood"),
    "explosion_enemy_00": ("BMP00008.BMP", "key"),
    "explosion_enemy_01": ("BMP00009.BMP", "key"),
    "explosion_enemy_02": ("BMP00010.BMP", "key"),
}


def ensure(path):
    os.makedirs(path, exist_ok=True)
    return path


def load_bmp(filename):
    return Image.open(os.path.join(ORIGINAL, filename)).convert("RGB")


def bitmap_size(name):
    """Size of the original BMP behind sprite `name` (read from the file)."""
    return Image.open(os.path.join(ORIGINAL, SPRITES[name][0])).size


def source_rect(name, scale):
    """Source rectangle the game draws: (x, y, w, h) at texture scale 1 or 2."""
    dw, dh = SPRITES[name][2]
    return (0, 0, dw * scale, dh * scale)


def cutout(rgb, mode):
    """RGB (black background) -> RGBA with the background transparent."""
    w, h = rgb.size
    px = rgb.load()
    out = Image.new("RGBA", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            op[x, y] = (r, g, b, 255)
    if mode == "key":
        for y in range(h):
            for x in range(w):
                if px[x, y] == (0, 0, 0):
                    op[x, y] = (0, 0, 0, 0)
        return out
    # flood: BFS from every black border pixel
    seen = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            q.append((x, y))
    while q:
        x, y = q.popleft()
        if not (0 <= x < w and 0 <= y < h) or seen[y][x] or px[x, y] != (0, 0, 0):
            continue
        seen[y][x] = True
        op[x, y] = (0, 0, 0, 0)
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    return out


def save_png(img, path):
    ensure(os.path.dirname(path))
    img.save(path, optimize=True)
    return path


def rng(tag=""):
    return random.Random(f"{SEED}:{tag}")
