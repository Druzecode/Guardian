"""Modern set: 2x textures, drawn by the game into the original logical size.

Strategies (see docs/art-direction.md section 5.1):
  * alien: procedural anti-aliased saucer drawn with vector shapes at 8x the
    texture and reduced with Lanczos; it fills the same box as the original
    silhouette, so the 98x45 logical hitbox still fits.
    (ship, cargo ship and HUD icon are drawn by make_ships.py.)
  * rocks, comet, shot: dither noise does not upscale, so the pixels are
    re-synthesised *inside the original silhouette* (rocks: the inscribed
    ellipse; comet: the original mask; shot: the original twin-beam layout).

Output: Content/Textures/modern/<name>.png  (size = 2 x the original bitmap;
the game draws the 2 x draw-size source rectangle, see common.SPRITES)
"""
import math
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter

from common import MODERN_DIR, SPRITES, bitmap_size, cutout, load_bmp, rng, save_png


# --- palette (docs/art-direction.md 1.2) ---------------------------------
def hexrgb(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


ROCK_DARK, ROCK_MID, ROCK_LIGHT = hexrgb("3E3C3A"), hexrgb("7C7872"), hexrgb("B4B0A8")


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def downsample_premult(img, size):
    return img.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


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


# --- procedural alien saucer ----------------------------------------------
# Drawn as vector shapes at ALIEN_SS x the 2x texture, then reduced with
# Lanczos. Coordinates below are in 2x texture pixels (196x90); the silhouette
# matches the old upscale (dome x 42..154 from y 4, disc full width y 40..80)
# so the 98x45 logical hitbox (EnemyCatalog) still fits the art.
ALIEN_SS = 8


def _grad_column(h, stops):
    """1 x h RGB column; stops = [(t 0..1, rgb), ...] in ascending t."""
    col = Image.new("RGB", (1, h))
    px = col.load()
    for y in range(h):
        t = (y + .5) / h
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            if t <= t1 or (t1, c1) == stops[-1]:
                px[0, y] = tuple(int(v) for v in lerp(c0, c1, clamp((t - t0) / max(1e-6, t1 - t0))))
                break
    return col


def make_alien():
    S = ALIEN_SS
    W, H = 196 * S, 90 * S

    def box(x0, y0, x1, y1):
        return (x0 * S, y0 * S, x1 * S - 1, y1 * S - 1)

    def ellipse(b):
        m = Image.new("L", (W, H), 0)
        ImageDraw.Draw(m).ellipse(box(*b), fill=255)
        return m

    def rect(b):
        m = Image.new("L", (W, H), 0)
        ImageDraw.Draw(m).rectangle(box(*b), fill=255)
        return m

    def vgrad(y0, y1, stops):
        """Full-canvas RGB, colour by y between texture rows y0..y1."""
        col = _grad_column((y1 - y0) * S, stops)
        img = Image.new("RGB", (W, H), col.getpixel((0, 0)))
        img.paste(col.resize((W, col.height)), (0, y0 * S))
        ImageDraw.Draw(img).rectangle((0, y1 * S, W, H), fill=col.getpixel((0, col.height - 1)))
        return img

    def hshade(x0, x1, edge, power=2.0):
        """Cylindrical shading factor (L): 255 at the centre, `edge` at x0/x1."""
        row = Image.new("L", (W, 1), edge)
        px = row.load()
        cx, half = (x0 + x1) / 2 * S, (x1 - x0) / 2 * S
        for x in range(W):
            u = clamp(abs(x + .5 - cx) / half)
            px[x, 0] = int(255 - (255 - edge) * u ** power)
        return row.resize((W, H))

    def shade(rgb, factor):
        return ImageChops.multiply(rgb, Image.merge("RGB", (factor,) * 3))

    def paint(canvas, fill, mask, alpha=1.0):
        layer = (Image.new("RGB", (W, H), fill) if isinstance(fill, tuple) else fill).convert("RGBA")
        layer.putalpha(mask if alpha >= 1 else mask.point(lambda v: int(v * alpha)))
        return Image.alpha_composite(canvas, layer)

    def shift(m, dx, dy):
        return ImageChops.offset(m, int(dx * S), int(dy * S))

    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # belly: dark underside with a soft engine glow
    belly = ellipse((26, 56, 170, 82))
    out = paint(out, shade(vgrad(60, 82, [(0, hexrgb("5A616C")), (1, hexrgb("1C2029"))]),
                           hshade(26, 170, 120)), belly)
    glow = ellipse((76, 72, 120, 82)).filter(ImageFilter.GaussianBlur(3 * S))
    out = paint(out, hexrgb("4FE8E0"), ImageChops.multiply(glow, belly), 0.55)

    # main disc: bright brushed silver, darkening toward the rim
    disc = ellipse((0, 40, 196, 76))
    disc_rgb = vgrad(40, 76, [(0, hexrgb("F2F6FA")), (0.45, hexrgb("C9CED6")),
                              (0.62, hexrgb("8C939E")), (1, hexrgb("4A505A"))])
    out = paint(out, shade(disc_rgb, hshade(0, 196, 110, 2.6)), disc)
    # rim light along the upper edge of the disc
    rim = ImageChops.subtract(disc, shift(disc, 0, 1.6)).filter(ImageFilter.GaussianBlur(0.6 * S))
    out = paint(out, (255, 255, 255), ImageChops.multiply(rim, rect((0, 40, 196, 60))), 0.85)
    # cool bounce light on the lower edge of the disc
    lower = ImageChops.subtract(disc, shift(disc, 0, -1.4)).filter(ImageFilter.GaussianBlur(0.5 * S))
    out = paint(out, hexrgb("9FD8F0"), ImageChops.multiply(lower, rect((0, 60, 196, 80))), 0.45)

    # teal running-light band: a curved strip that follows the disc's curvature
    band = ImageChops.multiply(ImageChops.subtract(ellipse((3, 49, 193, 69)), ellipse((3, 45, 193, 65))), disc)
    band_rgb = shade(vgrad(54, 69, [(0, hexrgb("4FE8E0")), (0.5, hexrgb("12A3A3")), (1, hexrgb("0B5E66"))]),
                     hshade(3, 193, 150, 3.0))
    out = paint(out, band_rgb, band)
    out = paint(out, hexrgb("0A3A40"), ImageChops.multiply(
        ImageChops.subtract(band, shift(band, 0, 0.7)), band), 0.5)       # thin dark seam above the band
    lights = Image.new("L", (W, H), 0)
    ld = ImageDraw.Draw(lights)
    for lx in (20, 46, 72, 98, 124, 150, 176):
        u = (lx - 98) / 95.0
        ly = 57 + 10 * math.sqrt(max(0.0, 1 - u * u))      # on the band's centreline
        r = 2.0 * (1 - 0.45 * abs(u))
        ld.ellipse(((lx - r) * S, (ly - r) * S, (lx + r) * S, (ly + r) * S), fill=255)
    out = paint(out, hexrgb("4FE8E0"), lights.filter(ImageFilter.GaussianBlur(2.2 * S)), 0.9)
    out = paint(out, hexrgb("DFFFFC"), lights)

    # dome: tinted glass canopy (upper half of an ellipse), heads inside
    dome = ImageChops.multiply(ellipse((42, 4, 154, 92)), rect((0, 0, 196, 48)))
    out = paint(out, vgrad(4, 48, [(0, hexrgb("1E4A5C")), (1, hexrgb("0C1C28"))]), dome)
    heads = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for hx, top in ((72, 20), (98, 15), (124, 20)):
        head = ellipse((hx - 10, top, hx + 10, top + 22))
        neck = ellipse((hx - 6, top + 17, hx + 6, top + 34))
        body = ImageChops.lighter(head, neck)
        heads = paint(heads, shade(vgrad(top, top + 30, [(0, hexrgb("8CFFA8")), (0.35, hexrgb("3CFF6E")),
                                                         (1, hexrgb("166B38"))]),
                                   hshade(hx - 12, hx + 12, 90, 1.6)), body)
        ed = Image.new("L", (W, H), 0)
        cl = Image.new("L", (W, H), 0)
        for side in (-1, 1):            # big slanted almond eyes, tops leaning outward
            ex, ey = hx + side * 3.9, top + 11.0
            eye = Image.new("L", (int(5.2 * S), int(9 * S)), 0)
            ImageDraw.Draw(eye).ellipse((0, 0, eye.width - 1, eye.height - 1), fill=255)
            eye = eye.rotate(-side * 38, resample=Image.BICUBIC, expand=True)
            ed.paste(255, (int(ex * S - eye.width / 2), int(ey * S - eye.height / 2)), eye)
            cx, cy = ex + side * 0.9, ey - 1.6                         # small catch light
            ImageDraw.Draw(cl).ellipse(((cx - 0.55) * S, (cy - 0.55) * S, (cx + 0.55) * S, (cy + 0.55) * S),
                                       fill=255)
        heads = paint(heads, hexrgb("0A0F1C"), ImageChops.multiply(ed, body))
        heads = paint(heads, (200, 255, 225), cl, 0.75)
    heads.putalpha(ImageChops.multiply(heads.getchannel("A"), dome))
    out = Image.alpha_composite(out, heads)
    # glass tint, edge darkening (fresnel) and glossy highlights
    out = paint(out, hexrgb("4FE8E0"), dome, 0.10)
    inner = ImageChops.multiply(ellipse((48, 9, 148, 88)), dome).filter(ImageFilter.GaussianBlur(2.5 * S))
    out = paint(out, hexrgb("06121C"), ImageChops.subtract(dome, inner), 0.55)
    gloss = ImageChops.subtract(ellipse((52, 8, 130, 60)), ellipse((60, 14, 146, 76)))
    gloss = ImageChops.multiply(gloss.filter(ImageFilter.GaussianBlur(1.2 * S)), dome)
    out = paint(out, (255, 255, 255), gloss, 0.80)
    spot = ellipse((126, 14, 134, 20)).filter(ImageFilter.GaussianBlur(1.0 * S))
    out = paint(out, (255, 255, 255), ImageChops.multiply(spot, dome), 0.55)
    edge =ImageChops.subtract(ellipse((42, 4, 154, 92)), ellipse((43, 5, 153, 91)))
    out = paint(out, hexrgb("BFF6F2"), ImageChops.multiply(edge.filter(ImageFilter.GaussianBlur(0.3 * S)),
                                                           rect((0, 0, 196, 46))), 0.7)

    # metal collar where the dome meets the disc
    collar = ImageChops.subtract(ellipse((36, 40, 160, 54)), ellipse((36, 34, 160, 48)))
    collar = ImageChops.multiply(collar, disc)
    out = paint(out, shade(vgrad(44, 54, [(0, hexrgb("F2F6FA")), (1, hexrgb("8C939E"))]),
                           hshade(36, 160, 120, 2.2)), collar)
    out = paint(out, hexrgb("2A3038"), ImageChops.multiply(
        ImageChops.subtract(collar, shift(collar, 0, -0.8)), collar), 0.6)  # shadow under the collar

    return downsample_premult(out, (196, 90))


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
    # ship, cargo_ship and hud_ship_icon come from make_ships.py (redesigned art)
    made["enemy_alien"] = make_alien()
    made["enemy_rock_small"] = make_rock(50, 45, "rock_small", craters=3)
    made["enemy_rock_big"] = make_rock(95, 45, "rock_big", craters=6)
    made["enemy_comet"] = make_comet()
    made["shot"] = make_shot()

    for name, img in made.items():
        if name in SPRITES:
            bw, bh = bitmap_size(name)
            assert img.size == (bw * 2, bh * 2), (name, img.size, "expected 2x the original bitmap")
        save_png(img, os.path.join(MODERN_DIR, name + ".png"))
        print(f"modern/{name}.png  {img.size[0]}x{img.size[1]}")


if __name__ == "__main__":
    main()
