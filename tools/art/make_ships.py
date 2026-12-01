"""The modern player ship and cargo ship (approved design from D14/D15) and the HUD life icon derived from the ship.

Output (Content/Textures/modern/):
    ship.png           150x150  (74x74 logical, drawn from the source rect (0,0,148,148))
    cargo_ship.png     1580x140 (790x70 logical, drawn at screen (0,500))
    hud_ship_icon.png  56x56    (28x28 logical)
Classic mode keeps the original sprites (make_classic.py). docs/art-preview/d14_*.png are the static before/after
mockups from the review and are not regenerated.

Player ship: the ORIGINAL layout, modernised: round head with a glass cockpit and two antennae, straight wide wings
with wingtip pods (green caps) and a teal trailing band, a central body with a teal spine, twin engines with flames.
Cargo ship: one large capital-ship hull seen from behind and above (plating, seams, rows of lit windows, engine
nozzles on the stern face, antennae, turrets, a bridge tower that carries the breach-pip panel).

Run from the repo root:  python tools/art/make_ships.py   (about 30 s)
"""
import math
import os

from PIL import Image

from common import MODERN_DIR, ensure, rng, save_png
from shipart import Painter, hexrgb

HULL_L, HULL_M, HULL_D = hexrgb("E4E8EE"), hexrgb("A9B0BC"), hexrgb("5B6370")
TEAL_L, TEAL_D = hexrgb("2DD4D4"), hexrgb("0B7F7F")
GREEN_L, GREEN_D = hexrgb("5CFF8A"), hexrgb("168A3C")
DARK = hexrgb("0A0F1C")
AMBER, GREEN, RED, BLUE, CYAN = hexrgb("FFC45A"), hexrgb("3CFF6E"), hexrgb("FF3B30"), hexrgb("3B6BFF"), hexrgb("8FFFFF")


def sym(half, cx):
    """Mirror a half outline given as (distance from centre, y) pairs into a full polygon."""
    left = [(cx - d, y) for d, y in half]
    right = [(cx + d, y) for d, y in reversed(half)]
    return left + right


