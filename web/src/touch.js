(function () {
'use strict';
// On-screen touch controls for gameplay (docs/web/touch-design.md §1-§3, issue #22). Positions come from
// G.Layout (CSS px of the window): in the side columns or the bottom deck where the layout has room, else over the
// canvas corners. The controls are an Input source: held() feeds InputState {left, right, fire}, and presses are
// latched through input.press() so a quick tap cannot fall between sim steps. PAUSE arrives as the 'pause' action.
//
// Behaviour:
//   - Hit zones are larger than the drawn buttons (layout.controls[*].hit).
//   - A finger that slides from one zone into another switches action without lifting (◀ <-> ▶, also onto FIRE).
//     Sliding out of every zone releases. PAUSE only reacts to a press.
//   - Multi-touch: each pointer is tracked on its own (hold a direction and FIRE).
//   - Shown on a touch device (coarse pointer, or after a touch). A hardware key hides them until the next touch.
//   - Only during live gameplay (setActive). setDisabled(true) draws them dimmed (resume grace, ship respawning).
// Drawing is done by main.js in screen space (CSS px), on the same full-window canvas as the game.
const G = (globalThis.Guardian ??= {});

// matchMedia('(pointer: coarse)'), or false when there is no matchMedia (node) or it throws.
function detectCoarse(query = (q) => globalThis.matchMedia?.(q)) {
  try {
    return query('(pointer: coarse)')?.matches === true;
  } catch {
    return false;
  }
}

const STYLE = Object.freeze({
  radius: 14,
  idleFill: 'rgba(6,10,26,0.6)', idleBorder: 'rgba(18,163,163,0.65)',
  pressedFill: 'rgba(18,163,163,0.47)', pressedBorder: '#4FE8E0',
  ink: '#E8F4FF', glow: '#4FE8E0', dim: 'rgba(232,244,255,0.35)',
  overlayIdleAlpha: 0.35,
});
const ORDER = Object.freeze(['left', 'right', 'fire', 'pause']);

class TouchControls {
  constructor({ coarse = detectCoarse(), touched = false } = {}) {
    this.coarse = coarse;
    this.touched = touched;
    this.keyboardMode = false;   // a hardware key hides the controls until the next touch
    this.active = false;
    this.disabled = false;
    this.tutorial = false;
    this.layout = null;         // G.Layout result (kind, controls)
    this.pointers = new Map();   // pointerId -> action
    this.input = null;
    this.detachFn = null;
  }

  // A touch-capable device: decides the layout (and the rotate prompt). Stable, unlike `visible`.
  get touchDevice() { return this.coarse || this.touched; }

  // Drawn and hit-testable right now (before the active check).
  get visible() { return this.touchDevice && !this.keyboardMode && !!this.layout?.controls; }

  get enabled() { return this.visible && this.active; }

  // Takes presses: enabled, and not in tutorial mode (the first-run overlay shows the controls; a tap dismisses it).
  get interactive() { return this.enabled && !this.tutorial; }

  // First-run overlay (touch-design §6): draw every control glowing, with its label, and take no input.
  setTutorial(on) { this.tutorial = !!on; if (this.tutorial) this.releaseAll(); }

  noteTouch() { this.touched = true; this.keyboardMode = false; }
  noteKey() { if (this.keyboardMode) return; this.keyboardMode = true; this.releaseAll(); }

  setLayout(layout) { this.layout = layout; this.releaseAll(); }
  setActive(active) { if (this.active === !!active) return; this.active = !!active; if (!this.active) this.releaseAll(); }
  setDisabled(disabled) { this.disabled = !!disabled; }

  // The control whose hit zone contains (x, y) in CSS px, or null.
  zoneAt(x, y) {
    const cs = this.layout?.controls;
    if (!cs) return null;
    for (const id of ORDER) {
      const c = cs[id], r = c.hit;
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return c;
    }
    return null;
  }

  // --- Input source (Input merges held() from every source; reset() on blur) -------------------------------------

  held() {
    return this.interactive ? new Set([...this.pointers.values()].filter((a) => a !== 'pause')) : new Set();
  }

  reset() { this.pointers.clear(); }
  releaseAll() { this.pointers.clear(); }
  destroy() { this.detachFn?.(); }

  // --- pointer events -----------------------------------------------------------------------------------------------

  // target: the full-window canvas. input: G.Input (for press latching; this object is added to its sources).
  attach(target, input = null) {
    this.input = input;
    if (input && !input.sources.includes(this)) input.sources.push(this);
    const local = (e) => {
      const r = target.getBoundingClientRect?.() ?? { left: 0, top: 0 };
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e) => {
      if (e.pointerType === 'touch') this.noteTouch();
      if (!this.interactive) return;
      const p = local(e);
      const zone = this.zoneAt(p.x, p.y);
      if (!zone) return;
      e.preventDefault?.();
      e.guardianTouchControl = true;          // main.js: not a menu tap
      try { target.setPointerCapture?.(e.pointerId); } catch { /* synthetic events */ }
      this.pointers.set(e.pointerId, zone.action);
      this.input?.press(zone.action);
    };
    const move = (e) => {
      const cur = this.pointers.get(e.pointerId);
      if (cur === undefined || !this.interactive) return;
      const p = local(e);
      const zone = this.zoneAt(p.x, p.y);
      if (cur === 'pause') { if (zone?.action !== 'pause') this.pointers.delete(e.pointerId); return; }
      const next = zone && zone.slide ? zone.action : null;
      if (next === cur) return;
      if (next === null) { this.pointers.delete(e.pointerId); return; }
      this.pointers.set(e.pointerId, next);   // slid onto another control: switch without lifting
      this.input?.press(next);
    };
    const up = (e) => { this.pointers.delete(e.pointerId); };
    const listeners = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]];
    for (const [t, fn] of listeners) target.addEventListener(t, fn);
    this.detachFn = () => {
      for (const [t, fn] of listeners) target.removeEventListener?.(t, fn);
      const i = input?.sources.indexOf(this) ?? -1;
      if (i >= 0) input.sources.splice(i, 1);
    };
    return this.detachFn;
  }

  // --- drawing (ctx transform = CSS px) ------------------------------------------------------------------------------

  draw(ctx) {
    if (!this.enabled) return;
    const cs = this.layout.controls;
    const overlay = this.layout.kind === 'overlay';
    const pressed = new Set(this.pointers.values());
    for (const id of ORDER) {
      const c = cs[id];
      const state = this.tutorial ? 'pressed' : this.disabled ? 'disabled' : pressed.has(c.action) ? 'pressed' : 'idle';
      drawButton(ctx, c, state, overlay);
    }
    if (this.tutorial) drawTutorialLabels(ctx, cs);
  }
}

