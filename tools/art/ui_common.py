"""Shared drawing helpers for the UI mockups (docs/ui-spec.md).

All mockups are 790x570 RGBA canvases ("logical" resolution) rendered with the
real fonts from Content/Fonts and the real modern textures from Content/Textures.
"""
import math
import os
from functools import lru_cache

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

from common import CONTENT, FX_DIR, MODERN_DIR, rng, source_rect
from preview import add_glow, load, starfield

W, H = 790, 570
CX = W // 2  # 395

# ---- palette (docs/art-direction.md 1.2) ----
TEAL = (18, 163, 163)
TEAL_GLOW = (79, 232, 224)
PANEL = (6, 10, 26)
TEXT = (232, 244, 255)
DIM = (127, 147, 181)
WARN = (255, 59, 48)
GOLD = (255, 228, 92)
GREEN = (60, 255, 110)
TRACK = (14, 23, 48)

ORBITRON = os.path.join(CONTENT, "Fonts", "orbitron", "Orbitron-Variable.ttf")
SHARE = os.path.join(CONTENT, "Fonts", "share-tech-mono", "ShareTechMono-Regular.ttf")


@lru_cache(maxsize=None)
def orbitron(size, weight=700):
    f = ImageFont.truetype(ORBITRON, size)
    try:
        f.set_variation_by_axes([weight])
    except Exception:  # FreeType without variation support: default weight
        pass
    return f


@lru_cache(maxsize=None)
def mono(size):
    return ImageFont.truetype(SHARE, size)


def rgba(c, a=255):
    return (c[0], c[1], c[2], a)


def canvas():
    return Image.new("RGBA", (W, H), (0, 0, 0, 255))


def text(img, xy, s, font, fill=TEXT, anchor="la", alpha=255):
    ImageDraw.Draw(img, "RGBA").text(xy, s, font=font, fill=rgba(fill, alpha), anchor=anchor)


def spaced(img, center_xy, s, font, spacing, fill=TEXT, anchor_v="m"):
    """Centered text with letter-spacing (px)."""
    widths = [font.getlength(ch) for ch in s]
    total = sum(widths) + spacing * (len(s) - 1)
    x = center_xy[0] - total / 2
    d = ImageDraw.Draw(img, "RGBA")
    for ch, w in zip(s, widths):
        d.text((x, center_xy[1]), ch, font=font, fill=rgba(fill), anchor="l" + anchor_v)
        x += w + spacing
    return total


def glow_text(img, center_xy, s, font, color, spacing=0, radius=8, strength=1.3):
    """Text with a soft additive glow behind it."""
    layer = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(layer)
    widths = [font.getlength(ch) for ch in s]
    total = sum(widths) + spacing * (len(s) - 1)
    x = center_xy[0] - total / 2
    for ch, w in zip(s, widths):
        d.text((x, center_xy[1]), ch, font=font, fill=255, anchor="lm")
        x += w + spacing
    blur = layer.filter(ImageFilter.GaussianBlur(radius)).point(lambda v: min(255, int(v * strength)))
    tint = Image.new("RGB", img.size, color)
    add = ImageChops.multiply(tint, Image.merge("RGB", (blur, blur, blur)))
    img.paste(ImageChops.add(img.convert("RGB"), add).convert("RGBA"))


def panel(img, box, fill_alpha=224, border_alpha=153, radius=6, border=TEAL):
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(ov).rounded_rectangle(box, radius, fill=rgba(PANEL, fill_alpha),
                                         outline=rgba(border, border_alpha), width=1)
    img.alpha_composite(ov)


def rect_a(img, box, fill=None, outline=None, radius=0, width=1):
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(ov).rounded_rectangle(box, radius, fill=fill, outline=outline, width=width)
    img.alpha_composite(ov)


def hline(img, x0, x1, y, color=TEAL, alpha=64):
    ImageDraw.Draw(img, "RGBA").line((x0, y, x1, y), fill=rgba(color, alpha), width=1)


def chevron(img, x, y, color=TEAL_GLOW, size=7):
    ImageDraw.Draw(img, "RGBA").polygon([(x, y - size), (x + size + 2, y), (x, y + size)], fill=rgba(color))


def keycap(img, x, y, label, font=None, h=26, pad=10):
    """Draws a key cap with top-left at (x,y); returns its width."""
    font = font or mono(13)
    w = int(font.getlength(label)) + pad * 2
    rect_a(img, (x, y, x + w, y + h), fill=(20, 32, 64, 255), outline=rgba(TEAL, 200), radius=4)
    hline(img, x + 3, x + w - 3, y + h - 3, TEAL, 120)
    text(img, (x + w / 2, y + h / 2 - 1), label, font, TEXT, "mm")
    return w


def sprite(name, size=None, crop=None, folder=MODERN_DIR):
    im = load(folder, name)
    if crop:   # the game's source rectangle (draw size x texture scale)
        im = im.crop(source_rect(name, 2 if folder == MODERN_DIR else 1))
    if size and im.size != tuple(size):
        im = im.convert("RGBa").resize(tuple(size), Image.LANCZOS).convert("RGBA")
    return im


def blit(img, im, xy):
    img.alpha_composite(im, (int(xy[0]), int(xy[1])))


def addglow(img, tex_name, center, tint, scale, strength):
    tex = load(FX_DIR, tex_name)
    img.paste(add_glow(img.convert("RGB"), tex, center, tint, scale, strength).convert("RGBA"))


def dim(img, alpha):
    img.alpha_composite(Image.new("RGBA", img.size, (0, 0, 0, alpha)))


# ---------------------------------------------------------------- scenes
def space_bg():
    return starfield(W, H).convert("RGBA")


