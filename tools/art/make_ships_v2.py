"""Redesigned player ship and cargo ship (proposal D14, not wired into the game).

Output: dotnet/Guardian.Game/Content/Textures/proposed/ship.png        150x150 (74x74 logical, same as today)
        dotnet/Guardian.Game/Content/Textures/proposed/cargo_ship.png  1580x140 (790x70 logical, drawn at screen (0,500))
Preview: docs/art-preview/d14_ships.png (before/after at 790x570) and d14_ship_detail.png

Run from the repo root:  python tools/art/make_ships_v2.py
"""
import math
import os

from PIL import Image, ImageDraw

from common import MODERN_DIR, PREVIEW_DIR, TEX, ensure, rng
from preview import add_glow, load, starfield
from shipart import Painter, hexrgb

PROPOSED = os.path.join(TEX, "proposed")

HULL_L, HULL_M, HULL_D = hexrgb("E4E8EE"), hexrgb("A9B0BC"), hexrgb("5B6370")
TEAL_L, TEAL_D = hexrgb("2DD4D4"), hexrgb("0B7F7F")
GLASS_L, GLASS_D = hexrgb("9FF1FA"), hexrgb("0E5F73")
DARK = hexrgb("0A0F1C")
AMBER, GREEN, RED, BLUE = hexrgb("FFB84A"), hexrgb("3CFF6E"), hexrgb("FF3B30"), hexrgb("3B6BFF")


# ---------------------------------------------------------------- player ship
def sym(half, cx):
    """Mirror a half outline given as (distance from centre, y) pairs into a full polygon."""
    left = [(cx - d, y) for d, y in half]
    right = [(cx + d, y) for d, y in reversed(half)]
    return left + right


def make_ship():
    cx = 37.0
    p = Painter(75, 75, 8)                                  # 600 px canvas -> 150 px texture

    # wings (swept delta) and canards, behind the fuselage
    wing = [(5, 28), (12, 33), (22, 42), (35.5, 54), (36.5, 60), (33, 64.5), (20, 63), (8, 60.5), (5, 58)]
    wing_mask = p.poly(sym(wing, cx), HULL_M, HULL_D, 28, 65)
    canard = [(5, 19), (11, 24), (15.5, 31), (8, 31.5), (5, 29)]
    p.poly(sym(canard, cx), HULL_L, HULL_M, 19, 32)
    # teal wing stripe + panel lines, clipped to the wings
    stripe = [(10, 44.5), (31, 56), (31, 58.5), (10, 50.5)]
    p.poly(sym(stripe, cx), TEAL_L, TEAL_D, 44, 59, outline_w=0, hl=0.2, sh=0.2)
    for d0, y0, d1, y1 in ((12, 36, 20, 58), (21, 42, 26, 60)):
        for s in (-1, 1):
            p.line([(cx + s * d0, y0), (cx + s * d1, y1)], DARK, 0.25, 120, clip=wing_mask)

    # engine nacelles
    for s in (-1, 1):
        x = cx + s * 11
        p.poly([(x - 2.6, 47), (x + 2.6, 47), (x + 2.9, 66), (x - 2.9, 66)], HULL_L, HULL_D, 47, 66)
        p.line([(x - 1.2, 49), (x - 1.2, 64)], DARK, 0.2, 110)

    # fuselage
    fus = [(0, 1.5), (1.6, 6), (3.0, 13), (4.6, 22), (5.6, 34), (6.1, 48), (5.7, 62), (4.6, 67)]
    fus_mask = p.poly(sym(fus, cx) + [(cx, 67.5)], HULL_L, HULL_M, 2, 67)
    p.poly(sym([(0, 30), (1.1, 30), (1.1, 60), (0, 60)], cx), TEAL_L, TEAL_D, 30, 60, outline_w=0, hl=0.25, sh=0.2)
    p.line([(cx - 3.4, 36), (cx - 3.4, 60)], DARK, 0.2, 110, clip=fus_mask)
    p.line([(cx + 3.4, 36), (cx + 3.4, 60)], DARK, 0.2, 110, clip=fus_mask)

    # canopy glass with a specular streak
    p.ellipse(cx, 19.5, 3.0, 7.6, GLASS_L, GLASS_D)
    p.ellipse(cx - 0.9, 16.5, 0.8, 3.2, (255, 255, 255), (200, 245, 255), outline_w=0, hl=0, sh=0)

    # nav lights and nozzles (baked glows are small; the game adds the engine plume at runtime)
    for s in (-1, 1):
        p.glow(cx + s * 35.2, 59.5, 3.2, GREEN, 0.9)
        p.dots([(cx + s * 35.2, 59.5)], 0.9, GREEN)
        p.dots([(cx + s * 2.6, 4.2)], 0.55, GREEN)
        p.glow(cx + s * 11, 67, 4.2, BLUE, 0.9)
        p.ellipse(cx + s * 11, 66.8, 2.4, 1.3, (170, 215, 255), BLUE, outline_w=0.2, hl=0, sh=0)
    p.glow(cx, 67.2, 4.0, BLUE, 0.8)
    p.ellipse(cx, 67.0, 2.2, 1.2, (170, 215, 255), BLUE, outline_w=0.2, hl=0, sh=0)
    return p.finish((150, 150))


