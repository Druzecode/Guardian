"""Size checks against values that are NOT derived from common.SPRITES.

The literals below come from the original source / gameplay reference (cited
per line), so a wrong size in common.py or in a generated PNG fails here.
Run by build_all.py; exits non-zero on any mismatch.
"""
import os
import sys

from PIL import Image

from common import CLASSIC_DIR, FX_DIR, MODERN_DIR, SPRITES, bitmap_size

# name: (bitmap w, h read from the original BMP header, draw w, h in the ORIGINAL game, source)
ORIGINAL = {
    "ship":             ((75, 75), (74, 74), "Player.cpp:60"),
    "enemy_rock_small": ((50, 45), (50, 45), "Rock.cpp:49-50"),
    "enemy_rock_big":   ((95, 45), (95, 45), "Rock.cpp:39-40"),
    "enemy_comet":      ((40, 90), (40, 90), "Rock.cpp:30-31"),
    "enemy_alien":      ((98, 45), (98, 45), "Rock.cpp:20-21"),
    "shot":             ((8, 30),  (8, 29),  "Shot.cpp:48"),
    "cargo_ship":       ((400, 70), (400, 50), "Guardian.cpp:235"),
}
# Our draw size where it deliberately differs from the original (art-direction.md 2.3).
DELIBERATE = {"cargo_ship": (400, 70)}

# Classic explosion frames: (bitmap size, original draw size).
FRAMES = {
    "explosion_ship_00": ((75, 75), (74, 74)), "explosion_ship_01": ((75, 75), (74, 74)),   # Player.cpp:137-146
    "explosion_ship_02": ((75, 75), (74, 74)), "explosion_ship_03": ((75, 75), (74, 74)),
    "explosion_enemy_00": ((48, 48), (48, 48)), "explosion_enemy_01": ((48, 48), (48, 48)),  # Rocks.cpp:219,223
    "explosion_enemy_02": ((48, 48), (48, 48)),
}

# Texture sizes of the new (non-original) assets, as listed in art-direction.md 2.4.
HUD_ICON = (56, 56)                     # logical 28x28
FX = {"fx_glow": (128, 128), "fx_ring": (128, 128), "fx_smoke": (64, 64), "fx_spark": (16, 16),
      "star_glint": (16, 16), "shot_glow": (48, 108), "fx_debris_a": (20, 20), "fx_debris_b": (24, 16),
      "fx_debris_c": (16, 24)}


# Proposed ship redesign (D14, art-direction.md 2.5): ship keeps the 150x150 bitmap (74x74 draw), cargo is 790x70 logical.
PROPOSED = {"ship": (150, 150), "cargo_ship": (1580, 140)}

UI = {"avatar_192": (192, 192), "avatar_192_round": (192, 192), "avatar_ring": (204, 204)}   # ui-spec.md section 7


def png_size(folder, name):
    return Image.open(os.path.join(folder, name + ".png")).size


def check():
    errors = []

    def expect(what, got, want):
        if got != want:
            errors.append(f"{what}: got {got}, expected {want}")

    for name, (bitmap, draw, src) in ORIGINAL.items():
        expect(f"{name} original bitmap ({src})", bitmap_size(name), bitmap)
        expect(f"{name} draw size in common.SPRITES ({src})", SPRITES[name][2], DELIBERATE.get(name, draw))
        expect(f"{name} classic texture", png_size(CLASSIC_DIR, name), bitmap)
        expect(f"{name} modern texture", png_size(MODERN_DIR, name), (bitmap[0] * 2, bitmap[1] * 2))
    for name, (bitmap, _draw) in FRAMES.items():
        expect(f"{name} classic texture", png_size(CLASSIC_DIR, name), bitmap)
    expect("hud_ship_icon", png_size(MODERN_DIR, "hud_ship_icon"), HUD_ICON)
    for name, size in FX.items():
        expect(name, png_size(FX_DIR, name), size)
    for name, size in PROPOSED.items():
        expect(f"proposed/{name}", png_size(os.path.join(os.path.dirname(FX_DIR), "proposed"), name), size)
    for name, size in UI.items():
        expect(name, png_size(os.path.join(os.path.dirname(FX_DIR), "ui"), name), size)
    return errors


def main():
    errors = check()
    if errors:
        print("SIZE CHECK FAILED:\n  " + "\n  ".join(errors))
        sys.exit(1)
    print("size check OK")


if __name__ == "__main__":
    main()
