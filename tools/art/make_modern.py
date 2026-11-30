"""Modern set: 2x textures, drawn by the game into the original logical size.

Two strategies (see docs/art-direction.md section 5.1):
  * ship, alien, cargo ship: cleaned-up upscale of the original pixels
    (palette remap -> EPX x2 twice -> Lanczos down to 2x -> light/bevel pass),
    so the silhouette is the original silhouette.
  * rocks, comet, shot: dither noise does not upscale, so the pixels are
    re-synthesised *inside the original silhouette* (rocks: the inscribed
    ellipse; comet: the original mask; shot: the original twin-beam layout).

Output: Content/Textures/modern/<name>.png  (size = 2 x the original bitmap;
the game draws the 2 x draw-size source rectangle, see common.SPRITES)
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

from common import MODERN_DIR, SPRITES, bitmap_size, cutout, load_bmp, rng, save_png


# --- palette (docs/art-direction.md 1.2) ---------------------------------
def hexrgb(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


REMAP = {  # original 16-colour VGA entry -> modern colour
    (0, 0, 0):       hexrgb("0A0F1C"),   # black that is *inside* a sprite
    (128, 128, 128): hexrgb("6E7480"),   # hull dark
    (192, 192, 192): hexrgb("C9CED6"),   # hull mid
    (255, 255, 255): hexrgb("F2F6FA"),   # hull light
    (0, 128, 128):   hexrgb("12A3A3"),   # teal
    (0, 128, 0):     hexrgb("1E8F4A"),   # green dark
    (0, 255, 0):     hexrgb("3CFF6E"),   # alien green
    (255, 0, 0):     hexrgb("FF3B30"),   # warning red
    (255, 255, 0):   hexrgb("FFD84A"),   # fire yellow
    (0, 0, 255):     hexrgb("3B6BFF"),   # engine blue
    (0, 0, 128):     hexrgb("1B2A8A"),
    (128, 0, 0):     hexrgb("8A1F1A"),
    (128, 128, 0):   hexrgb("8A7A1A"),
    (128, 0, 128):   hexrgb("7A2A8A"),
    (255, 0, 255):   hexrgb("E04AE0"),
    (0, 255, 255):   hexrgb("4FE8E0"),
}
ROCK_DARK, ROCK_MID, ROCK_LIGHT = hexrgb("3E3C3A"), hexrgb("7C7872"), hexrgb("B4B0A8")


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


# --- EPX / Scale2x pixel-art upscaler ------------------------------------
def epx(img):
    w, h = img.size
    src = img.load()
    out = Image.new("RGBA", (w * 2, h * 2))
    dst = out.load()
    for y in range(h):
        for x in range(w):
            p = src[x, y]
            a = src[x, y - 1] if y > 0 else p
            d = src[x, y + 1] if y < h - 1 else p
            c = src[x - 1, y] if x > 0 else p
            b = src[x + 1, y] if x < w - 1 else p
            p1 = a if (c == a and c != d and a != b) else p
            p2 = b if (a == b and a != c and b != d) else p
            p3 = c if (d == c and d != b and c != a) else p
            p4 = d if (b == d and b != a and d != c) else p
            dst[2 * x, 2 * y], dst[2 * x + 1, 2 * y] = p1, p2
            dst[2 * x, 2 * y + 1], dst[2 * x + 1, 2 * y + 1] = p3, p4
    return out


def downsample_premult(img, size):
    return img.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def light_pass(img, strength=1.0):
    """Top-left key light, colour-boundary bevel and silhouette edge shading."""
    w, h = img.size
    px = img.load()
    src = img.copy().load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            if a < 8:
                continue
            f = 1.0 + 0.18 * strength * (0.5 - (x / w * 0.5 + y / h * 0.5))
            if 1 <= x < w - 1 and 1 <= y < h - 1:
                if src[x - 1, y - 1][3] > 200 and src[x + 1, y + 1][3] > 200:
                    l1, l2 = lum(src[x - 1, y - 1]), lum(src[x + 1, y + 1])
                    f += clamp((l1 - l2) * 0.0035, -0.16, 0.16) * strength
            if y >= 2 and src[x, y - 2][3] < 40:
                f += 0.12 * strength
            if y < h - 2 and src[x, y + 2][3] < 40:
                f -= 0.16 * strength
            px[x, y] = (int(clamp(r * f, 0, 255)), int(clamp(g * f, 0, 255)),
                        int(clamp(b * f, 0, 255)), a)
    return img


def upscale_sprite(bmp, mode):
    img = cutout(load_bmp(bmp), mode)
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = REMAP.get((r, g, b), (r, g, b)) + (255,)
    big = epx(epx(img))                       # 4x, edge-aware
    out = downsample_premult(big, (img.width * 2, img.height * 2))
    return light_pass(out)


# --- procedural rocks -----------------------------------------------------
def noise_field(w, h, cell, r):
    """Smooth value noise, 0..255, w x h (pixel access object)."""
    gw, gh = max(2, w // cell + 2), max(2, h // cell + 2)
    g = Image.new("L", (gw, gh))
    g.putdata([r.randint(0, 255) for _ in range(gw * gh)])
    return g.resize((w, h), Image.BICUBIC).load()


def make_rock(logical_w, logical_h, tag, craters):
    r = rng(tag)
    w, h = logical_w * 2, logical_h * 2
    m = Image.new("L", (w * 4, h * 4), 0)     # anti-aliased ellipse mask
    ImageDraw.Draw(m).ellipse((4, 4, w * 4 - 5, h * 4 - 5), fill=255)
    mask = m.resize((w, h), Image.LANCZOS).load()
    low, mid = noise_field(w, h, 14, r), noise_field(w, h, 5, r)
    lx, ly, lz = -0.45, -0.55, 0.70
    cr = [(r.uniform(0.2, 0.8) * w, r.uniform(0.25, 0.75) * h, r.uniform(0.07, 0.14) * h * 2.2)
          for _ in range(craters)]
    out = Image.new("RGBA", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            a = mask[x, y]
            if a == 0:
                op[x, y] = (0, 0, 0, 0)
                continue
            nx, ny = (x + .5 - w / 2) / (w / 2), (y + .5 - h / 2) / (h / 2)
            nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
            n = (low[x, y] * 0.6 + mid[x, y] * 0.4) / 255.0
            nx2, ny2 = nx + (n - 0.5) * 0.5, ny + ((mid[x, y] / 255.0) - 0.5) * 0.4
            lam = clamp(-(nx2 * lx + ny2 * ly) * 0.9 + nz * lz * 1.1, 0, 1)
            i = (0.12 + 0.88 * lam) * (0.80 + 0.40 * n)
            for cx, cy, rad in cr:
                dx, dy = (x - cx) / rad, (y - cy) / (rad * 0.8)
                d = math.hypot(dx, dy)
                if d < 1.0:
                    i *= 0.72 + 0.28 * d * d            # dark bowl
                elif d < 1.25 and (dx + dy) > 0:
                    i *= 1.0 + 0.30 * (1.25 - d) * 4     # lit lower-right rim
            i = clamp(i * (0.94 + 0.12 * r.random()))    # fine grain
            col = lerp(ROCK_DARK, ROCK_MID, i * 2) if i < 0.5 else lerp(ROCK_MID, ROCK_LIGHT, (i - 0.5) * 2)
            op[x, y] = tuple(int(c) for c in col) + (a,)
    return out


# --- procedural comet (original mask) -------------------------------------
def smooth_rows(rows, k=5):
    """Moving average of per-row (left, right) extents so shading has no banding."""
    out = []
    for i, row in enumerate(rows):
        if row is None:
            out.append(None)
            continue
        win = [r for r in rows[max(0, i - k):i + k + 1] if r]
        out.append((sum(r[0] for r in win) / len(win), sum(r[1] for r in win) / len(win)))
    return out


def make_comet():
    flood = cutout(load_bmp("BMP00003.BMP"), "flood")
    mask1 = flood.getchannel("A")
    w, h = mask1.width * 2, mask1.height * 2
    mask = mask1.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2.2))
    mask = mask.point(lambda v: int(clamp((v - 128) * 3.2 + 128, 0, 255)))
    mp = mask.load()
    rows = []
    for y in range(h):
        xs = [x for x in range(w) if mp[x, y] > 128]
        rows.append((min(xs), max(xs) + 1) if xs else None)
    rows = smooth_rows(rows)
    ice, white = hexrgb("8FD8FF"), (255, 255, 255)
    out = Image.new("RGBA", (w, h))
    op = out.load()
    for y in range(h):
        t = y / (h - 1)
        for x in range(w):
            a = mp[x, y]
            if a == 0 or rows[y] is None:
                op[x, y] = (0, 0, 0, 0)
                continue
            x0, x1 = rows[y]
            half = max(1.0, (x1 - x0) / 2)
            u = min(1.0, abs(x + .5 - (x0 + x1) / 2) / half)            # 0 axis .. 1 edge
            heat = clamp(1 - u * u) * (0.35 + 0.65 * clamp(t * 1.25))
            col = lerp(ice, white, clamp(heat * 1.1))
            fade = 0.50 + 0.50 * clamp(t / 0.55)                   # tail is fainter
            op[x, y] = tuple(int(c) for c in col) + (int(a * fade),)
    return out


# --- shot ----------------------------------------------------------------
def make_shot():
    w, h = 16, 60
    core, edge = hexrgb("FFF4E0"), hexrgb("FF3B30")
    out = Image.new("RGBA", (w, h))
    op = out.load()
    for bx in (2, 14):          # twin beams = original columns 0-1 and 6-7
        for y in range(h):
            hw = 2.0 * min(1.0, ((y + 3) / 12.0) ** 0.6)
            ya = 1.0 - 0.60 * (y / (h - 1)) ** 1.5
            for x in range(w):
                d = abs(x + .5 - bx)
                cov = clamp(hw - d + 0.5)
                if cov <= 0:
                    continue
                col = lerp(core, edge, clamp(d / 2.0) ** 1.4)
                a = int(255 * cov * ya)
                if a > op[x, y][3]:
                    op[x, y] = tuple(int(c) for c in col) + (a,)
    return out


def main():
    made = {}
    for name in ("ship", "enemy_alien", "cargo_ship"):
        bmp, mode, _ = SPRITES[name]
        made[name] = upscale_sprite(bmp, mode)
    made["enemy_rock_small"] = make_rock(50, 45, "rock_small", craters=3)
    made["enemy_rock_big"] = make_rock(95, 45, "rock_big", craters=6)
    made["enemy_comet"] = make_comet()
    made["shot"] = make_shot()
    made["hud_ship_icon"] = made["ship"].convert("RGBa").resize((56, 56), Image.LANCZOS).convert("RGBA")

    for name, img in made.items():
        if name in SPRITES:
            bw, bh = bitmap_size(name)
            assert img.size == (bw * 2, bh * 2), (name, img.size, "expected 2x the original bitmap")
        save_png(img, os.path.join(MODERN_DIR, name + ".png"))
        print(f"modern/{name}.png  {img.size[0]}x{img.size[1]}")


if __name__ == "__main__":
    main()
