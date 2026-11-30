"""About-screen avatar: square and circular versions from the downloaded source.

Source: https://github.com/Druzecode.png (the project owner's public GitHub avatar,
258x258), stored unmodified as Content/Textures/ui/avatar_source.png.
Output: avatar_192.png (square) and avatar_192_round.png (anti-aliased circular alpha).
192 px texture = 2x the 96x96 logical size used in docs/ui-spec.md.
"""
import os

from PIL import Image, ImageDraw

from common import TEX

UI = os.path.join(TEX, "ui")
SIZE = 192


def main():
    src = Image.open(os.path.join(UI, "avatar_source.png")).convert("RGB")
    sq = src.resize((SIZE, SIZE), Image.LANCZOS).convert("RGBA")
    sq.save(os.path.join(UI, "avatar_192.png"), optimize=True)
    mask = Image.new("L", (SIZE * 4, SIZE * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, SIZE * 4 - 1, SIZE * 4 - 1), fill=255)
    rnd = sq.copy()
    rnd.putalpha(mask.resize((SIZE, SIZE), Image.LANCZOS))
    rnd.save(os.path.join(UI, "avatar_192_round.png"), optimize=True)
    print("avatar_192.png, avatar_192_round.png", (SIZE, SIZE))


if __name__ == "__main__":
    main()