# ----------------------------------------------------------------- cargo ship
W, H = 790, 70
CXC = W / 2


def ytop(x):
    """Hull top edge (logical y within the 70 px image): low and clear in the middle for the breach pips
    (pips occupy y 6-18), falling away to y=38 at the sides so missed rocks (miss line = image y 40) always meet hull."""
    u = abs(x - CXC) / CXC
    return 22 + 16 * u ** 1.7


def curve(offset, x0=0, x1=W, step=5):
    return [(x, ytop(x) + offset) for x in range(int(x0), int(x1) + 1, step)]


def band(top_off, bot_off, x0=0, x1=W):
    upper = curve(top_off, x0, x1)
    lower = [(x, y + (bot_off - top_off)) for x, y in reversed(upper)]
    return upper + lower


def pylon(p, x, top_y, base_w, top_w, orb_r, hull_mask):
    base_y = ytop(x) + 4
    shaft = [(x - base_w / 2, base_y), (x - top_w / 2, top_y), (x + top_w / 2, top_y), (x + base_w / 2, base_y)]
    p.poly(shaft, HULL_L, HULL_D, top_y, base_y)
    p.line([(x, top_y + 3), (x, base_y - 2)], TEAL_D, 0.5, 200)
    p.glow(x, top_y - 1, orb_r * 3.2, TEAL_L, 0.9)
    p.ellipse(x, top_y - 1, orb_r, orb_r, (190, 255, 255), TEAL_L, outline_w=0.25)