# ---------------------------------------------------------------- player ship
def make_ship():
    cx = 37.0
    p = Painter(75, 75, 8)                                  # 600 px canvas -> 150 px texture

    def S(half):
        return sym(half, cx)

    # engine flames first (behind the housings): hot white-cyan core fading to blue
    for s in (-1, 1):
        x = cx + s * 11.5
        p.glow(x, 70.5, 8.0, BLUE, 0.8)
        p.poly([(x - 5.6, 68), (x + 5.6, 68), (x + 3.2, 73.8), (x - 3.2, 73.8)], (190, 235, 255), (40, 70, 200), 68, 73.8,
               outline_w=0, hl=0, sh=0)
        p.poly([(x - 2.6, 68), (x + 2.6, 68), (x + 1.4, 72.2), (x - 1.4, 72.2)], (255, 255, 255), (150, 215, 255), 68, 72.2,
               outline_w=0, hl=0, sh=0)

    # wings: the original's straight, wide wings with a sloping leading edge
    wing = [(14, 40), (19, 42), (26, 47), (33, 51.5), (37, 54), (37, 62.5), (14, 62.5)]
    wm = p.poly(S(wing), hexrgb("DDE2EA"), hexrgb("8E97A5"), 40, 62.5)
    for s in (-1, 1):
        p.poly([(cx + s * 17, 59.4), (cx + s * 36.6, 59.4), (cx + s * 36.6, 62.4), (cx + s * 17, 62.4)], TEAL_L, TEAL_D,
               59.4, 62.4, outline_w=0.2, hl=0.2, sh=0.2)
        p.poly([(cx + s * 16, 45), (cx + s * 20, 45), (cx + s * 20, 59.4), (cx + s * 16, 59.4)], TEAL_L, TEAL_D, 45, 59.4,
               outline_w=0.25, hl=0.25, sh=0.25)
        p.rects([(cx + min(s * 22, s * 31), 55.8, cx + max(s * 22, s * 31), 57.6)], GREEN, glow=0.9)
        for dx in (21.0, 33.0):                              # panel seams
            p.line([(cx + s * dx, 44 if dx < 30 else 52), (cx + s * dx, 59.4)], DARK, 0.22, 110, clip=wm)
    p.line([(cx - 36.5, 58.6), (cx + 36.5, 58.6)], DARK, 0.22, 100, clip=wm)

    # wingtip pods: green caps top and bottom, hull body with a teal band
    for s in (-1, 1):
        x = cx + s * 31.0
        p.glow(x, 45.5, 4.8, GREEN, 0.8)
        p.glow(x, 66.0, 4.8, GREEN, 0.8)
        p.poly([(x - 3, 46), (x + 3, 46), (x + 3, 65), (x - 3, 65)], HULL_L, HULL_D, 46, 65, outline_w=0.4)
        p.poly([(x - 3, 49), (x + 3, 49), (x + 3, 51.6), (x - 3, 51.6)], TEAL_L, TEAL_D, 49, 51.6, outline_w=0.2, hl=0.2, sh=0.2)
        p.ellipse(x, 45.2, 3.3, 2.6, GREEN_L, GREEN_D, outline_w=0.35)
        p.ellipse(x, 65.6, 3.3, 2.4, GREEN_L, GREEN_D, outline_w=0.35)

    # central body: round head, shoulders, wing root
    body = [(0, 4.5), (1.8, 5), (3.8, 6.5), (5.6, 9), (7.2, 11.5), (8.5, 13.5), (8.5, 22), (7.6, 24), (7.6, 26),
            (11.5, 27), (11.5, 39), (14, 40.5), (14, 62.5), (0, 62.5)]
    bm = p.poly(S(body), hexrgb("F0F3F7"), hexrgb("98A1B0"), 4.5, 62.5)
    for s in (-1, 1):
        p.poly([(cx + s * 9.4, 28.5), (cx + s * 11.2, 28.5), (cx + s * 11.2, 38.6), (cx + s * 9.4, 38.6)], HULL_M, HULL_D,
               28.5, 38.6, outline_w=0.2, hl=0.1, sh=0.2)
        p.line([(cx + s * 4.6, 31), (cx + s * 4.6, 40)], DARK, 0.22, 110, clip=bm)
        p.line([(cx + s * 8.4, 41), (cx + s * 13.4, 41.5)], DARK, 0.22, 110, clip=bm)
    for y in (33.0, 36.2):
        p.line([(cx - 11, y), (cx + 11, y)], DARK, 0.22, 100, clip=bm)
    p.poly(S([(0, 41.5), (1.5, 41.5), (1.5, 58), (0, 58)]), TEAL_L, TEAL_D, 41.5, 58, outline_w=0.2, hl=0.25, sh=0.2)
    p.rects([(cx - 0.4, 44, cx + 0.4, 56)], (200, 255, 255))

    # glass cockpit: deep teal glass, bright frame, specular streaks
    glass = [(0, 13.5), (1.6, 14), (2.6, 15.5), (4.6, 17.5), (5.6, 19), (5.6, 26), (4.2, 28), (2.2, 29.5), (0, 30.5)]
    gm = p.poly(S(glass), hexrgb("2BB4CC"), hexrgb("051B24"), 13.5, 30.5, outline=hexrgb("F3F6FA"), outline_w=0.7, hl=0.0, sh=0.0)
    p.line([(cx - 3.3, 19.4), (cx - 3.3, 25.6)], (255, 255, 255), 1.0, 170, clip=gm)
    p.line([(cx - 1.4, 15.6), (cx + 0.8, 15.9)], (255, 255, 255), 0.7, 150, clip=gm)
    p.line([(cx - 4.4, 27.2), (cx + 4.4, 27.2)], TEAL_L, 0.6, 150, clip=gm)

    # antennae with green tips
    for s in (-1, 1):
        x = cx + s * 3.9
        p.poly([(x - 0.8, 2.2), (x + 0.8, 2.2), (x + 0.8, 6.4), (x - 0.8, 6.4)], HULL_L, HULL_D, 2.2, 6.4, outline_w=0.2, hl=0.2, sh=0.2)
        p.glow(x, 1.9, 2.6, GREEN, 0.9)
        p.dots([(x, 1.9)], 0.8, GREEN_L)

    # twin engines: housing with teal band, dark nozzle recess and a hot cyan lip
    p.poly([(cx - 5.4, 63), (cx + 5.4, 63), (cx + 4.6, 68.4), (cx - 4.6, 68.4)], HULL_M, HULL_D, 63, 68.4, outline_w=0.3)
    for s in (-1, 1):
        x = cx + s * 11.5
        p.poly([(x - 6.6, 63), (x + 6.6, 63), (x + 6.0, 68.6), (x - 6.0, 68.6)], HULL_L, HULL_D, 63, 68.6, outline_w=0.4)
        p.poly([(x - 6.5, 63.8), (x + 6.5, 63.8), (x + 6.4, 65.4), (x - 6.4, 65.4)], TEAL_L, TEAL_D, 63.8, 65.4, outline_w=0.15,
               hl=0.2, sh=0.2)
        p.poly([(x - 5.0, 66.0), (x + 5.0, 66.0), (x + 4.6, 67.6), (x - 4.6, 67.6)], hexrgb("0E1626"), DARK, 66, 67.6,
               outline_w=0.15, hl=0, sh=0)
        p.line([(x - 5.0, 68.1), (x + 5.0, 68.1)], CYAN, 0.6, 230)
        p.glow(x, 68.2, 6.0, CYAN, 0.55)
    return p.finish((150, 150))


