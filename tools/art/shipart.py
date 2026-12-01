"""Tiny vector-style painter for the redesigned ships (supersampled, then reduced).

Coordinates are LOGICAL pixels (the game's 790x570 canvas); K is the supersample
factor in painter pixels per logical pixel. Everything is deterministic.
"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps


def hexrgb(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


class Painter:
    def __init__(self, w, h, k):
        self.k = k
        self.size = (int(w * k), int(h * k))
        self.img = Image.new("RGBA", self.size, (0, 0, 0, 0))

    # -- geometry -------------------------------------------------------
    def pts(self, points):
        return [(x * self.k, y * self.k) for x, y in points]

    def mask_poly(self, points):
        m = Image.new("L", self.size, 0)
        ImageDraw.Draw(m).polygon(self.pts(points), fill=255)
        return m

    def mask_ellipse(self, cx, cy, rx, ry):
        m = Image.new("L", self.size, 0)
        k = self.k
        ImageDraw.Draw(m).ellipse(((cx - rx) * k, (cy - ry) * k, (cx + rx) * k, (cy + ry) * k), fill=255)
        return m

    def _shift(self, m, dx, dy):
        return m.transform(self.size, Image.AFFINE, (1, 0, -dx, 0, 1, -dy))

    # -- painting -------------------------------------------------------
    def fill_mask(self, mask, c0, c1, y0, y1, outline=(8, 12, 24), outline_w=0.45, hl=0.30, sh=0.28):
        """Vertical gradient c0 (y0) -> c1 (y1) inside mask, with outline, top-left highlight, bottom-right shade."""
        w, h = self.size
        r0, r1 = int(y0 * self.k), max(int(y0 * self.k) + 1, int(y1 * self.k))
        grad = ImageOps.colorize(Image.linear_gradient("L").resize((1, r1 - r0), Image.BILINEAR), c0, c1)
        fill = Image.new("RGB", self.size, c0)
        fill.paste(grad.resize((w, r1 - r0)), (0, r0))
        if r1 < h:
            fill.paste(Image.new("RGB", (w, h - r1), c1), (0, r1))
        layer = fill.convert("RGBA")
        layer.putalpha(mask)
        self.img.alpha_composite(layer)
        d = max(1, int(round(0.7 * self.k)))
        if sh:
            m = ImageChops.subtract(mask, self._shift(mask, -d, -d)).point(lambda v: int(v * sh))
            self._tint(m, (0, 0, 0))
        if hl:
            m = ImageChops.subtract(mask, self._shift(mask, d, d)).point(lambda v: int(v * hl))
            self._tint(m, (255, 255, 255))
        if outline_w:
            n = 2 * max(1, int(round(outline_w * self.k))) + 1
            edge = ImageChops.subtract(mask, mask.filter(ImageFilter.MinFilter(n))).point(lambda v: int(v * 0.9))
            self._tint(edge, outline)

    def poly(self, points, c0, c1, y0=None, y1=None, **kw):
        ys = [p[1] for p in points]
        mask = self.mask_poly(points)
        self.fill_mask(mask, c0, c1, min(ys) if y0 is None else y0, max(ys) if y1 is None else y1, **kw)
        return mask

    def ellipse(self, cx, cy, rx, ry, c0, c1, **kw):
        mask = self.mask_ellipse(cx, cy, rx, ry)
        self.fill_mask(mask, c0, c1, cy - ry, cy + ry, **kw)
        return mask

    def _tint(self, alpha_mask, color):
        layer = Image.new("RGBA", self.size, color + (0,))
        layer.putalpha(alpha_mask)
        self.img.alpha_composite(layer)

    def line(self, points, color, width, alpha=255, clip=None):
        """Polyline (logical px) in `color`; optional clip mask."""
        layer = Image.new("L", self.size, 0)
        ImageDraw.Draw(layer).line(self.pts(points), fill=alpha, width=max(1, int(round(width * self.k))))
        if clip is not None:
            layer = ImageChops.multiply(layer, clip)
        self._tint(layer, color)

    def dots(self, centres, r, color, clip=None):
        layer = Image.new("L", self.size, 0)
        d = ImageDraw.Draw(layer)
        for x, y in centres:
            d.ellipse(((x - r) * self.k, (y - r) * self.k, (x + r) * self.k, (y + r) * self.k), fill=255)
        if clip is not None:
            layer = ImageChops.multiply(layer, clip)
        self._tint(layer, color)

    def rects(self, boxes, color, clip=None, glow=0.0):
        """Flat rectangles (x0, y0, x1, y1 in logical px) in one colour, with an optional soft bloom of radius `glow`."""
        m = Image.new("L", self.size, 0)
        d = ImageDraw.Draw(m)
        for x0, y0, x1, y1 in boxes:
            d.rectangle((x0 * self.k, y0 * self.k, x1 * self.k, y1 * self.k), fill=255)
        if glow:
            self._tint(m.filter(ImageFilter.GaussianBlur(glow * self.k)).point(lambda v: int(v * 0.7)), color)
        if clip is not None:
            m = ImageChops.multiply(m, clip)
        self._tint(m, color)

    def glow(self, cx, cy, r, color, strength=0.8):
        """Baked soft radial glow (alpha falls off smoothly) centred on (cx, cy), radius r logical px."""
        s = max(2, int(r * 2 * self.k))
        g = Image.radial_gradient("L").resize((s, s), Image.BILINEAR)
        a = g.point(lambda v: int(255 * strength * max(0.0, 1 - v / 255.0) ** 2))
        layer = Image.new("RGBA", self.size, (0, 0, 0, 0))
        tile = Image.new("RGBA", (s, s), color + (0,))
        tile.putalpha(a)
        layer.paste(tile, (int(cx * self.k - s / 2), int(cy * self.k - s / 2)))
        self.img.alpha_composite(layer)

    def finish(self, out_size):
        return self.img.convert("RGBa").resize(out_size, Image.LANCZOS).convert("RGBA")
