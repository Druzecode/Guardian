"""Renders the UI mockups at 790x570 into docs/art-preview/ui/ (see docs/ui-spec.md).

Every number here is the spec: change it here and in the doc together.
Run from the repo root:  python tools/art/make_ui.py
"""
import os

from PIL import Image, ImageDraw

from common import MODERN_DIR, PREVIEW_DIR, TEX, ensure
from ui_common import (CX, DIM, GOLD, GREEN, H, TEAL, TEAL_GLOW, TEXT, W, WARN, addglow, backdrop, blit, canvas,
                       chevron, dim, draw_hud, glow_text, hline, keycap, mono, orbitron, pad_hint, panel, play_scene,
                       rect_a, rgba, spaced, sprite, text)

OUT = os.path.join(PREVIEW_DIR, "ui")
TEX_UI = os.path.join(TEX, "ui")
HIGH_SCORE_COUNT = 5          # "easy to extend": layout below is a function of this number
SAMPLE_SCORES = [("ACE", 3860), ("NOVA", 2410), ("ROOKIE", 1730), ("MAVERICK", 960), ("PILOT", 420)]


def save(img, name):
    ensure(OUT)
    path = os.path.join(OUT, name + ".png")
    img.convert("RGB").save(path, optimize=True)
    print(path)
    return path