# ----------------------------------------------------------------- cargo ship
W, H = 790, 70
CXC = W / 2
STEEL_L, STEEL_D = hexrgb("A3B1C6"), hexrgb("38445A")
PIP_PANEL = (363, 5, 427, 19)        # logical box that must stay free for the breach pips (screen y 506-518)


def ytop(x):
    """Hull top edge (image y): 24 at the centre falling to 38 at the sides, so every missed rock (miss line = image
    y 40) visibly meets the hull across the whole width."""
    u = abs(x - CXC) / CXC
    return 24 + 14 * u ** 1.6


def xs(x0, x1, step=5):
    return list(range(int(x0), int(x1), step)) + [x1]


def curve(offset, x0=0, x1=W):
    return [(x, ytop(x) + offset) for x in xs(x0, x1)]


def shade(t, f):
    """Hull colour at depth t (0 top .. 1 bottom), scaled by f."""
    return tuple(max(0, min(255, int((STEEL_L[i] + (STEEL_D[i] - STEEL_L[i]) * t) * f))) for i in range(3))


def make_cargo():
    r = rng("cargo_v3")
    p = Painter(W, H, 4)                                    # 3160 x 280 painter -> 1580 x 140 texture

    # one big hull, then plating: rows of plates that follow the curve, each slightly different in tone
    hull = p.poly(curve(0) + [(W, H), (0, H)], STEEL_L, STEEL_D, 18, H, hl=0.35, sh=0.3)
    offs = [0, 9, 19, 31, 44, 58, 90]
    for a, b in zip(offs, offs[1:]):
        step = 46 if a < 31 else 62
        for x0 in range(0, W, step):
            x1 = min(W, x0 + step)
            upper = [(x, ytop(x) + a) for x in xs(x0, x1)]
            lower = [(x, ytop(x) + b) for x in reversed(xs(x0, x1))]
            f = 0.88 + 0.22 * r.random()
            p.poly(upper + lower, shade(a / 62.0, f), shade(min(1.0, b / 62.0), f * 0.9),
                   min(y for _, y in upper), min(H, max(y for _, y in lower)),
                   outline=hexrgb("101826"), outline_w=0.22, hl=0.14, sh=0.14)

    # greebles: small raised panels and vents on the plates
    for _ in range(90):
        x = r.uniform(12, W - 12)
        off = r.choice([3.5, 13, 24.5, 37, 50])
        if abs(x - CXC) < 118 and off < 20:
            continue
        w, h = r.uniform(5, 12), r.uniform(2.4, 4.0)
        y = ytop(x) + off
        if y + h > H - 1:
            continue
        p.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], hexrgb("4A5870"), hexrgb("1E2636"), y, y + h,
               outline=hexrgb("0C1220"), outline_w=0.2, hl=0.35, sh=0.3)
    # long horizontal ridge lines
    for off in (9, 31):
        p.line(curve(off), hexrgb("0C1220"), 0.35, 150, clip=hull)
        p.line(curve(off + 0.6), (255, 255, 255), 0.25, 60, clip=hull)

    # engine nozzles on the stern face (seen from behind)
    for dx in (0, 75, 150, 225):
        for s in ((1,) if dx == 0 else (-1, 1)):
            x = CXC + s * dx
            y = min(ytop(x) + 35, 60.5)
            rad = 9.0 if dx == 0 else 7.6
            p.ellipse(x, y, rad + 2.0, rad + 2.0, hexrgb("6E7C92"), hexrgb("1C2434"), outline_w=0.45)
            p.ellipse(x, y, rad, rad, hexrgb("0C1220"), hexrgb("05080F"), outline_w=0.2, hl=0, sh=0)
            p.glow(x, y, rad * 2.1, CYAN, 0.85)
            p.ellipse(x, y, rad * 0.62, rad * 0.62, (230, 255, 255), hexrgb("3FB8E8"), outline_w=0, hl=0, sh=0)
            for k in range(8):                              # spokes
                a = k * math.pi / 4
                p.line([(x + math.cos(a) * rad * 0.7, y + math.sin(a) * rad * 0.7),
                        (x + math.cos(a) * rad * 0.98, y + math.sin(a) * rad * 0.98)], hexrgb("3A4658"), 0.35, 200)

    # lit windows: two long rows of rectangular windows and a row of portholes; the centre belongs to the bridge
    amber, pale, cyan, off_c = [], [], [], []
    for row, off in enumerate((8.0, 15.0)):
        for x in [12 + i * 8.5 for i in range(int((W - 24) / 8.5))]:
            if abs(x - CXC) < 104:
                continue
            y = ytop(x) + off + (0.4 if row else 0)
            box = (x - 2.1, y - 1.2, x + 2.1, y + 1.2)
            q = r.random()
            (off_c if q < 0.14 else cyan if q < 0.24 else pale if q < 0.5 else amber).append(box)
    p.rects(off_c, hexrgb("1B2436"))
    p.rects(amber, AMBER, glow=1.4)
    p.rects(pale, hexrgb("FFF0C0"), glow=1.4)
    p.rects(cyan, hexrgb("A8F0FF"), glow=1.4)
    holes = [(x, ytop(x) + 21.5) for x in [16 + i * 10 for i in range(int((W - 32) / 10))]
             if abs(x - CXC) > 104 and r.random() > 0.15]
    p.dots(holes, 1.15, hexrgb("FFE29A"))
    for hx, hy in holes[::3]:
        p.glow(hx, hy, 2.6, AMBER, 0.45)

    # point-defence turrets on the hull edge (low domes, not blocks)
    for x in (62, 128, 662, 728):
        y = ytop(x)
        p.line([(x + 1, y - 2), (x + 3.5, y - 7.5)], hexrgb("151D2C"), 0.9, 255)
        p.ellipse(x, y - 0.5, 4.2, 3.0, hexrgb("C3CEDD"), hexrgb("57647C"), outline_w=0.35)

    # bridge tower: two tiers, a window band with lit slits, and the recessed breach-pip panel
    p.poly([(290, ytop(290) + 3), (312, 13), (478, 13), (500, ytop(500) + 3)], hexrgb("D4DDE9"), hexrgb("66758D"), 13, 30,
           outline=hexrgb("101826"), outline_w=0.45)
    p.poly([(338, 14), (349, 3), (441, 3), (452, 14)], hexrgb("E6ECF4"), hexrgb("7E8DA5"), 3, 14, outline=hexrgb("101826"),
           outline_w=0.45)
    glass = p.poly([(316, 15), (474, 15), (474, 21), (316, 21)], hexrgb("1D6F8A"), hexrgb("06161F"), 15, 21,
                   outline=hexrgb("EEF3F8"), outline_w=0.4, hl=0, sh=0)
    slits = [(x, 16.6, x + 3.6, 18.6) for x in range(320, 470, 7) if not PIP_PANEL[0] - 6 < x < PIP_PANEL[2] + 2]
    p.rects(slits, hexrgb("FFD27A"), clip=glass, glow=0.9)
    side_w = [(344 + i * 6, 6.2, 347.6 + i * 6, 8.2) for i in range(2)] + [(436 - i * 6, 6.2, 439.6 - i * 6, 8.2) for i in range(2)]
    p.rects(side_w, hexrgb("A8F0FF"), glow=1.0)
    x0, y0, x1, y1 = PIP_PANEL
    p.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], hexrgb("0B1424"), hexrgb("04070E"), y0, y1, outline=TEAL_L,
           outline_w=0.5, hl=0.0, sh=0.0)
    p.line([(395, 3), (395, 0.8)], hexrgb("151D2C"), 0.5, 255)
    p.glow(395, 0.9, 2.6, RED, 0.9)
    p.dots([(395, 0.9)], 0.7, RED)

    # antennae and sensor masts at the flanks (tops stay at image y >= 6, i.e. screen y >= 506)
    for side in (-1, 1):
        for dx, top, col in ((135, 9, RED), (185, 7, hexrgb("FFFFFF")), (260, 12, RED), (330, 20, hexrgb("FFFFFF"))):
            x = CXC + side * dx
            p.line([(x, ytop(x)), (x, top)], hexrgb("141C2B"), 0.55, 255)
            p.line([(x - 2.2, top + 3), (x + 2.2, top + 3)], hexrgb("141C2B"), 0.4, 255)
            p.glow(x, top, 2.8, col, 0.8)
            p.dots([(x, top)], 0.7, col)

    # navigation lights at the ends: port red, starboard green
    for x, c in ((8, RED), (W - 8, GREEN)):
        p.glow(x, ytop(x) + 4, 5, c, 0.9)
        p.dots([(x, ytop(x) + 4)], 1.3, c)
    # lit upper rim along the hull edge
    p.line(curve(0.6), (255, 255, 255), 0.5, 170, clip=hull)
    return p.finish((W * 2, H * 2))


def main():
    ensure(MODERN_DIR)
    ship = make_ship()
    items = {
        "ship": ship,
        "cargo_ship": make_cargo(),
        "hud_ship_icon": ship.convert("RGBa").resize((56, 56), Image.LANCZOS).convert("RGBA"),
    }
    for name, img in items.items():
        save_png(img, os.path.join(MODERN_DIR, name + ".png"))
        print(f"modern/{name}.png  {img.size[0]}x{img.size[1]}")


if __name__ == "__main__":
    main()
