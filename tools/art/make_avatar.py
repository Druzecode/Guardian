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
    # Ring: 2 px (logical) circle, outer diameter 102 logical = 204 px texture, #4FE8E0 at 86%,
    # drawn at logical (192,214) around the 96x96 avatar at (195,217).
    R = 204
    ring = Image.new("L", (R * 4, R * 4), 0)
    d = ImageDraw.Draw(ring)
    d.ellipse((0, 0, R * 4 - 1, R * 4 - 1), fill=255)
    inner = 4 * 4   # 2 logical px = 4 texture px = 16 supersampled px
    d.ellipse((inner, inner, R * 4 - 1 - inner, R * 4 - 1 - inner), fill=0)
    alpha = ring.resize((R, R), Image.LANCZOS).point(lambda v: int(v * 0.86))
    out = Image.new("RGBA", (R, R), (79, 232, 224, 0))
    out.putalpha(alpha)
    out.save(os.path.join(UI, "avatar_ring.png"), optimize=True)
    print("avatar_192.png, avatar_192_round.png", (SIZE, SIZE), "avatar_ring.png", (R, R))


if __name__ == "__main__":
    main()
