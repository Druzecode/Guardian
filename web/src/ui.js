(function () {
'use strict';
// Drawing helper for the menu screens (web/src/screens). Canvas 2D only; it holds no game state.
// Colours and font names come from G.Render (render.js) so the menus match the HUD. Tokens that only appear in
// docs/ui-spec.md are defined here. Layout numbers are the spec's logical (790x570) coordinates, and
// vertical text is centred on y, as in render.js.
const G = (globalThis.Guardian ??= {});

const SPEC = Object.freeze({
  panelField: '#0A1228',   // name field and idle buttons (ui-spec 3, 6)
  keyCap: '#142040',       // How to play key caps (ui-spec 8)
});

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// Sprites shown for each enemy type (render.js ENEMY_SPRITE, same names).
const ENEMY_SPRITE = Object.freeze({
  BigRock: 'enemy_rock_big', Comet: 'enemy_comet', Alien: 'enemy_alien', SmallRock: 'enemy_rock_small',
});

// Ui.cs:30, the halo offsets for glowing text (logical px).
const HALO = Object.freeze([[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, 2], [-2, 2], [2, -2]]);

class Ui {
  // images: name -> loaded HTMLImageElement (missing or unloaded entries are skipped).
  constructor(ctx, images = {}) {
    this.ctx = ctx;
    this.images = images;
  }

  get colors() { return G.Render.COLORS; }
  mono(px) { return G.Render.fonts.mono(px); }
  display(px) { return G.Render.fonts.display(px); }

  // --- primitives ---------------------------------------------------------------------------------------------------

  fill(x, y, w, h, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }

  border(x, y, w, h, color) {
    this.fill(x, y, w, 1, color);
    this.fill(x, y + h - 1, w, 1, color);
    this.fill(x, y, 1, h, color);
    this.fill(x + w - 1, y, 1, h, color);
  }

  // Panel: 6 px corner radius, fill #060A1A at alpha, 1 px teal border at 60%.
  panel(x, y, w, h, alpha = 0.88) {
    const c = this.ctx;
    c.beginPath();
    if (c.roundRect) c.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 6);
    else c.rect(x + 0.5, y + 0.5, w - 1, h - 1);
    c.fillStyle = `rgba(6,10,26,${alpha})`;
    c.fill();
    c.strokeStyle = rgba(this.colors.teal, 0.6);
    c.lineWidth = 1;
    c.stroke();
  }

  rule(x1, x2, y, color) {
    this.fill(x1, y, x2 - x1, 1, color);
  }

  // Text with its vertical centre on y. Returns the drawn width.
  text(s, x, y, font, color, align = 'left') {
    const c = this.ctx;
    c.font = font;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(s, x, y);
    return c.measureText(s).width;
  }

  width(s, font) {
    this.ctx.font = font;
    return this.ctx.measureText(s).width;
  }

  // Centred text with extra letter spacing, optional glow (ui-spec: letter-spacing and teal bloom on titles).
  // Ui.Spaced (Ui.cs:175-185): centred, letter-spaced text. The glow is the .NET halo, not a blur: the whole string is
  // drawn first in the glow colour at 8 offsets of +-2 logical px (Ui.cs:30), then once in the text colour on top.
  spaced(s, cx, cy, font, spacing, color, glow = null) {
    const c = this.ctx;
    c.font = font;
    const chars = [...s];
    const widths = chars.map((ch) => c.measureText(ch).width);
    const left = cx - (widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1)) / 2;
    const run = (dx, dy, col) => {
      let x = left + dx;
      chars.forEach((ch, i) => { this.text(ch, x, cy + dy, font, col); x += widths[i] + spacing; });
    };
    if (glow) for (const [dx, dy] of HALO) run(dx, dy, glow);
    run(0, 0, color);
  }


  // Shortens s from the end until it fits maxWidth (no ellipsis, as render.js does not use one).
  clip(font, s, maxWidth) {
    let out = s;
    while (out.length > 0 && this.width(out, font) > maxWidth) out = out.slice(0, -1);
    return out;
  }

  // The modern art is authored at 2x: crop the texture to its logical size, then draw it at (x, y, w, h).
  // src: the logical size to crop, when it differs from the drawn size (scaled sprites).
  sprite(name, x, y, w, h, alpha = 1, src = { w, h }) {
    const img = this.images[name];
    if (!img || !img.naturalWidth) return false;
    const c = this.ctx;
    if (alpha !== 1) { c.save(); c.globalAlpha = alpha; }
    c.drawImage(img, 0, 0, src.w * 2, src.h * 2, x, y, w, h);
    if (alpha !== 1) c.restore();
    return true;
  }

  // The whole texture scaled into the rectangle (avatar, ring). Returns false when the texture is not loaded.
  image(name, x, y, w, h) {
    const img = this.images[name];
    if (!img || !img.naturalWidth) return false;
    this.ctx.drawImage(img, x, y, w, h);
    return true;
  }

  // Menu backdrop (ui-spec 0): starfield, drifting enemies, then 59% black. backdrop is a G.Render.Backdrop.
  menuBackdrop(backdrop) {
    this.fill(0, 0, G.GameConfig.screenWidth, G.GameConfig.screenHeight, G.Render.COLORS.field);
    if (backdrop) {
      for (const s of backdrop.stars) {
        const size = G.Render.Backdrop.SIZE[s.layer];
        this.fill(Math.floor(s.x), Math.floor(s.y), size, size, `rgba(255,255,255,${G.Render.Backdrop.ALPHA[s.layer]})`);
      }
      for (const d of backdrop.drifters) {
        this.sprite(ENEMY_SPRITE[d.def.type], Math.floor(d.x), d.y, d.def.width, d.def.height);
      }
    }
    this.fill(0, 0, G.GameConfig.screenWidth, G.GameConfig.screenHeight, 'rgba(0,0,0,0.59)');
  }

  // Menu row (ui-spec common navigation): highlight 320x34 (or w x 34) with teal fill at 25% and a glow border,
  // a 9x14 chevron 14 px inside the left edge, centred label. nudge shifts the chevron (selection change).
  // h: row height (34; touch rows are 48). outlined: idle rows get a panel fill and teal 43% border, so they read as
  // buttons on touch (touch-design §4).
  menuRow(label, cx, cy, w, selected, { font = this.display(18), nudge = 0, h = 34, outlined = false } = {}) {
    const x = cx - w / 2;
    if (!selected && outlined) {
      this.fill(x, cy - h / 2, w, h, 'rgba(6,10,26,0.6)');
      this.border(x, cy - h / 2, w, h, rgba(this.colors.teal, 0.43));
    }
    if (selected) {
      this.fill(x, cy - h / 2, w, h, rgba(this.colors.teal, 0.25));
      this.border(x, cy - h / 2, w, h, rgba(this.colors.glow, 0.8));
      const cxp = x + 14 + nudge;
      const c = this.ctx;
      c.beginPath();
      c.moveTo(cxp, cy - 7);
      c.lineTo(cxp + 9, cy);
      c.lineTo(cxp, cy + 7);
      c.closePath();
      c.fillStyle = this.colors.glow;
      c.fill();
    }
    return this.text(label, cx, cy, font, selected ? this.colors.ink : this.colors.dim, 'center');
  }

  // Dialog button (ui-spec 6): selected = teal 25% fill and glow border; idle = panelField fill, teal 35% border.
  button(label, rect, selected, font = this.display(13)) {
    if (selected) {
      this.fill(rect.x, rect.y, rect.w, rect.h, rgba(this.colors.teal, 0.25));
      this.border(rect.x, rect.y, rect.w, rect.h, this.colors.glow);
    } else {
      this.fill(rect.x, rect.y, rect.w, rect.h, SPEC.panelField);
      this.border(rect.x, rect.y, rect.w, rect.h, rgba(this.colors.teal, 0.35));
    }
    this.text(label, rect.x + rect.w / 2, rect.y + rect.h / 2, font, selected ? this.colors.ink : this.colors.dim, 'center');
  }

  // BACK chip (touch-design §4): a panel-style button with a chevron, at the rect the app provides.
  backChip(rect, pressed = false) {
    const { teal, glow, ink } = this.colors;
    this.fill(rect.x, rect.y, rect.w, rect.h, pressed ? G.Ui.rgba(teal, 0.45) : 'rgba(6,10,26,0.88)');
    this.border(rect.x, rect.y, rect.w, rect.h, pressed ? G.Ui.rgba(glow, 0.8) : G.Ui.rgba(teal, 0.6));
    const c = this.ctx;
    const cx = rect.x + 16, cy = rect.y + rect.h / 2;
    c.beginPath();
    c.moveTo(cx + 6, cy - 8);
    c.lineTo(cx - 2, cy);
    c.lineTo(cx + 6, cy + 8);
    c.closePath();
    c.fillStyle = glow;
    c.fill();
    this.text('BACK', rect.x + 36, cy, this.display(14), ink);
  }

  // --- statics ------------------------------------------------------------------------------------------------------

  static thousands(n) {
    return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  static enemySprite(type) {
    return ENEMY_SPRITE[type];
  }

  static rgba(hex, alpha) {
    return rgba(hex, alpha);
  }

  // Chevron nudge after a selection change: 3 px, easing back to 0 over 100 ms.
  static nudgeOffset(timer) {
    return timer > 0 ? 3 * (timer / 0.1) : 0;
  }
}

Ui.SPEC = SPEC;
G.Ui = Ui;
})();