def play_scene(explosion=True, ship_x_offset=0):
    """Gameplay frame at screen coordinates (world y + 60), no HUD."""
    img = space_bg()
    blit(img, sprite("cargo_ship", (400, 70)), (CX - 200, 500))
    blit(img, sprite("enemy_alien", (98, 45)), (120, 74))
    blit(img, sprite("enemy_rock_big", (95, 45)), (84, 170))
    blit(img, sprite("enemy_comet", (40, 90)), (468, 150))
    blit(img, sprite("enemy_rock_small", (50, 45)), (300, 262))
    blit(img, sprite("enemy_rock_small", (50, 45)), (640, 220))
    sx, sy = CX - 39 + ship_x_offset, 416
    blit(img, sprite("ship", (74, 74), crop=(74, 74)), (sx, sy))
    for sh_y in (sy - 21, sy - 130):
        blit(img, sprite("shot", (8, 29), crop=(8, 29)), (sx + 33, sh_y))
        addglow(img, "shot_glow", (sx + 37, sh_y + 15), (255, 70, 60), 0.5, 0.9)
    for ex in (sx + 22, sx + 52):
        addglow(img, "fx_glow", (ex, sy + 70), (60, 220, 230), 0.35, 0.8)
    if explosion:
        r = rng("ui_explosion")
        cx, cy = 585, 160
        addglow(img, "fx_glow", (cx, cy), (255, 150, 40), 0.8, 1.0)
        addglow(img, "fx_ring", (cx, cy), (255, 220, 160), 0.45, 0.7)
        sp = load(FX_DIR, "fx_spark")
        for _ in range(14):
            ang, dist = r.uniform(0, 6.28), r.uniform(10, 36)
            tex = sp.rotate(-math.degrees(ang), expand=True, resample=Image.BICUBIC)
            img.paste(add_glow(img.convert("RGB"), tex, (cx + math.cos(ang) * dist, cy + math.sin(ang) * dist),
                               (255, 220, 120), 1.0, 1.0).convert("RGBA"))
        text(img, (cx + 4, cy - 38), "+15", orbitron(14, 700), GOLD, "mm", 220)
    return img


def draw_hud(img, score=1640, level=4, name="ACE", lives=4, hits=72, shots=100, breach=1):
    """The in-game HUD exactly as specified in docs/ui-spec.md section 2."""
    # soft gradient tail 32..60 and the 32 px bar
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(32, 60):
        d.line((0, y, W, y), fill=rgba(PANEL, int(178 * (1 - (y - 32) / 28.0))))
    d.rectangle((0, 0, W, 31), fill=rgba(PANEL, 178))
    d.line((0, 31, W, 31), fill=rgba(TEAL, 153))
    img.alpha_composite(ov)
    cy = 16
    # pilot
    text(img, (16, cy + 1), "PILOT", mono(12), DIM, "lm")
    text(img, (16 + mono(12).getlength("PILOT ") + 2, cy), name, mono(14), TEXT, "lm")
    # score
    text(img, (184, cy + 1), "SCORE", mono(12), DIM, "lm")
    text(img, (184 + mono(12).getlength("SCORE ") + 4, cy), f"{score:06d}", mono(18), TEXT, "lm")
    # level + progress bar
    lw = mono(14).getlength(f"LEVEL {level}")
    gx = CX - (lw + 10 + 90) / 2
    text(img, (gx, cy), f"LEVEL {level}", mono(14), TEXT, "lm")
    bx = gx + lw + 10
    prog = (score % 500) / 500.0
    rect_a(img, (bx, cy - 3, bx + 90, cy + 3), fill=rgba(TRACK), outline=rgba(TEAL, 110), radius=2)
    fw = max(2, int(88 * prog))
    rect_a(img, (bx + 1, cy - 2, bx + 1 + fw, cy + 2), fill=rgba(TEAL_GLOW), radius=1)
    # lives: right-aligned group ending at x=702, 28x28 icons on a 32 px pitch (max 6 shown)
    icon = sprite("hud_ship_icon", (28, 28))
    n = min(lives, 6)
    x0 = 702 - 32 * n + 4
    for i in range(n):
        blit(img, icon, (x0 + 32 * i, 2))
    # accuracy, right-aligned at x=774
    acc = f"{round(100 * hits / shots)}%" if shots else "--"
    aw = mono(14).getlength(acc)
    text(img, (774, cy), acc, mono(14), TEXT, "rm")
    text(img, (774 - aw - 6, cy + 1), "ACC", mono(12), DIM, "rm")
    # cargo-breach pips: 12x12, 8 px gap, centred on x=395, screen y 506-518
    for i in range(3):
        px = CX - 26 + i * 20
        if i < breach:
            addglow(img, "fx_glow", (px + 6, 512), WARN, 0.3, 0.9)
            rect_a(img, (px, 506, px + 12, 518), fill=rgba(WARN), outline=(255, 150, 140, 255), radius=3)
        else:
            rect_a(img, (px, 506, px + 12, 518), fill=(8, 40, 44, 120), outline=rgba(TEAL, 140), radius=3)


def pad_hint(img, s, y=None):
    text(img, (CX, y if y else H - 22), s, mono(12), DIM, "mm")


def backdrop(dim_alpha=140, drifters=True):
    """Dimmed live-starfield backdrop used behind every menu-style screen."""
    img = space_bg()
    if drifters:
        for name, size, xy in (("enemy_rock_big", (95, 45), (60, 130)), ("enemy_comet", (40, 90), (680, 90)),
                               ("enemy_rock_small", (50, 45), (640, 330)), ("enemy_alien", (98, 45), (90, 380))):
            blit(img, sprite(name, size), xy)
    dim(img, dim_alpha)
    return img
