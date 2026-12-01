"""Contact sheet: classic vs modern, in-scene mock-up and detail views.

Output: docs/art-preview/contact_sheet.png (reads the generated PNGs only).
"""
import math
import os

from PIL import Image, ImageChops, ImageDraw, ImageFont

from common import CLASSIC_DIR, CONTENT, FX_DIR, MODERN_DIR, PREVIEW_DIR, SPRITES, ensure, rng, source_rect

W, H = 790, 570
BG = (14, 18, 34)
FONT = os.path.join(CONTENT, "Fonts", "share-tech-mono", "ShareTechMono-Regular.ttf")


def font(size):
    """The real font or a hard failure: a silent fallback would change the sheet."""
    if not os.path.isfile(FONT):
        raise SystemExit(f"missing font {FONT} (see tools/art/README.md)")
    return ImageFont.truetype(FONT, size)


def load(d, name):
    return Image.open(os.path.join(d, name + ".png")).convert("RGBA")


def at_logical(img, size):
    if img.size == size:
        return img
    return img.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def starfield(w, h):
    r = rng("preview_stars")
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        d.line((0, y, w, y), fill=(int(11 + (5 - 11) * t), int(19 + (7 - 19) * t), int(48 + (15 - 48) * t)))
    for count, lo, hi, sz in ((120, 90, 130, 1), (60, 140, 190, 1), (25, 210, 255, 2)):
        for _ in range(count):
            x, y, v = r.randrange(w), r.randrange(h), r.randint(lo, hi)
            d.rectangle((x, y, x + sz - 1, y + sz - 1), fill=(v, v, min(255, v + 12)))
    return img


def add_glow(base, tex, center, tint=(255, 255, 255), scale=1.0, strength=1.0):
    """Additive blend of tex (alpha = intensity) centred on `center`."""
    w, h = max(1, int(tex.width * scale)), max(1, int(tex.height * scale))
    t = tex.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")
    layer = Image.new("RGB", base.size, (0, 0, 0))
    lp = Image.new("RGB", (w, h))
    src = t.load()
    dst = lp.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            k = a / 255.0 * strength
            dst[x, y] = (int(min(255, r * tint[0] / 255 * k)), int(min(255, g * tint[1] / 255 * k)),
                         int(min(255, b * tint[2] / 255 * k)))
    layer.paste(lp, (int(center[0] - w / 2), int(center[1] - h / 2)))
    return ImageChops.add(base, layer)