// Labels over the glowing controls in the first-run overlay (touch-design §6).
const TUTORIAL_LABELS = Object.freeze({ dir: ['HOLD TO MOVE', 'SLIDE TO SWITCH'], fire: ['HOLD TO FIRE'], pause: ['PAUSE'] });

function drawTutorialLabels(ctx, cs) {
  ctx.save();
  ctx.fillStyle = STYLE.glow;
  ctx.font = '12px "Share Tech Mono", monospace';
  ctx.textBaseline = 'bottom';
  const lines = (lines, x, y, align) => {
    ctx.textAlign = align;
    lines.forEach((s, i) => ctx.fillText(s, x, y - (lines.length - 1 - i) * 15));
  };
  const l = cs.left.visual, r = cs.right.visual, f = cs.fire.visual, p = cs.pause.visual;
  const dirX = (Math.min(l.x, r.x) + Math.max(l.x + l.w, r.x + r.w)) / 2;
  lines(TUTORIAL_LABELS.dir, dirX, Math.min(l.y, r.y) - 8, 'center');
  lines(TUTORIAL_LABELS.fire, f.x + f.w / 2, f.y - 8, 'center');
  ctx.textBaseline = 'top';
  lines(TUTORIAL_LABELS.pause, p.x + p.w / 2, p.y + p.h + 6, 'center');
  ctx.restore();
}

function roundRect(ctx, r, radius) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(r.x, r.y, r.w, r.h, radius);
  else ctx.rect(r.x, r.y, r.w, r.h);
}

