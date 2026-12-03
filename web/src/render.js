(function () {
'use strict';
// Canvas 2D renderer for the web build, modern art set. Ports the drawing in Guardian.Game: GameplayScreen.Draw
// (world), Hud.cs (HUD band, ui-spec §1), Backdrop.cs (starfield), CargoLayout.cs, and the pips from
// EffectsDirector.DrawPips. All coordinates are logical (790x570); main.js sets the canvas transform (DPR +
// letterbox), so vector text stays sharp at any scale. The modern textures are authored at 2x and are cropped
// from their logical size (Ui.Sprite).
const G = (globalThis.Guardian ??= {});
const C = G.GameConfig;

// ui-spec §0 tokens.
const COLORS = Object.freeze({
  ink: '#E8F4FF', dim: '#7F93B5', teal: '#12A3A3', glow: '#4FE8E0', gold: '#FFE45C',
  danger: '#FF3B30', dangerInk: '#FF6B5E', success: '#3CFF6E', track: '#0E1730', field: '#05070F',
});
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const PANEL = (a) => `rgba(6,10,26,${a})`;   // #060A1A
const RED = Object.freeze({ x: 1, y: 59 / 255, z: 48 / 255 });   // #FF3B30, lost-life tint (EffectsDirector.LifeTint)
const MONO = '"Share Tech Mono", Consolas, monospace';
const DISPLAY = '"Orbitron", "Segoe UI", sans-serif';
const mono = (px) => `${px}px ${MONO}`;
const display = (px) => `700 ${px}px ${DISPLAY}`;

// Texture names by folder. All names are unique across folders, so the image map is flat.
const TEXTURES = Object.freeze({
  modern: ['ship', 'shot', 'cargo_ship', 'enemy_rock_small', 'enemy_rock_big', 'enemy_comet', 'enemy_alien', 'hud_ship_icon'],
  fx: ['fx_glow', 'fx_spark', 'fx_smoke', 'fx_ring', 'fx_debris_a', 'fx_debris_b', 'fx_debris_c'],
});

const makeCanvas = (w, h) => {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
};

// Pre-tinted copies of (texture, source rect, colour), built once and reused, so drawing a tinted sprite is one
// drawImage (no per-frame compositing). Colours are quantised to 16 levels per channel, which bounds the cache
// while ramps animate; white needs no copy. Alpha is applied at draw time with globalAlpha.
class TintCache {
  constructor(maxEntries = 600) {
    this.map = new Map();
    this.max = maxEntries;
    this.ids = new WeakMap();
    this.nextId = 1;
  }

  // color: {x, y, z} in 0..1. Returns a canvas, or the image itself for white.
  get(img, sx, sy, sw, sh, color) {
    const q = (v) => Math.round(Math.min(1, Math.max(0, v)) * 15);
    const r = q(color.x), g = q(color.y), b = q(color.z);
    if (r === 15 && g === 15 && b === 15 && sx === 0 && sy === 0 && sw === img.naturalWidth && sh === img.naturalHeight) return img;
    let id = this.ids.get(img);
    if (!id) { id = this.nextId++; this.ids.set(img, id); }
    const key = `${id}|${sx},${sy},${sw},${sh}|${r},${g},${b}`;
    let c = this.map.get(key);
    if (c) return c;
    if (this.map.size >= this.max) this.map.clear();   // crude bound; refills within a frame or two
    c = makeCanvas(Math.max(1, Math.round(sw)), Math.max(1, Math.round(sh)));
    const x = c.getContext('2d');
    x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    if (r !== 15 || g !== 15 || b !== 15) {
      // Multiply the colour in, then restore the sprite's own alpha mask.
      x.globalCompositeOperation = 'multiply';
      x.fillStyle = `rgb(${r * 17},${g * 17},${b * 17})`;
      x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    }
    this.map.set(key, c);
    return c;
  }
}

// Glowing, letter-spaced text rendered once into an offscreen canvas at the current device scale, then drawn as an
// image (shadowBlur is expensive to redraw every frame). Re-rendered only when the text or the scale changes.
class GlowTextCache {
  constructor(maxEntries = 32) {
    this.map = new Map();
    this.max = maxEntries;
  }

  // Returns { canvas, w, h } (w, h in logical px; the text's centre is the canvas centre).
  get(pxScale, s, font, spacing, color, glow, blur) {
    const scale = Math.max(0.25, Math.round(pxScale * 4) / 4);
    const key = `${scale}|${s}|${font}|${spacing}|${color}|${glow}|${blur}`;
    let e = this.map.get(key);
    if (e) return e;
    if (this.map.size >= this.max) this.map.clear();
    const probe = makeCanvas(1, 1).getContext('2d');
    probe.font = font;
    const chars = [...s];
    const widths = chars.map((ch) => probe.measureText(ch).width);
    const textW = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
    const fontPx = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
    const margin = blur * 2 + 2;
    const w = textW + 2 * margin, h = fontPx * 1.4 + 2 * margin;
    const canvas = makeCanvas(Math.ceil(w * scale), Math.ceil(h * scale));
    const c = canvas.getContext('2d');
    c.scale(scale, scale);
    c.font = font;
    c.textBaseline = 'middle';
    c.fillStyle = color;
    if (glow) { c.shadowColor = glow; c.shadowBlur = blur * scale; }   // shadowBlur ignores the transform
    let x = margin;
    chars.forEach((ch, i) => { c.fillText(ch, x, h / 2); x += widths[i] + spacing; });
    e = { canvas, w, h };
    this.map.set(key, e);
    return e;
  }
}
const MODERN_SCALE = 2;   // texture px per logical px (Assets.Scale)

// Ui.EnemySprite
const ENEMY_SPRITE = Object.freeze({
  BigRock: 'enemy_rock_big', Comet: 'enemy_comet', Alien: 'enemy_alien', SmallRock: 'enemy_rock_small',
});

// Starts loading every texture. Returns the image map at once (images fill in as they load) and a promise that
// settles when all have loaded or failed. A missing or unloaded texture is skipped when drawing.
function loadTextures(base = 'assets/textures/') {
  const images = {};
  const jobs = Object.entries(TEXTURES).flatMap(([folder, names]) => names.map((name) => new Promise((resolve) => {
    const img = new Image();
    img.onload = img.onerror = () => resolve();
    img.src = `${base}${folder}/${name}.png`;
    images[name] = img;
  })));
  return { images, ready: Promise.all(jobs) };
}

// Backdrop.cs: three parallax star layers (art-direction 1.3) and four slow enemy drifters for menus.
class Backdrop {
  constructor() {
    const rng = new G.SeededRandom(12345);
    this.stars = [];
    for (let i = 0; i < 205; i++) {
      const layer = i < 120 ? 0 : i < 180 ? 1 : 2;
      this.stars.push({ x: rng.next(0, C.screenWidth - 1), y: rng.next(0, C.screenHeight - 1), layer });
    }
    const E = G.EnemyCatalog;
    this.drifters = [
      { def: E.BigRock, x: 70, y: 130, vx: 10 }, { def: E.Comet, x: 700, y: 70, vx: -8 },
      { def: E.Alien, x: 40, y: 470, vx: 14 }, { def: E.SmallRock, x: 740, y: 430, vx: -12 },
    ];
  }

  // speed 0.1 gives the pause screen's slow drift.
  update(dt, speed = 1) {
    for (const s of this.stars) {
      s.y += Backdrop.SPEED[s.layer] * dt * speed;
      if (s.y >= C.screenHeight) s.y -= C.screenHeight;
    }
    const margin = 120, span = C.screenWidth + 2 * margin;
    for (const d of this.drifters) d.x = (((d.x + d.vx * dt * speed + margin) % span) + span) % span - margin;
  }
}
Backdrop.SPEED = [6, 16, 38];
Backdrop.ALPHA = [0.4, 0.65, 0.95];
Backdrop.SIZE = [1, 1, 2];

class Renderer {
  constructor(ctx, images) {
    this.ctx = ctx;
    this.images = images;
    this.backdrop = new Backdrop();
    this.tints = new TintCache();
    this.glowTexts = new GlowTextCache();
  }

  // Device pixels per logical pixel under the current transform (DPR x letterbox scale).
  get pxScale() {
    return this.ctx.getTransform().a;
  }

  // --- cached effects drawing ---------------------------------------------------------------------------------------

  // A sprite (2x modern texture cropped to sw x sh logical) tinted by color ({x,y,z} 0..1) at alpha, optionally
  // additive. Used for flashes and the lives-icon tint.
  tintedSprite(name, sw, sh, x, y, w, h, color, alpha, additive = false) {
    const img = this.images[name];
    if (!img || !img.naturalWidth || alpha <= 0) return;
    const src = this.tints.get(img, 0, 0, sw * MODERN_SCALE, sh * MODERN_SCALE, color);
    const c = this.ctx;
    c.save();
    c.globalAlpha = Math.min(1, alpha);
    if (additive) c.globalCompositeOperation = 'lighter';
    if (src === img) c.drawImage(img, 0, 0, sw * MODERN_SCALE, sh * MODERN_SCALE, x, y, w, h);
    else c.drawImage(src, x, y, w, h);
    c.restore();
  }

  // One particle (EffectsDirector.DrawParticles): centred, rotated, scale x the texture's logical size (texture / 2),
  // tinted by its ramp colour. Additive particles use 'lighter' (SourceAlpha, One).
  particle(p, additive) {
    const img = this.images[p.textureName];
    if (!img || !img.naturalWidth) return;
    const col = p.color;
    if (col.w <= 0.004) return;
    const src = this.tints.get(img, 0, 0, img.naturalWidth, img.naturalHeight, col);
    const s = p.scale * 0.5;
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    const c = this.ctx;
    c.save();
    c.globalAlpha = Math.min(1, col.w);
    if (additive) c.globalCompositeOperation = 'lighter';
    c.translate(p.position.x, p.position.y);
    const angle = p.angle;
    if (angle) c.rotate(angle);
    c.drawImage(src, -w / 2, -h / 2, w, h);
    c.restore();
  }

  // Glowing spaced text centred on (cx, cy), from the offscreen cache. scale: extra draw scale (banner pop-in).
  glowText(s, cx, cy, font, spacing, color, glow, blur, alpha = 1, scale = 1) {
    if (!s) return;
    const e = this.glowTexts.get(this.pxScale, s, font, spacing, color, glow, blur);
    const c = this.ctx;
    const w = e.w * scale, h = e.h * scale;
    if (alpha < 1) { c.save(); c.globalAlpha = Math.max(0, alpha); }
    c.drawImage(e.canvas, cx - w / 2, cy - h / 2, w, h);
    if (alpha < 1) c.restore();
  }

  // Level banner (ui-spec §1): "LEVEL n" Orbitron 48, letter-spacing 4, teal glow, at (395, 120); second line
  // Orbitron 18 at (395, 166).
  banner(line1, line2, color2, alpha, scale) {
    if (line1) this.glowText(line1, 395, 120, display(48), 4, COLORS.ink, rgba(COLORS.glow, 0.7), 14, alpha, scale);
    if (line2) {
      const c = this.ctx;
      c.save(); c.globalAlpha = Math.max(0, alpha);
      this.text(line2, 395, 166, display(18), color2, 'center');
      c.restore();
    }
  }

  // Floating score: Orbitron 14, centred.
  floatingText(s, x, y, color, alpha) {
    const c = this.ctx;
    c.save(); c.globalAlpha = Math.max(0, alpha);
    this.text(s, x, y, display(14), color, 'center');
    c.restore();
  }

  // --- primitives -------------------------------------------------------------------------------------------------

  fill(x, y, w, h, color) { this.ctx.fillStyle = color; this.ctx.fillRect(x, y, w, h); }

  border(x, y, w, h, color) {
    this.fill(x, y, w, 1, color); this.fill(x, y + h - 1, w, 1, color);
    this.fill(x, y, 1, h, color); this.fill(x + w - 1, y, 1, h, color);
  }

  panel(x, y, w, h, alpha = 0.88) {
    const c = this.ctx;
    c.beginPath();
    if (c.roundRect) c.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 6); else c.rect(x + 0.5, y + 0.5, w - 1, h - 1);
    c.fillStyle = PANEL(alpha); c.fill();
    c.strokeStyle = rgba(COLORS.teal, 0.6); c.lineWidth = 1; c.stroke();
  }

  // Text with its vertical centre on y (the spec's anchor convention). Returns its width.
  text(s, x, y, font, color, align = 'left') {
    const c = this.ctx;
    c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
    c.fillText(s, x, y);
    return c.measureText(s).width;
  }

  width(s, font) { this.ctx.font = font; return this.ctx.measureText(s).width; }


  // Ui.Sprite: crops the 2x texture to its logical size and draws it at (x, y, w, h).
  sprite(name, x, y, w, h, alpha = 1) {
    const img = this.images[name];
    if (!img || !img.naturalWidth) return;
    const c = this.ctx;
    if (alpha !== 1) { c.save(); c.globalAlpha = alpha; }
    c.drawImage(img, 0, 0, w * MODERN_SCALE, h * MODERN_SCALE, x, y, w, h);
    if (alpha !== 1) c.restore();
  }

  // A whole texture, pre-tinted, drawn over at alpha (lerps the icon towards the colour).
  tintedIcon(name, x, y, w, h, color, alpha) {
    const img = this.images[name];
    if (!img || !img.naturalWidth) return;
    const src = this.tints.get(img, 0, 0, img.naturalWidth, img.naturalHeight, color);
    const c = this.ctx;
    c.save(); c.globalAlpha = Math.min(1, alpha);
    c.drawImage(src, x, y, w, h);
    c.restore();
  }

  // Ui.Image: the whole texture scaled into the rectangle.
  image(name, x, y, w, h) {
    const img = this.images[name];
    if (img && img.naturalWidth) this.ctx.drawImage(img, x, y, w, h);
  }

  // --- backdrop ---------------------------------------------------------------------------------------------------

  drawStars() {
    this.fill(0, 0, C.screenWidth, C.screenHeight, COLORS.field);
    for (const s of this.backdrop.stars) {
      const size = Backdrop.SIZE[s.layer];
      this.fill(Math.floor(s.x), Math.floor(s.y), size, size, `rgba(255,255,255,${Backdrop.ALPHA[s.layer]})`);
    }
  }

  // Menu backdrop: stars, drifting enemies, then 59% black (ui-spec §0).
  drawMenuBackdrop() {
    this.drawStars();
    for (const d of this.backdrop.drifters) {
      this.sprite(ENEMY_SPRITE[d.def.type], Math.floor(d.x), d.y, d.def.width, d.def.height);
    }
    this.fill(0, 0, C.screenWidth, C.screenHeight, 'rgba(0,0,0,0.59)');
  }

  // --- gameplay (GameplayScreen.Draw) -----------------------------------------------------------------------------

  // fx: the effects hooks (see src/effects.js): shakeOffset, shipAlpha, drawWorld(renderer, sim), drawHud(renderer).
  drawGameplay(sim, fx, pilot) {
    const c = this.ctx;
    this.drawStars();

    const shake = fx.shakeOffset;
    c.save();
    c.translate(shake.x, C.playfieldTopOffset + shake.y);   // world space; the HUD does not shake
    // Cargo ship (CargoLayout, modern): the full field width at the bottom, all 70 rows.
    this.sprite('cargo_ship', 0, C.cargoTopY, C.playfieldWidth, 70);
    for (const e of sim.enemies) this.sprite(ENEMY_SPRITE[e.definition.type], e.x, e.y, e.definition.width, e.definition.height);
    for (const s of sim.shots) this.sprite('shot', s.x, s.y, C.shotWidth, C.shotHeight);
    const ship = sim.ship;
    if (ship.isAlive) this.sprite('ship', ship.left, ship.top, C.shipWidth, C.shipHeight, fx.shipAlpha);
    this.drawPips(sim.progress.misses, fx.pipPulse ?? 0);
    fx.drawWorld?.(this, sim);
    c.restore();

    this.drawHud(sim, pilot, fx);
    fx.drawHud?.(this);
  }

  // EffectsDirector.DrawPips: three 12 px breach pips centred on world y cargoTopY + 12, x 375/395/415.
  drawPips(filled, pulse) {
    for (let i = 0; i < C.missesPerLife; i++) {
      const size = i === filled - 1 ? Math.trunc(12 * (1 + 0.3 * pulse)) : 12;
      const cx = C.playfieldWidth / 2 + (i - 1) * 20, cy = C.cargoTopY + 12;
      const x = cx - Math.trunc(size / 2), y = cy - Math.trunc(size / 2);
      if (i < filled) {
        this.fill(x - 2, y - 2, size + 4, size + 4, 'rgba(255,59,48,0.25)');
        this.fill(x, y, size, size, COLORS.danger);
        this.border(x, y, size, size, '#FF968C');
      } else {
        this.fill(x, y, size, size, 'rgba(8,44,44,0.47)');
        this.border(x, y, size, size, 'rgba(18,163,163,0.55)');
      }
    }
  }

  // Hud.cs / ui-spec §1.
  drawHud(sim, pilot, fx) {
    const p = sim.progress;
    // Bar: 32 px panel with a 1 px teal bottom border, then a 28 px tail fading from 70% to 0%.
    this.fill(0, 0, C.screenWidth, 32, PANEL(0.7));
    this.fill(0, 31, C.screenWidth, 1, rgba(COLORS.teal, 0.6));
    for (let y = 32; y < C.playfieldTopOffset; y++) {
      const t = (y - 32) / (C.playfieldTopOffset - 32);
      this.fill(0, y, C.screenWidth, 1, PANEL(0.7 * (1 - t)));
    }

    this.text('PILOT', 16, 16, mono(12), COLORS.dim);
    this.text(pilot, 16 + this.width('PILOT ', mono(12)) + 2, 16, mono(14), COLORS.ink);

    // Score: 6 digits, zero padded (C# "D6"); pops to 115% and tints teal after a gain (fx.scorePop 0..1).
    const pop = fx.scorePop ?? 0;
    const score = (p.score < 0 ? '-' : '') + String(Math.abs(p.score)).padStart(6, '0');
    this.text('SCORE', 184, 16, mono(12), COLORS.dim);
    this.text(score, 184 + this.width('SCORE', mono(12)) + 4, 16, mono(Math.round(18 * (1 + 0.15 * pop))), pop > 0 ? COLORS.glow : COLORS.ink);

    // Level text centred on x=395 with a 90x6 progress bar. Fill = progress through the current level
    // (pointsPerLevel; Hud.cs still uses the old 500), full at the max level.
    const max = p.level >= C.maxLevel;
    const levelText = `LEVEL ${p.level}${max ? ' MAX' : ''}`;
    const tw = this.width(levelText, mono(14));
    const left = 395 - (tw + 10 + 90) / 2;
    this.text(levelText, left, 16, mono(14), COLORS.ink);
    const barX = Math.round(left + tw + 10);
    this.fill(barX, 13, 90, 6, COLORS.track);
    this.border(barX, 13, 90, 6, rgba(COLORS.teal, 0.43));
    const P = C.pointsPerLevel;
    const fraction = max ? 1 : (((p.score % P) + P) % P) / P;
    this.fill(barX + 1, 14, Math.max(2, Math.round(fraction * 88)), 4, COLORS.glow);

    // Lives: up to 6 icons, 28 px on a 32 px pitch, right-aligned to x=702. A lost life tints them red (fx.lifeTint,
    // drawn as a red pre-tinted copy over the icon) and an extra life pops them (fx.lifePopScale).
    const lives = Math.min(p.lives, 6);
    const size = Math.round(28 * (fx.lifePopScale ?? 1));
    const tint = fx.lifeTint ?? 0;
    const x0 = 702 - ((lives - 1) * 32 + 28);
    for (let i = 0; i < lives; i++) {
      const x = Math.round(x0 + i * 32 + 14 - size / 2), y = Math.round(16 - size / 2);
      this.image('hud_ship_icon', x, y, size, size);
      if (tint > 0) this.tintedIcon('hud_ship_icon', x, y, size, size, RED, tint);
    }

    // Accuracy, right-aligned at x=774, "--" before the first shot. C# Math.Round: ties to even.
    const acc = sim.shotsFired === 0 ? '--' : `${G.roundHalfEven(100 * sim.hits / sim.shotsFired)}%`;
    const accW = this.text(acc, 774, 16, mono(14), COLORS.ink, 'right');
    this.text('ACC', 774 - accW - 6, 16, mono(12), COLORS.dim, 'right');
  }

  // --- overlays (minimal P2 versions of the screens; full screens are P3) -----------------------------------------

  // Title: logo, prompt, top five. blink: 0..1 phase for the prompt.
  drawStart(entries, blink, footer) {
    this.drawMenuBackdrop();
    this.glowText('GUARDIAN', 395, 140, display(56), 6, COLORS.ink, COLORS.glow, 12);
    this.text('DEFEND THE CARGO SHIP', 395, 190, mono(14), COLORS.dim, 'center');
    if (blink < 0.6) this.text('PRESS SPACE TO START', 395, 262, display(20), COLORS.glow, 'center');

    this.panel(245, 310, 300, 170);
    this.text('HIGH SCORES', 395, 332, display(14), COLORS.gold, 'center');
    entries.forEach((e, i) => {
      const y = 362 + i * 22;
      this.text(`${i + 1}`, 270, y, mono(14), COLORS.dim);
      this.text(e.name || '---', 295, y, mono(14), e.name ? COLORS.ink : COLORS.dim);
      this.text(e.score.toLocaleString('en-US'), 520, y, mono(14), e.score ? COLORS.gold : COLORS.dim, 'right');
    });
    this.text('ARROWS MOVE    SPACE FIRE    P / ESC PAUSE', 395, 510, mono(12), COLORS.dim, 'center');
    if (footer) this.text(footer, 395, 548, mono(12), rgba(COLORS.dim, 0.6), 'center');
  }

  // ui-spec §5: 50% black over the frozen game, panel with RESUME / QUIT TO MENU.
  drawPause(selected) {
    this.fill(0, 0, C.screenWidth, C.screenHeight, 'rgba(0,0,0,0.5)');
    this.panel(235, 190, 320, 190);
    this.text('PAUSED', 395, 232, display(32), COLORS.ink, 'center');
    ['RESUME', 'QUIT TO MENU'].forEach((label, i) => {
      const cy = 292 + i * 40;
      if (i === selected) {
        this.fill(275, cy - 17, 240, 34, rgba(COLORS.teal, 0.25));
        this.border(275, cy - 17, 240, 34, rgba(COLORS.glow, 0.8));
      }
      this.text(label, 395, cy, display(18), i === selected ? COLORS.ink : COLORS.dim, 'center');
    });
    this.text('P / ESC  RESUME', 395, 362, mono(12), COLORS.dim, 'center');
  }

  // ui-spec §6 (without the buttons): GAME OVER, optional new-high-score banner, score and stats.
  drawGameOver(info) {
    this.fill(0, 0, C.screenWidth, C.screenHeight, 'rgba(0,0,0,0.67)');
    const b = info.place > 0 ? 40 : 0;
    const h = 300 + b, y0 = Math.round((C.screenHeight - h) / 2);
    this.panel(165, y0, 460, h);
    this.text('GAME OVER', 395, y0 + 38, display(32), COLORS.dangerInk, 'center');
    this.fill(195, y0 + 66, 400, 1, rgba(COLORS.danger, 0.43));
    if (b) {
      this.fill(245, y0 + 80, 300, 30, rgba(COLORS.gold, 0.14));
      this.border(245, y0 + 80, 300, 30, rgba(COLORS.gold, 0.78));
      this.text(`NEW HIGH SCORE!   RANK ${info.place}`, 395, y0 + 95, mono(14), COLORS.gold, 'center');
    }
    this.text('FINAL SCORE', 395, y0 + 88 + b, mono(12), COLORS.dim, 'center');
    this.text(info.score.toLocaleString('en-US'), 395, y0 + 124 + b, mono(44), b ? COLORS.gold : COLORS.ink, 'center');
    const stats = [['LEVEL', info.level], ['ACCURACY', `${info.accuracy}%`], ['HITS / SHOTS', `${info.hits} / ${info.shots}`]];
    stats.forEach(([label, value], i) => {
      const x = [242, 395, 548][i];
      this.text(label, x, y0 + 168 + b, mono(12), COLORS.dim, 'center');
      this.text(String(value), x, y0 + 190 + b, mono(20), COLORS.ink, 'center');
    });
    const hint = info.ready ? 'SPACE / ENTER  PLAY AGAIN      ESC  MENU' : '';
    this.text(hint, 395, y0 + 250 + b, mono(12), COLORS.dim, 'center');
  }
}

G.Render = Object.freeze({ Renderer, Backdrop, loadTextures, COLORS, ENEMY_SPRITE, fonts: { mono, display } });
})();
