(function () {
'use strict';
// Screen layout for touch support (docs/web/touch-design.md §2, issue #22). Decides where the 790x570 game canvas
// goes and where the touch controls go, all in CSS px of the window:
//   'columns'  canvas centred, controls in the side columns (phones in landscape, iPad landscape)
//   'deck'     canvas full width at the top, controls in a 220 px deck below (tablets in portrait)
//   'overlay'  fallback: controls over the bottom corners of the canvas (odd aspect ratios, split screen)
//   'rotate'   portrait phone: the whole UI is replaced by a "rotate to landscape" prompt
//   'plain'    no touch device: today's centred letterbox, no controls
// G.Layout.compute() is pure (node-testable). G.LayoutWatcher measures the window and recomputes on change.
// Other parts read layout.columns (e.g. the BACK chip and the name-entry overlay) and layout.canvas.
const G = (globalThis.Guardian ??= {});

const W0 = 790, H0 = 570;                 // logical canvas (GameConfig.screenWidth/Height)
const GUTTER = 12;                        // nothing interactive this close to the left/right edge (Safari edge swipe)
const GAP = 8;                            // between ◀ and ▶
const INNER = 4;                          // space between the controls and the canvas
const MAX_SCALE_COST = 0.25;              // columns may shrink the canvas by at most 25%
const DECK_H = 220;
const ROTATE_BELOW = 0.75;                // portrait coarse device with a fit scale below this: rotate prompt
const DECK_FROM = 0.9;                    // portrait with a fit scale at least this: deck

// Button sizes (CSS px). Tablets try the large set first and fall back to the narrow one if the columns can't fit it.
const SIZES = Object.freeze({
  phone: [{ dir: { w: 64, h: 96 }, fire: { w: 128, h: 96 }, pause: 48 }],
  tablet: [
    { dir: { w: 112, h: 112 }, fire: { w: 200, h: 112 }, pause: 56 },
    { dir: { w: 64, h: 112 }, fire: { w: 128, h: 112 }, pause: 56 },
  ],
});

const rect = (x, y, w, h) => ({ x, y, w, h });
const inflate = (r, d) => rect(r.x - d, r.y - d, r.w + 2 * d, r.h + 2 * d);
const fitScale = (w, h) => Math.min(w / W0, h / H0);
const columnNeed = (s) => Math.max(GUTTER + 2 * s.dir.w + GAP + INNER, GUTTER + s.fire.w + INNER);

// params: { width, height, insets: {top,right,bottom,left}, touchDevice, swap }
//   touchDevice: a coarse pointer or a touch has been seen (decides rotate and whether controls exist at all)
//   swap: left-handed, FIRE on the left and ◀ ▶ on the right
function compute({ width, height, insets = {}, touchDevice = false, swap = false } = {}) {
  const ins = { top: insets.top ?? 0, right: insets.right ?? 0, bottom: insets.bottom ?? 0, left: insets.left ?? 0 };
  const portrait = height > width;
  const tablet = Math.min(width, height) >= 600;
  const fit = fitScale(width, height);
  const base = { width, height, insets: ins, tablet, columns: null, deck: null, controls: null, chips: null };
  const centred = (s, areaY = 0, areaH = height) =>
    ({ x: (width - W0 * s) / 2, y: areaY + (areaH - H0 * s) / 2, w: W0 * s, h: H0 * s, scale: s });

  if (touchDevice && portrait && fit < ROTATE_BELOW) return { ...base, kind: 'rotate', canvas: centred(fit) };
  if (!touchDevice) return { ...base, kind: 'plain', canvas: centred(fit) };

  // Deck: tablets in portrait. Canvas full width, centred in the space above the deck.
  if (portrait && fit >= DECK_FROM) {
    const deckH = DECK_H + ins.bottom;
    const aboveH = height - deckH - ins.top;
    const s = Math.min(width / W0, aboveH / H0);
    const canvas = centred(s, ins.top, aboveH);
    const deck = rect(0, height - deckH, width, deckH);
    return { ...base, kind: 'deck', canvas, deck, controls: deckControls(canvas, deck, ins, SIZES.tablet[0], swap),
      chips: chips(canvas, null, ins, width) };
  }

  // Columns: at the fit scale if the leftover already holds the controls, else shrink the canvas by up to 25%.
  for (const s of tablet ? SIZES.tablet : SIZES.phone) {
    const need = columnNeed(s);
    const scale = Math.min(fit, (width - 2 * need) / W0, height / H0);
    if (scale >= fit * (1 - MAX_SCALE_COST) && scale > 0) {
      const canvas = centred(scale);
      const columns = { left: rect(0, 0, canvas.x, height), right: rect(canvas.x + canvas.w, 0, width - canvas.x - canvas.w, height) };
      return { ...base, kind: 'columns', canvas, columns, controls: columnControls(canvas, columns, ins, s, swap),
        chips: chips(canvas, columns, ins, width) };
    }
  }

  // Overlay fallback: controls over the canvas's bottom corners.
  const canvas = centred(fit);
  return { ...base, kind: 'overlay', canvas, controls: overlayControls(canvas, ins, SIZES[tablet ? 'tablet' : 'phone'][0], swap),
    chips: chips(canvas, null, ins, width) };
}

// Menu chips (touch-design §4, §6), CSS px: BACK (116x44) top-left, SOUND and FULLSCREEN (116x44, 8 apart) top-right.
// In the side columns when they are wide enough, else in the canvas's top corners.
const CHIP = Object.freeze({ w: 116, h: 44, gap: 8 });
function chips(canvas, columns, ins, width) {
  const roomy = columns && columns.left.w >= CHIP.w + GUTTER + INNER && columns.right.w >= CHIP.w + GUTTER + INNER;
  const top = roomy ? Math.max(12, ins.top + 12) : canvas.y + 12;
  const leftX = roomy ? Math.max(GUTTER, ins.left + GUTTER) : canvas.x + 12;
  const rightX = roomy ? width - Math.max(GUTTER, ins.right + GUTTER) - CHIP.w : canvas.x + canvas.w - 12 - CHIP.w;
  return {
    back: rect(leftX, top, CHIP.w, CHIP.h),
    sound: rect(rightX, top, CHIP.w, CHIP.h),
    fullscreen: rect(rightX, top + CHIP.h + CHIP.gap, CHIP.w, CHIP.h),
  };
}

// CSS px rect -> logical (790x570) rect, through the layout's canvas placement.
function toLogicalRect(layout, r) {
  const c = layout.canvas;
  return rect((r.x - c.x) / c.scale, (r.y - c.y) / c.scale, r.w / c.scale, r.h / c.scale);
}

// ◀ ▶ block against one outer edge and FIRE against the other (mirrored when swapped), bottoms aligned.
function placeBottomPair({ width, outerLeft, outerRight, bottom, s, swap }) {
  // ◀ ▶ block on one side, FIRE on the other.
  const dirBlockW = 2 * s.dir.w + GAP;
  const dirX = swap ? outerRight - dirBlockW : outerLeft;
  const fireX = swap ? outerLeft : outerRight - s.fire.w;
  const left = rect(dirX, bottom - s.dir.h, s.dir.w, s.dir.h);
  const right = rect(dirX + s.dir.w + GAP, bottom - s.dir.h, s.dir.w, s.dir.h);
  const fire = rect(fireX, bottom - s.fire.h, s.fire.w, s.fire.h);
  return { left, right, fire, width };
}

function columnControls(canvas, columns, ins, s, swap) {
  const width = columns.right.x + columns.right.w;
  const bottom = columns.left.h - Math.max(32, ins.bottom + 12);
  const v = placeBottomPair({ width, outerLeft: GUTTER, outerRight: width - GUTTER, bottom, s, swap });
  const pause = rect(width - GUTTER - s.pause, Math.max(12, ins.top + 12), s.pause, s.pause);
  // Hit zones: the lower part of each column. The ◀ ▶ column splits halfway between the two buttons.
  const zoneTop = Math.max(pause.y + pause.h + 12, Math.min(v.left.y, v.fire.y) - 0.75 * s.dir.h);
  const dirCol = swap ? columns.right : columns.left;
  const fireCol = swap ? columns.left : columns.right;
  const split = (v.left.x + v.left.w + v.right.x) / 2;
  const zoneH = columns.left.h - zoneTop;
  const hitLeft = rect(dirCol.x, zoneTop, split - dirCol.x, zoneH);
  const hitRight = rect(split, zoneTop, dirCol.x + dirCol.w - split, zoneH);
  return controls(v, pause, hitLeft, hitRight, rect(fireCol.x, zoneTop, fireCol.w, zoneH), inflate(pause, 10));
}

function deckControls(canvas, deck, ins, s, swap) {
  const margin = 16;
  const bottom = deck.y + deck.h - Math.max(margin, ins.bottom + 12);
  const v = placeBottomPair({ width: deck.w, outerLeft: margin + ins.left, outerRight: deck.w - margin - ins.right, bottom, s, swap });
  // PAUSE above the canvas's top-right corner when there is room, else in the deck's top-right corner.
  const pause = canvas.y - ins.top >= s.pause + 16
    ? rect(deck.w - margin - ins.right - s.pause, canvas.y - s.pause - 8, s.pause, s.pause)
    : rect(deck.w - margin - ins.right - s.pause, deck.y + 8, s.pause, s.pause);
  // Hit zones: the full deck height (below PAUSE if it sits in the deck), split at the midpoints between the buttons.
  const zoneY = pause.y >= deck.y ? pause.y + pause.h + 4 : deck.y;
  const [hitLeft, hitRight, hitFire] = bands([v.left, v.right, v.fire], 0, deck.w, zoneY, deck.y + deck.h - zoneY);
  return controls(v, pause, hitLeft, hitRight, hitFire, inflate(pause, 10));
}

function overlayControls(canvas, ins, s, swap) {
  const margin = 12;
  const bottom = canvas.y + canvas.h - Math.max(margin, ins.bottom + 8);
  const v = placeBottomPair({ width: canvas.w, outerLeft: canvas.x + margin, outerRight: canvas.x + canvas.w - margin, bottom, s, swap });
  const hud = 60 * canvas.scale;          // below the HUD band
  const pause = rect(canvas.x + canvas.w - margin - s.pause, canvas.y + hud + 8, s.pause, s.pause);
  const clip = (r) => {
    const x = Math.max(r.x, canvas.x), y = Math.max(r.y, canvas.y);
    return rect(x, y, Math.min(r.x + r.w, canvas.x + canvas.w) - x, Math.min(r.y + r.h, canvas.y + canvas.h) - y);
  };
  const split = (v.left.x + v.left.w + v.right.x) / 2;
  const hitLeft = clip(rect(v.left.x - 16, v.left.y - 16, split - (v.left.x - 16), v.left.h + 32));
  const hitRight = clip(rect(split, v.right.y - 16, v.right.x + v.right.w + 16 - split, v.right.h + 32));
  return controls(v, pause, hitLeft, hitRight, clip(inflate(v.fire, 16)), clip(inflate(pause, 10)));
}

// Splits [x0, x1) into one band per rect (in the given order of the rects), cut at the midpoints between
// neighbouring rects sorted by x. Returns the bands in the same order as the input.
function bands(rects, x0, x1, y, h) {
  const order = rects.map((r, i) => ({ r, i })).sort((p, q) => p.r.x - q.r.x);
  const out = [];
  order.forEach(({ r, i }, k) => {
    const lo = k === 0 ? x0 : (order[k - 1].r.x + order[k - 1].r.w + r.x) / 2;
    const hi = k === order.length - 1 ? x1 : (r.x + r.w + order[k + 1].r.x) / 2;
    out[i] = rect(lo, y, hi - lo, h);
  });
  return out;
}

function controls(v, pause, hitLeft, hitRight, hitFire, hitPause) {
  return {
    left: { action: 'left', visual: v.left, hit: hitLeft, slide: true },
    right: { action: 'right', visual: v.right, hit: hitRight, slide: true },
    fire: { action: 'fire', visual: v.fire, hit: hitFire, slide: true },
    pause: { action: 'pause', visual: pause, hit: hitPause, slide: false },
  };
}

G.Layout = Object.freeze({ compute, toLogicalRect, SIZES, GUTTER, DECK_H, CHIP });

// Browser side: measures the window and the safe-area insets, recomputes on resize / orientationchange /
// visualViewport resize, and calls onChange(layout). hold(true) freezes the layout (the name-entry overlay uses it
// while the soft keyboard is open, so the canvas does not jump). Nothing runs at load time.
class LayoutWatcher {
  // opts: { win, doc, touchDevice: () => bool, swap: () => bool, insetsOverride: {top,right,bottom,left}|null, onChange }
  constructor({ win = globalThis, doc = globalThis.document, touchDevice = () => false, swap = () => false,
    insetsOverride = null, onChange = () => {} } = {}) {
    Object.assign(this, { win, doc, touchDevice, swap, insetsOverride, onChange });
    this.held = false;
    this.current = null;
    this.probe = null;
    const update = () => this.update();
    win.addEventListener?.('resize', update);
    win.addEventListener?.('orientationchange', update);
    win.visualViewport?.addEventListener?.('resize', update);
    this.update();
  }

  hold(flag) {
    this.held = !!flag;
    if (!this.held) this.update();
  }

  // Safe-area insets: CSS env() can only be read through a styled element.
  insets() {
    if (this.insetsOverride) return this.insetsOverride;
    if (!this.doc?.body) return { top: 0, right: 0, bottom: 0, left: 0 };
    if (!this.probe) {
      this.probe = this.doc.createElement('div');
      this.probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
        'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      this.doc.body.appendChild(this.probe);
    }
    const cs = this.win.getComputedStyle(this.probe);
    const px = (v) => parseFloat(v) || 0;
    return { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
  }

  update() {
    if (this.held && this.current) return this.current;
    const next = compute({ width: this.win.innerWidth, height: this.win.innerHeight, insets: this.insets(),
      touchDevice: this.touchDevice(), swap: this.swap() });
    const changed = JSON.stringify(next) !== JSON.stringify(this.current);
    this.current = next;
    if (changed) this.onChange(next);
    return next;
  }
}

G.LayoutWatcher = LayoutWatcher;
})();