// One button in its state (touch-design §3): idle, pressed (scale 0.96, glow) or disabled (dimmed).
function drawButton(ctx, c, state, overlay) {
  const r = c.visual;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  ctx.save();
  ctx.globalAlpha = overlay && state !== 'pressed' ? STYLE.overlayIdleAlpha : state === 'disabled' ? 0.5 : 1;
  if (state === 'pressed') {
    ctx.translate(cx, cy); ctx.scale(0.96, 0.96); ctx.translate(-cx, -cy);
    ctx.shadowColor = STYLE.glow; ctx.shadowBlur = 9;
  }
  const radius = Math.min(STYLE.radius, r.w / 2, r.h / 2);
  roundRect(ctx, r, radius);
  ctx.fillStyle = state === 'pressed' ? STYLE.pressedFill : STYLE.idleFill;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = state === 'pressed' ? STYLE.pressedBorder : state === 'disabled' ? 'rgba(18,163,163,0.2)' : STYLE.idleBorder;
  ctx.stroke();
  if (state === 'idle') {   // faint top sheen
    ctx.save(); roundRect(ctx, r, radius); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(r.x, r.y, r.w, r.h * 0.35);
    ctx.restore();
  }
  const ink = state === 'pressed' ? STYLE.glow : state === 'disabled' ? STYLE.dim : STYLE.ink;
  ctx.fillStyle = ink;
  if (c.action === 'left' || c.action === 'right') {
    const dir = c.action === 'left' ? -1 : 1;
    const s = Math.min(r.w, r.h) * 0.24;
    ctx.beginPath();
    ctx.moveTo(cx + dir * s, cy);             // tip points the way the ship moves
    ctx.lineTo(cx - dir * s * 0.85, cy - s * 1.15);
    ctx.lineTo(cx - dir * s * 0.85, cy + s * 1.15);
    ctx.closePath();
    ctx.fill();
  } else if (c.action === 'fire') {
    ctx.font = `700 ${r.h >= 110 ? 20 : 17}px "Orbitron", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('FIRE', cx, cy);
  } else {
    const bh = r.h * 0.36, bw = Math.max(4, r.w * 0.09);
    ctx.fillRect(cx - bw * 1.6, cy - bh / 2, bw, bh);
    ctx.fillRect(cx + bw * 0.6, cy - bh / 2, bw, bh);
  }
  ctx.restore();
}

// Rotate prompt (touch-design §2): opaque, over everything, in CSS px. time in seconds animates the phone glyph
// (static with reduce effects). paused: a game was running, so show the GAME PAUSED chip.
function drawRotatePrompt(ctx, width, height, { time = 0, paused = false, reduce = false } = {}) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, '#0B1330'); g.addColorStop(1, '#05070F');
  ctx.fillStyle = g; ctx.fillRect(0, 0, width, height);
  const cx = width / 2, cy = height * 0.42;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = STYLE.ink;
  ctx.font = '700 30px "Orbitron", "Segoe UI", sans-serif';
  ctx.fillText('GUARDIAN', cx, height * 0.16);
  // Phone glyph turning from portrait to landscape (0 -> 90 degrees), holding at each end.
  const phase = reduce ? 1 : Math.min(1, Math.max(0, (Math.sin(time * Math.PI * 0.8) + 1) / 2 * 1.4 - 0.2));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-phase * Math.PI / 2);
  ctx.lineWidth = 3; ctx.strokeStyle = STYLE.glow;
  roundRect(ctx, { x: -32, y: -56, w: 64, h: 112 }, 10); ctx.stroke();
  ctx.fillStyle = 'rgba(79,232,224,0.15)'; ctx.fillRect(-24, -44, 48, 88);
  ctx.restore();
  ctx.fillStyle = STYLE.ink;
  ctx.font = '700 20px "Orbitron", "Segoe UI", sans-serif';
  ctx.fillText('ROTATE TO LANDSCAPE', cx, height * 0.66);
  ctx.fillStyle = 'rgba(127,147,181,1)';
  ctx.font = '14px "Share Tech Mono", monospace';
  ctx.fillText('Guardian is played with the device sideways.', cx, height * 0.66 + 30);
  if (paused) {
    const w = 150, h = 30, x = cx - w / 2, y = height * 0.66 + 58;
    ctx.fillStyle = 'rgba(255,228,92,0.14)'; ctx.strokeStyle = 'rgba(255,228,92,0.78)'; ctx.lineWidth = 1;
    roundRect(ctx, { x, y, w, h }, 15); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFE45C'; ctx.font = '13px "Share Tech Mono", monospace';
    ctx.fillText('GAME PAUSED', cx, y + h / 2);
  }
  ctx.restore();
}

// A menu chip in screen space (title SOUND / FULLSCREEN, touch-design §6). on: the value lights up; pressed: the
// pressed style while a finger is on it.
function drawChip(ctx, r, label, { on = false, pressed = false } = {}) {
  ctx.save();
  roundRect(ctx, r, 8);
  ctx.fillStyle = pressed ? STYLE.pressedFill : STYLE.idleFill;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = pressed ? STYLE.pressedBorder : STYLE.idleBorder;
  ctx.stroke();
  ctx.font = '13px "Share Tech Mono", monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = on ? STYLE.glow : STYLE.dim;
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
  ctx.restore();
}

G.TouchControls = TouchControls;
G.drawTouchChip = drawChip;
G.detectCoarsePointer = detectCoarse;
G.drawRotatePrompt = drawRotatePrompt;
})();