def menu_row(img, cx, y, w, label, selected, font=None):
    font = font or orbitron(18, 700)
    if selected:
        rect_a(img, (cx - w // 2, y - 17, cx + w // 2, y + 17), fill=rgba(TEAL, 64), outline=rgba(TEAL_GLOW, 200), radius=4)
        chevron(img, cx - w // 2 + 14, y)
        text(img, (cx, y), label, font, TEXT, "mm")
    else:
        text(img, (cx, y), label, font, DIM, "mm")


# ------------------------------------------------------------------ 1. HUD
def hud():
    img = play_scene()
    draw_hud(img)
    save(img, "01_hud_gameplay")

    img = play_scene(explosion=False)
    draw_hud(img, score=1500, level=4, lives=4, breach=0)
    glow_text(img, (CX, 120), "LEVEL 4", orbitron(48, 700), TEAL_GLOW, spacing=4, radius=10)
    spaced(img, (CX, 120), "LEVEL 4", orbitron(48, 700), 4, TEXT)
    glow_text(img, (CX, 166), "+1 LIFE", orbitron(18, 700), GREEN, spacing=2, radius=5, strength=0.9)
    spaced(img, (CX, 166), "+1 LIFE", orbitron(18, 700), 2, GREEN)
    save(img, "02_hud_level_up")
    return img


# ----------------------------------------------------------------- 2. title
def title():
    img = backdrop(150)
    glow_text(img, (CX, 120), "GUARDIAN", orbitron(56, 700), TEAL_GLOW, spacing=8, radius=12, strength=1.1)
    spaced(img, (CX, 120), "GUARDIAN", orbitron(56, 700), 8, TEXT)
    hline(img, CX - 170, CX + 170, 168, TEAL_GLOW, 200)
    text(img, (CX, 190), "ORIGINAL 2001  //  MODERNIZED", mono(14), DIM, "mm")
    items = ["NEW GAME", "HIGH SCORES", "HOW TO PLAY", "ABOUT", "QUIT"]
    for i, label in enumerate(items):
        menu_row(img, CX, 262 + 44 * i, 320, label, i == 0)
    blit(img, sprite("ship", (74, 74), crop=(74, 74)), (CX - 37, 458))
    for ex in (CX - 37 + 22, CX - 37 + 52):
        addglow(img, "fx_glow", (ex, 458 + 70), (60, 220, 230), 0.35, 0.8)
    text(img, (16, H - 22), "PILOT", mono(12), DIM, "lm")
    text(img, (16 + mono(12).getlength("PILOT "), H - 22), "ACE", mono(12), TEXT, "lm")
    pad_hint(img, "UP / DOWN  SELECT      ENTER  CONFIRM")
    save(img, "03_title_menu")


# -------------------------------------------------------------- 3. name entry
def name_entry():
    img = backdrop(150)
    box = (185, 185, 605, 385)
    panel(img, box)
    text(img, (CX, 217), "ENTER PILOT NAME", orbitron(20, 700), TEXT, "mm")
    hline(img, 215, 575, 238, TEAL, 90)
    fx0, fy0, fx1, fy1 = 215, 252, 575, 296
    rect_a(img, (fx0, fy0, fx1, fy1), fill=(10, 18, 40, 255), outline=rgba(TEAL_GLOW, 220), radius=4)
    nm = "ACE"
    text(img, (fx0 + 14, (fy0 + fy1) // 2), nm, mono(24), TEXT, "lm")
    cx = fx0 + 14 + mono(24).getlength(nm) + 3
    rect_a(img, (cx, fy0 + 9, cx + 2, fy1 - 9), fill=rgba(TEAL_GLOW))
    text(img, (fx1, fy1 + 14), f"{len(nm)} / 12", mono(12), DIM, "rm")
    text(img, (fx0, fy1 + 14), "LETTERS, DIGITS, SPACE", mono(12), DIM, "lm")
    text(img, (CX, 350), "ENTER  START        ESC  BACK", mono(12), DIM, "mm")
    save(img, "04_name_entry")


# ------------------------------------------------------------- 4. high scores
def high_scores(highlight=1, name="high_scores"):
    img = backdrop(150)
    n = HIGH_SCORE_COUNT
    ph = 140 + 40 * n                    # panel height is a function of the entry count
    x0, x1 = 145, 645
    y0 = (H - ph) // 2
    panel(img, (x0, y0, x1, y0 + ph))
    text(img, (CX, y0 + 34), "HIGH SCORES", orbitron(24, 700), TEXT, "mm")
    hline(img, x0 + 30, x1 - 30, y0 + 58, TEAL, 90)
    hy = y0 + 76
    text(img, (x0 + 40, hy), "RANK", mono(12), DIM, "lm")
    text(img, (x0 + 120, hy), "PILOT", mono(12), DIM, "lm")
    text(img, (x1 - 40, hy), "SCORE", mono(12), DIM, "rm")
    for i, (nm, sc) in enumerate(SAMPLE_SCORES[:n]):
        cy = y0 + 112 + 40 * i
        if i == highlight:
            rect_a(img, (x0 + 24, cy - 18, x1 - 24, cy + 18), fill=rgba(TEAL, 72), outline=rgba(TEAL_GLOW, 200), radius=4)
        col = TEXT if i == highlight or i == 0 else (200, 214, 235)
        text(img, (x0 + 40, cy), f"{i + 1}", mono(22), GOLD if i == 0 else col, "lm")
        text(img, (x0 + 120, cy), nm, mono(22), col, "lm")
        text(img, (x1 - 40, cy), f"{sc:,}", mono(22), col, "rm")
        if i == highlight:
            text(img, (x0 + 120 + mono(22).getlength(nm) + 14, cy), "NEW", mono(12), TEAL_GLOW, "lm")
        if i < n - 1 and i != highlight and i + 1 != highlight:
            hline(img, x0 + 30, x1 - 30, cy + 20, TEAL, 36)
    pad_hint(img, "ANY KEY  BACK", y0 + ph - 20)
    save(img, "05_" + name)


# ------------------------------------------------------------------ 5. pause
def pause():
    img = play_scene()
    draw_hud(img)
    dim(img, 128)
    box = (235, 190, 555, 380)
    panel(img, box)
    text(img, (CX, 232), "PAUSED", orbitron(32, 700), TEXT, "mm")
    menu_row(img, CX, 292, 240, "RESUME", True)
    menu_row(img, CX, 332, 240, "QUIT TO MENU", False)
    text(img, (CX, 362), "P / ESC  RESUME", mono(12), DIM, "mm")
    save(img, "06_pause")


# --------------------------------------------------------------- 6. game over
def game_over(new_high):
    img = play_scene(explosion=False)
    draw_hud(img, lives=0, breach=2)
    dim(img, 170)
    bh = 40 if new_high else 0
    ph = 340 + bh
    x0, x1 = 165, 625
    y0 = (H - ph) // 2
    panel(img, (x0, y0, x1, y0 + ph), fill_alpha=236)
    text(img, (CX, y0 + 38), "GAME OVER", orbitron(32, 700), (255, 107, 94), "mm")
    hline(img, x0 + 30, x1 - 30, y0 + 66, WARN, 110)
    y = y0 + 66
    if new_high:
        rect_a(img, (CX - 150, y + 14, CX + 150, y + 44), fill=(255, 228, 92, 36), outline=rgba(GOLD, 200), radius=15)
        text(img, (CX, y + 29), "NEW HIGH SCORE!   RANK 2", mono(14), GOLD, "mm")
        y += bh
    text(img, (CX, y + 22), "FINAL SCORE", mono(12), DIM, "mm")
    if new_high:
        glow_text(img, (CX, y + 58), "2,410", mono(44), GOLD, radius=7, strength=0.8)
    text(img, (CX, y + 58), "2,410", mono(44), TEXT, "mm")
    for i, (lab, val) in enumerate((("LEVEL", "5"), ("ACCURACY", "72%"), ("HITS / SHOTS", "144 / 200"))):
        cx = x0 + 77 + i * 153
        text(img, (cx, y + 102), lab, mono(12), DIM, "mm")
        text(img, (cx, y + 124), val, mono(20), TEXT, "mm")
    by = y + 164
    labels = ("PLAY AGAIN", "HIGH SCORES", "MENU")
    for i, lab in enumerate(labels):
        bx0 = x0 + 23 + i * 144
        sel = i == 0
        rect_a(img, (bx0, by, bx0 + 130, by + 36), fill=rgba(TEAL, 64) if sel else (10, 18, 40, 200),
               outline=rgba(TEAL_GLOW, 220) if sel else rgba(TEAL, 90), radius=4)
        text(img, (bx0 + 65, by + 18), lab, orbitron(13, 700), TEXT if sel else DIM, "mm")
    text(img, (CX, by + 58), "LEFT / RIGHT  SELECT      ENTER  CONFIRM", mono(12), DIM, "mm")
    save(img, "07_game_over_new_high_score" if new_high else "07_game_over")


# ------------------------------------------------------------------- 7. about
def about():
    img = backdrop(150)
    x0, x1, y0 = 165, 625, 125
    y1 = y0 + 330
    panel(img, (x0, y0, x1, y1))
    glow_text(img, (CX, y0 + 40), "GUARDIAN", orbitron(34, 700), TEAL_GLOW, spacing=6, radius=9, strength=1.0)
    spaced(img, (CX, y0 + 40), "GUARDIAN", orbitron(34, 700), 6, TEXT)
    hline(img, x0 + 30, x1 - 30, y0 + 72, TEAL, 90)
    # credits: circular avatar (96x96) + name + repo URL as text
    ax, ay = x0 + 30, y0 + 92
    ring = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(ring).ellipse((ax - 3, ay - 3, ax + 98, ay + 98), outline=rgba(TEAL_GLOW, 220), width=2)
    img.alpha_composite(ring)
    av = Image.open(os.path.join(TEX_UI, "avatar_192_round.png")).convert("RGBA").resize((96, 96), Image.LANCZOS)
    img.alpha_composite(av, (ax, ay))
    tx = ax + 96 + 24
    text(img, (tx, y0 + 108), "CREDITS", mono(12), DIM, "lm")
    text(img, (tx, y0 + 134), "Druzecode", orbitron(20, 700), TEXT, "lm")
    text(img, (tx, y0 + 164), "https://github.com/Druzecode/Guardian", mono(12), TEAL_GLOW, "lm")
    hline(img, x0 + 30, x1 - 30, y0 + 206, TEAL, 50)
    lines = [("ORIGINAL 2001 - CST 238 FINAL PROJECT", TEXT), ("MODERNIZED IN .NET / MONOGAME", TEXT),
             ("VERSION  [ set by release build ]", DIM)]
    for i, (t, c) in enumerate(lines):
        text(img, (CX, y0 + 228 + 24 * i), t, mono(14), c, "mm")
    text(img, (CX, y0 + 298), "FONTS  ORBITRON + SHARE TECH MONO  (SIL OFL 1.1)", mono(12), DIM, "mm")
    pad_hint(img, "ANY KEY / ESC  BACK", y1 - 14)
    save(img, "08_about")


# -------------------------------------------------------------- 8. how to play
def how_to_play():
    img = backdrop(150)
    x0, x1, y0, y1 = 75, 715, 40, 540
    panel(img, (x0, y0, x1, y1), fill_alpha=236)
    text(img, (CX, y0 + 32), "HOW TO PLAY", orbitron(24, 700), TEXT, "mm")
    hline(img, x0 + 30, x1 - 30, y0 + 56, TEAL, 90)
    # controls
    text(img, (x0 + 32, y0 + 78), "CONTROLS", mono(12), DIM, "lm")
    cx = x0 + 32
    for caps, lab in ((("LEFT", "RIGHT"), "MOVE"), (("SPACE",), "FIRE"), (("P",), "PAUSE"), (("ESC",), "MENU")):
        for c in caps:
            cx += keycap(img, cx, y0 + 92, c) + 6
        text(img, (cx + 2, y0 + 105), lab, mono(14), TEXT, "lm")
        cx += mono(14).getlength(lab) + 28
    # enemies
    ey = y0 + 148
    text(img, (x0 + 32, ey), "ENEMIES", mono(12), DIM, "lm")
    text(img, (x0 + 330, ey), "POINTS", mono(12), DIM, "lm")
    text(img, (x0 + 420, ey), "FROM LEVEL", mono(12), DIM, "lm")
    rows = [("enemy_rock_small", (50, 45), "SMALL ROCK", "10", "1", "falls straight down"),
            ("enemy_rock_big", (95, 45), "BIG ROCK", "15", "1", "splits into two small rocks"),
            ("enemy_comet", (40, 90), "COMET", "30", "2", "falls straight down"),
            ("enemy_alien", (98, 45), "ALIEN", "25", "4", "flies sideways, never descends")]
    ry = ey + 14
    for nm, size, lab, pts, lvl, note in rows:
        rh = 52
        box = (96, 50)
        sc = min(box[0] / size[0], box[1] / size[1], 1.0)
        sz = (max(1, int(size[0] * sc)), max(1, int(size[1] * sc)))
        blit(img, sprite(nm, sz), (x0 + 32 + (96 - sz[0]) // 2, ry + (rh - sz[1]) // 2))
        text(img, (x0 + 142, ry + 17), lab, orbitron(14, 700), TEXT, "lm")
        text(img, (x0 + 142, ry + 38), note, mono(12), DIM, "lm")
        text(img, (x0 + 330, ry + rh // 2), pts, mono(20), GOLD, "lm")
        text(img, (x0 + 420, ry + rh // 2), lvl, mono(20), TEXT, "lm")
        ry += rh
    # rules
    hline(img, x0 + 30, x1 - 30, ry + 6, TEAL, 60)
    rules = [("LIVES", "You start with 3. A rock that hits your ship costs a life."),
             ("BREACH", "3 rocks past you also cost a life, and each costs double its points."),
             ("LEVELS", "Level up every 500 points (max 12). Every 4th level gives a life.")]
    for i, (k, s) in enumerate(rules):
        yy = ry + 28 + 24 * i
        text(img, (x0 + 32, yy), k, mono(13), TEAL_GLOW, "lm")
        text(img, (x0 + 110, yy), s, mono(13), TEXT, "lm")
    pad_hint(img, "ANY KEY / ESC  BACK", y1 - 16)
    save(img, "09_how_to_play")


def index():
    names = sorted(f for f in os.listdir(OUT) if f.endswith(".png") and f != "index.png")
    tw, th = W // 2, H // 2
    cols = 3
    rows = (len(names) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (tw + 12) + 12, rows * (th + 30) + 12), (20, 22, 30))
    d = ImageDraw.Draw(sheet)
    for i, n in enumerate(names):
        x, y = 12 + (i % cols) * (tw + 12), 12 + (i // cols) * (th + 30)
        im = Image.open(os.path.join(OUT, n)).convert("RGB").resize((tw, th), Image.LANCZOS)
        sheet.paste(im, (x, y))
        d.text((x, y + th + 6), n[:-4], font=mono(12), fill=(127, 147, 181))
    path = os.path.join(OUT, "index.png")
    sheet.save(path, optimize=True)
    print(path, sheet.size)


def main():
    hud()
    title()
    name_entry()
    high_scores(1)
    pause()
    game_over(True)
    game_over(False)
    about()
    how_to_play()
    index()


if __name__ == "__main__":
    main()
