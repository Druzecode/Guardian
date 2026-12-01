"""Classic set: exact 1x BMP -> PNG conversions, background made transparent.

Output: Content/Textures/classic/<name>.png
"""
import os

from common import CLASSIC_DIR, CLASSIC_FRAMES, SPRITES, cutout, load_bmp, save_png


def main():
    items = {n: (b, m) for n, (b, m, _) in SPRITES.items()}
    items.update(CLASSIC_FRAMES)
    for name, (bmp, mode) in items.items():
        img = cutout(load_bmp(bmp), mode)
        save_png(img, os.path.join(CLASSIC_DIR, name + ".png"))
        print(f"classic/{name}.png  {img.size[0]}x{img.size[1]}  <- {bmp} ({mode})")


if __name__ == "__main__":
    main()