def make_cargo():
    r = rng("cargo_v2")
    p = Painter(W, H, 4)                                    # 3160 x 280 painter -> 1580 x 140 texture

    # base hull
    hull_pts = curve(0) + [(W, H), (0, H)]
    hull = p.poly(hull_pts, HULL_L, HULL_D, 14, H, hl=0.35, sh=0.3)

    # teal armour band following the curve (the original's teal wedge, wider)
    p.poly(band(7, 24), TEAL_L, TEAL_D, 22, 62, outline_w=0.4)
    # lit upper rim and a faint shield-emitter line along the top edge
    p.line(curve(0.6), (255, 255, 255), 0.5, 200, clip=hull)
    p.line(curve(-0.6), TEAL_L, 0.5, 150)

    # lower hull: seams, container blocks and windows
    lower = p.poly(band(26, 80), HULL_M, HULL_D, 30, H, outline_w=0, hl=0.1, sh=0.1)
    for x in range(20, W, 34):
        p.line([(x, ytop(x) + 26), (x, H)], DARK, 0.3, 90, clip=lower)
    for x in range(14, W - 20, 20):
        if abs(x - CXC) < 20:
            continue
        y = ytop(x) + 30
        if y < H - 5:
            p.dots([(x, y)], 1.0, AMBER, clip=hull)
            p.glow(x, y, 3.0, AMBER, 0.55)
    # armour-band panel seams
    for x in range(30, W, 46):
        if abs(x - CXC) > 70:
            p.line([(x, ytop(x) + 7), (x, ytop(x) + 24)], DARK, 0.3, 120)
    # cargo container stacks standing on the deck at the flanks (low in the middle, clear of the pips)
    palette = [(hexrgb("D98A3A"), hexrgb("8A4A18")), (hexrgb("2DB8B8"), hexrgb("0B6A6A")),
               (hexrgb("7C95B5"), hexrgb("3D516B")), (hexrgb("C9473B"), hexrgb("6E2019"))]
    for side in (-1, 1):
        for dx0, tiers in ((112, 1), (140, 1), (196, 2), (224, 2), (252, 1), (336, 1), (364, 1)):
            xx = CXC + side * dx0
            base = ytop(xx) + 1
            for t in range(tiers):
                c0, c1 = palette[(int(dx0) // 28 + t) % len(palette)]
                y1 = base - 9 * t
                y0 = y1 - 9
                p.poly([(xx - 12, y0), (xx + 12, y0), (xx + 12, y1), (xx - 12, y1)], c0, c1, y0, y1,
                       outline_w=0.35, hl=0.3, sh=0.3)
                for rx in (-8, -4, 0, 4, 8):
                    p.line([(xx + rx, y0 + 1), (xx + rx, y1 - 1)], DARK, 0.2, 90)

    # bridge: dark visor window embedded in the band (like the original), kept below the pip band
    visor = [(CXC - 62, ytop(CXC - 62) + 9), (CXC + 62, ytop(CXC + 62) + 9), (CXC + 46, ytop(CXC) + 21),
             (CXC - 46, ytop(CXC) + 21)]
    vm = p.poly(visor, hexrgb("1B2A3A"), DARK, 24, 44, outline=hexrgb("DDE4EC"), outline_w=0.5)
    p.line([(CXC - 52, ytop(CXC) + 15), (CXC + 52, ytop(CXC) + 15)], TEAL_L, 0.5, 190, clip=vm)
    p.dots([(CXC + dx, ytop(CXC) + 18) for dx in (-30, -10, 10, 30)], 0.9, AMBER, clip=vm)

    # shield-emitter pylons and antenna masts rising above the hull at the flanks (top edge >= image y 6)
    for side in (-1, 1):
        pylon(p, CXC + side * 170, 7, 22, 9, 4.6, hull)
        pylon(p, CXC + side * 300, 16, 18, 8, 3.8, hull)
        for dx, mast_top in ((90, 12), (235, 14), (350, 24)):
            x = CXC + side * dx
            p.line([(x, ytop(x) + 1), (x, mast_top)], HULL_D, 0.5, 255)
            p.dots([(x, mast_top)], 0.9, RED if dx != 235 else AMBER)
            p.glow(x, mast_top, 2.8, RED if dx != 235 else AMBER, 0.7)

    # navigation lights at the ends: port red, starboard green
    for x, c in ((10, RED), (W - 10, GREEN)):
        p.glow(x, ytop(x) + 5, 5, c, 0.9)
        p.dots([(x, ytop(x) + 5)], 1.4, c)
    return p.finish((W * 2, H * 2))


# ------------------------------------------------------------------- previews
def sprite(path, size, crop=None):
    im = Image.open(path).convert("RGBA")
    if crop:
        im = im.crop((0, 0, crop[0] * 2, crop[1] * 2))
    return im.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def scene(ship_path, cargo_path, label):
    """Lower half of the game screen (screen y 285..570) with the given ship and cargo textures."""
    img = starfield(790, 570).convert("RGBA")
    cargo = sprite(cargo_path, (790 if "proposed" in cargo_path else 400, 70))
    cx0 = 0 if "proposed" in cargo_path else 195
    img.alpha_composite(cargo, (cx0, 500))
    rock_s = sprite(os.path.join(MODERN_DIR, "enemy_rock_small.png"), (50, 45))
    rock_b = sprite(os.path.join(MODERN_DIR, "enemy_rock_big.png"), (95, 45))
    comet = sprite(os.path.join(MODERN_DIR, "enemy_comet.png"), (40, 90))
    img.alpha_composite(rock_b, (120, 340))
    img.alpha_composite(comet, (560, 380))
    img.alpha_composite(rock_s, (690, 495))          # a missed rock reaching the miss line (screen y 540)
    img.alpha_composite(rock_s, (60, 495))
    ship = sprite(ship_path, (74, 74), crop=(74, 74))
    img.alpha_composite(ship, (358, 416))
    shot = sprite(os.path.join(MODERN_DIR, "shot.png"), (8, 29), crop=(8, 29))
    for y in (370, 300):
        img.alpha_composite(shot, (391, y))
        img.paste(add_glow(img.convert("RGB"), load(os.path.join(TEX, "fx"), "shot_glow"), (395, y + 15),
                           (255, 70, 60), 0.5, 0.9).convert("RGBA"))
    for ex in (358 + 22, 358 + 52):
        img.paste(add_glow(img.convert("RGB"), load(os.path.join(TEX, "fx"), "fx_glow"), (ex, 416 + 70),
                           (60, 220, 230), 0.35, 0.8).convert("RGBA"))
    # breach pips (1 of 3 filled) exactly where ui-spec puts them: screen y 506-518
    d = ImageDraw.Draw(img, "RGBA")
    for i in range(3):
        x = 369 + 20 * i
        if i == 0:
            d.rectangle((x, 506, x + 12, 518), fill=(255, 59, 48, 255), outline=(255, 150, 140, 255))
        else:
            d.rectangle((x, 506, x + 12, 518), fill=(8, 44, 44, 120), outline=(18, 163, 163, 140))
    # guide lines: cargo top (500) and miss line (540)
    for y, t in ((500, "cargo top y=500"), (540, "miss line y=540")):
        for x in range(0, 790, 12):
            d.line((x, y, x + 5, y), fill=(255, 255, 255, 70))
        d.text((6, y - 12), t, fill=(200, 214, 235, 180))
    out = img.crop((0, 285, 790, 570))
    from ui_common import mono, rgba, TEXT
    od = ImageDraw.Draw(out, "RGBA")
    od.rectangle((0, 0, 790, 26), fill=(6, 10, 26, 210))
    od.text((10, 5), label, font=mono(16), fill=(232, 244, 255, 255))
    return out


def main():
    ensure(PROPOSED)
    ship, cargo = make_ship(), make_cargo()
    ship.save(os.path.join(PROPOSED, "ship.png"), optimize=True)
    cargo.save(os.path.join(PROPOSED, "cargo_ship.png"), optimize=True)
    print("proposed/ship.png", ship.size, "proposed/cargo_ship.png", cargo.size)

    ensure(PREVIEW_DIR)
    before = scene(os.path.join(MODERN_DIR, "ship.png"), os.path.join(MODERN_DIR, "cargo_ship.png"),
                   "BEFORE: ship 74x74, cargo 400x70 at x=195")
    after = scene(os.path.join(PROPOSED, "ship.png"), os.path.join(PROPOSED, "cargo_ship.png"),
                  "AFTER: ship 74x74, cargo 790x70 at x=0")
    sheet = Image.new("RGB", (790, 570))
    sheet.paste(before.convert("RGB"), (0, 0))
    sheet.paste(after.convert("RGB"), (0, 285))
    sheet.save(os.path.join(PREVIEW_DIR, "d14_ships.png"), optimize=True)

    # detail: both ships at the native 2x texture on the starfield, next to each other
    bg = starfield(480, 200).convert("RGBA")
    old = Image.open(os.path.join(MODERN_DIR, "ship.png")).convert("RGBA")
    new = Image.open(os.path.join(PROPOSED, "ship.png")).convert("RGBA")
    bg.alpha_composite(old, (60, 25))
    bg.alpha_composite(new, (270, 25))
    dd = ImageDraw.Draw(bg)
    dd.text((60, 8), "before (2x)", fill=(200, 214, 235))
    dd.text((270, 8), "after (2x)", fill=(200, 214, 235))
    bg.convert("RGB").save(os.path.join(PREVIEW_DIR, "d14_ship_detail.png"), optimize=True)
    print("d14_ships.png, d14_ship_detail.png")


if __name__ == "__main__":
    main()
