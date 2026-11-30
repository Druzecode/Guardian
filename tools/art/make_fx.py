"""Procedural effect textures (white/neutral so the game can tint them).

Output: Content/Textures/fx/<name>.png   (2x the logical sizes listed in
docs/art-direction.md section 2.4; check_sizes.py verifies them)
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

from common import FX_DIR, rng, save_png


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def white_alpha(w, h, fn):
    """RGBA white image whose alpha = fn(x, y) in 0..1."""
    img = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    px = img.load()
    for y in range(h):
        for x in range(w):
            px[x, y] = (255, 255, 255, int(255 * clamp(fn(x + .5, y + .5))))
    return img


def fx_glow():
    s = 128
    return white_alpha(s, s, lambda x, y: (1 - clamp(math.hypot(x - s / 2, y - s / 2) / (s / 2))) ** 2.2)


def fx_spark():
    return white_alpha(16, 16, lambda x, y: max(0, 1 - abs(x - 8) / 7.5) ** 1.5 * max(0, 1 - abs(y - 8) / 2.5) ** 1.5)


def fx_ring():
    s = 128
    return white_alpha(s, s, lambda x, y: math.exp(-(((math.hypot(x - s / 2, y - s / 2) / (s / 2)) - 0.85) / 0.07) ** 2))


def fx_star_glint():
    def f(x, y):
        dx, dy = abs(x - 8), abs(y - 8)
        arms = max(math.exp(-(dx / 6.0) ** 2 - (dy / 0.8) ** 2), math.exp(-(dy / 6.0) ** 2 - (dx / 0.8) ** 2))
        return max(arms, math.exp(-(dx * dx + dy * dy) / 4.0))
    return white_alpha(16, 16, f)


def fx_smoke():
    s = 64
    r = rng("smoke")
    g = Image.new("L", (6, 6))
    g.putdata([r.randint(90, 255) for _ in range(36)])
    n = g.resize((s, s), Image.BICUBIC).load()
    img = Image.new("RGBA", (s, s))
    px = img.load()
    for y in range(s):
        for x in range(s):
            d = clamp(math.hypot(x + .5 - s / 2, y + .5 - s / 2) / (s / 2))
            a = (1 - d) ** 1.3 * (n[x, y] / 255.0) * 0.75
            px[x, y] = (70, 72, 80, int(255 * clamp(a)))
    return img


def fx_debris(w, h, tag):
    """Irregular rock chunk, drawn at 4x then reduced for clean edges."""
    r = rng("debris_" + tag)
    S = 4
    m = Image.new("L", (w * S, h * S), 0)
    n = 7
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        k = r.uniform(0.65, 1.0)
        pts.append((w * S / 2 + math.cos(a) * w * S / 2 * k, h * S / 2 + math.sin(a) * h * S / 2 * k))
    ImageDraw.Draw(m).polygon(pts, fill=255)
    mask = m.resize((w, h), Image.LANCZOS).load()
    light, dark = (180, 176, 168), (62, 60, 58)
    img = Image.new("RGBA", (w, h))
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = clamp((x / w + y / h) / 2 * 1.1 + r.uniform(-0.06, 0.06))
            c = tuple(int(light[i] + (dark[i] - light[i]) * t) for i in range(3))
            px[x, y] = c + (mask[x, y],)
    return img


def fx_shot_glow():
    """48x108 additive halo for the twin-beam shot (beams at x=16-19 / 28-31)."""
    m = Image.new("L", (48, 108), 0)
    d = ImageDraw.Draw(m)
    for x0 in (16, 28):
        d.rectangle((x0, 24, x0 + 3, 84), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(7)).point(lambda v: min(255, int(v * 2.6)))
    img = Image.new("RGBA", (48, 108), (255, 90, 70, 0))
    img.putalpha(m)
    return img


def main():
    items = {
        "fx_glow": fx_glow(), "fx_spark": fx_spark(), "fx_ring": fx_ring(),
        "fx_smoke": fx_smoke(), "star_glint": fx_star_glint(), "shot_glow": fx_shot_glow(),
        "fx_debris_a": fx_debris(20, 20, "a"), "fx_debris_b": fx_debris(24, 16, "b"),
        "fx_debris_c": fx_debris(16, 24, "c"),
    }
    for name, img in items.items():
        save_png(img, os.path.join(FX_DIR, name + ".png"))
        print(f"fx/{name}.png  {img.size[0]}x{img.size[1]}")


if __name__ == "__main__":
    main()