def scene(modern):
    d = MODERN_DIR if modern else CLASSIC_DIR
    canvas = starfield(W, H) if modern else Image.new("RGB", (W, H), (0, 0, 0))

    def put(name, x, y):
        # draw exactly what the game draws: the source rectangle of the draw size
        im = load(d, name).crop(source_rect(name, 2 if modern else 1))
        im = at_logical(im, tuple(SPRITES[name][2]))
        canvas.paste(im, (x, y), im)
        return im

    if modern:                                  # full-width capital ship; classic keeps the original 400x70
        put("cargo_ship", 0, H - 70)
    else:
        cargo = load(d, "cargo_ship")
        canvas.paste(cargo, (W // 2 - 200, H - 70), cargo)
    # enemies at their logical sizes
    put("enemy_rock_big", 90, 120)
    put("enemy_rock_small", 300, 250)
    put("enemy_comet", 460, 170)
    put("enemy_alien", 120, 10 + 40)
    # player ship (x = cx/2 - 39 as in the original) and shots
    sx, sy = W // 2 - 39, H - 154
    put("ship", sx, sy)
    for sh_y in (sy - 40, sy - 150):
        put("shot", sx + 33, sh_y)
    if modern:
        for sh_y in (sy - 40, sy - 150):
            canvas = add_glow(canvas, load(FX_DIR, "shot_glow"), (sx + 36, sh_y + 15), (255, 70, 60), 0.5, 0.9)
        # engine glow under the ship
        for ex in (sx + 22, sx + 52):
            canvas = add_glow(canvas, load(FX_DIR, "fx_glow"), (ex, sy + 70), (60, 220, 230), 0.35, 0.8)
        # an explosion built from the fx textures, at (600, 110)
        r = rng("preview_explosion")
        cx, cy = 560 + 40, 90 + 20
        canvas = add_glow(canvas, load(FX_DIR, "fx_glow"), (cx, cy), (255, 150, 40), 0.8, 1.0)
        canvas = add_glow(canvas, load(FX_DIR, "fx_ring"), (cx, cy), (255, 220, 160), 0.45, 0.7)
        for _ in range(16):
            ang, dist = r.uniform(0, 6.28), r.uniform(10, 38)
            px, py = cx + math.cos(ang) * dist, cy + math.sin(ang) * dist
            sp = load(FX_DIR, "fx_spark").rotate(-math.degrees(ang), expand=True, resample=Image.BICUBIC)
            canvas = add_glow(canvas, sp, (px, py), (255, 220, 120), 1.0, 1.0)
    else:
        ex = load(d, "explosion_enemy_01")
        canvas.paste(ex, (560 + 1, 90 - 2), ex)
    return canvas


def label(draw, xy, text, size=14, fill=(232, 244, 255)):
    draw.text(xy, text, font=font(size), fill=fill)


def checker(w, h, c1=(70, 74, 92), c2=(92, 96, 118), s=8):
    img = Image.new("RGB", (w, h), c1)
    d = ImageDraw.Draw(img)
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2:
                d.rectangle((x, y, x + s - 1, y + s - 1), fill=c2)
    return img


def detail_row(sheet, x0, y0, items, bg_fn, title):
    d = ImageDraw.Draw(sheet)
    label(d, (x0, y0), title)
    y = y0 + 22
    x = x0
    rowh = 0
    for name, img in items:
        sheet.paste(bg_fn(img.width, img.height), (x, y))
        sheet.paste(img, (x, y), img)
        label(d, (x, y + img.height + 3), f"{name} {img.width}x{img.height}", 11, (127, 147, 181))
        x += max(img.width, len(name) * 7 + 8) + 24
        rowh = max(rowh, img.height)
    return y + rowh + 24


def main():
    ensure(PREVIEW_DIR)
    sheet_w = W * 2 + 30
    sheet = Image.new("RGB", (sheet_w, 2600), (20, 22, 30))
    d = ImageDraw.Draw(sheet)

    label(d, (10, 6), "CLASSIC (1x)  ship 74x74, shot 8x29 (source rects), cargo 70 rows", 15)
    label(d, (W + 20, 6), "MODERN (2x textures drawn at logical size)", 16)
    sheet.paste(scene(False), (10, 30))
    sheet.paste(scene(True), (W + 20, 30))
    y = 30 + H + 20

    names = ["ship", "enemy_rock_small", "enemy_rock_big", "enemy_comet", "enemy_alien", "shot"]

    def starbg(w, h):
        return starfield(max(w, 8), max(h, 8)).crop((0, 0, w, h))

    def nearest2(img):
        return img.resize((img.width * 2, img.height * 2), Image.NEAREST)

    y = detail_row(sheet, 10, y, [(n, nearest2(load(CLASSIC_DIR, n))) for n in names],
                   starbg, "Classic sprites, 2x nearest-neighbour for viewing (true size is half)")
    y = detail_row(sheet, 10, y, [(n, load(MODERN_DIR, n)) for n in names + ["hud_ship_icon"]],
                   starbg, "Modern sprites, native 2x textures")
    y = detail_row(sheet, 10, y, [("cargo_ship classic x2", nearest2(load(CLASSIC_DIR, "cargo_ship")))],
                   starbg, "Cargo ship")
    y = detail_row(sheet, 10, y, [("cargo_ship modern", load(MODERN_DIR, "cargo_ship"))], starbg, "")
    y = detail_row(sheet, 10, y, [(n, nearest2(load(CLASSIC_DIR, n))) for n in
                                  ("explosion_ship_00", "explosion_ship_01", "explosion_ship_02", "explosion_ship_03",
                                   "explosion_enemy_00", "explosion_enemy_01", "explosion_enemy_02")],
                   starbg, "Classic explosion frames (kept for the classic toggle; modern uses particles), 2x for viewing")
    fx = ["fx_glow", "fx_ring", "fx_smoke", "fx_spark", "star_glint", "shot_glow", "fx_debris_a", "fx_debris_b", "fx_debris_c"]
    y = detail_row(sheet, 10, y, [(n, load(FX_DIR, n)) for n in fx],
                   lambda w, h: checker(w, h), "fx textures (white = tinted in game; checkerboard shows alpha)")
    sheet = sheet.crop((0, 0, sheet_w, y))
    out = os.path.join(PREVIEW_DIR, "contact_sheet.png")
    sheet.save(out, optimize=True)
    print(f"{out}  {sheet.size[0]}x{sheet.size[1]}")


if __name__ == "__main__":
    main()
