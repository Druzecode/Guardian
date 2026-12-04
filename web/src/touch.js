(function () {
'use strict';
// On-screen touch buttons for gameplay (optional for v1). Owns the button regions, the show/hide rule and the
// drawing. The buttons feed the game through Input's pointer source (their action names are Input actions), so
// the sim sees them exactly like the keyboard. Nothing here touches the DOM at load time: node can load it.
//
// INTEGRATION (for the owner of main.js; not wired yet)
//
//   const touch = new G.TouchControls();          // shown on touch-first devices, or after the first touch
//   touch.attach(canvas);                          // records pointerdown with pointerType 'touch'
//
//   // Gameplay buttons: give the regions to the input source. Call this when gameplay starts or stops, and
//   // when the screen changes (the regions are [] unless the buttons are shown AND gameplay is active):
//   touch.setActive(state === 'playing');
//   input.setPointerRegions(touch.regions());
//
//   // Menus and overlays: every pointerdown on the canvas also goes to the stack. Screens that have no hit
//   // regions (the game itself) return false, so this is safe to call during gameplay too:
//   canvas.addEventListener('pointerdown', (e) => { const p = toLogical(e.clientX, e.clientY); stack.tap(p.x, p.y); });
//
//   // Drawing: after the field, before the HUD and the overlays (so pause draws over the buttons):
//   touch.draw(ctx, ui, input.held());             // input.held() is a Set of the pressed actions
//
// Regions are in logical 790x570 coordinates (the same as the canvas transform). Pause sits just below the HUD
// band, clear of the accuracy readout. The buttons overlap the ship when it is near the edges. They are semi-transparent for that reason.
//
// NOT BUILT YET (notes for later):
//   - Landscape hint: on a touch device held in portrait, show "ROTATE TO LANDSCAPE" over the canvas while
//     matchMedia('(orientation: portrait)') matches. It needs a full-screen overlay drawn before the stack
//     (it is not a screen), and it should block the game while it shows.
//   - Hidden <input> for name entry: on touch, the soft keyboard only opens for a focused text field. Add a
//     visually hidden <input> in NameEntryScreen (see the MOBILE NOTE there). Focus it on enter() and feed its
//     `input` events into type(). Input.js already ignores game keys from INPUT/TEXTAREA targets.
const G = (globalThis.Guardian ??= {});

// Button regions (logical). Left and right bottom-left, fire bottom-right, pause top-right.
const REGIONS = Object.freeze([
  Object.freeze({ id: 'left', action: 'left', x: 20, y: 452, w: 120, h: 96 }),
  Object.freeze({ id: 'right', action: 'right', x: 150, y: 452, w: 120, h: 96 }),
  Object.freeze({ id: 'fire', action: 'fire', x: 590, y: 452, w: 180, h: 96 }),
  // Pause: top right, just below the 60 px HUD band, so it does not cover the HUD's accuracy readout. 44x44, the
  // usual minimum touch target.
  Object.freeze({ id: 'pause', action: 'pause', x: 738, y: 66, w: 44, h: 44 }),
]);

// Shown on touch-first devices, or once a touch has been seen. Never on a mouse-only desktop.
function shouldShow({ coarse = false, touched = false } = {}) {
  return coarse === true || touched === true;
}

// matchMedia('(pointer: coarse)'), or false when there is no matchMedia (node) or it throws.
function detectCoarse(query = (q) => globalThis.matchMedia?.(q)) {
  try {
    return query('(pointer: coarse)')?.matches === true;
  } catch {
    return false;
  }
}

class TouchControls {
  constructor({ coarse = detectCoarse(), touched = false } = {}) {
    this.coarse = coarse;
    this.touched = touched;
    this.active = false;
    this.detach = null;
  }

  get visible() {
    return shouldShow({ coarse: this.coarse, touched: this.touched });
  }

  noteTouch() {
    this.touched = true;
  }

  // True during gameplay. Menus pass false, so the buttons (and their regions) are off there.
  setActive(active) {
    this.active = active === true;
  }

  // The regions the input source should use right now: none unless the buttons are shown and gameplay is active.
  regions() {
    return this.visible && this.active ? REGIONS : [];
  }

  // The button under a logical point, or null.
  hitTest(x, y) {
    return this.regions().find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? null;
  }

  // Watches pointerdown on target for touch input. Returns the detach function.
  attach(target) {
    const listener = (e) => { if (e.pointerType === 'touch') this.noteTouch(); };
    target.addEventListener('pointerdown', listener);
    this.detach = () => target.removeEventListener('pointerdown', listener);
    return this.detach;
  }

  // pressed: a Set of the actions currently held (Input.held()). A pressed button fills brighter.
  draw(ctx, ui, pressed = new Set()) {
    if (!this.visible || !this.active) return;
    const { teal, glow, ink } = ui.colors;
    for (const r of REGIONS) {
      const down = pressed.has(r.action);
      ui.fill(r.x, r.y, r.w, r.h, down ? G.Ui.rgba(teal, 0.45) : 'rgba(6,10,26,0.3)');
      ui.border(r.x, r.y, r.w, r.h, down ? G.Ui.rgba(glow, 0.8) : G.Ui.rgba(teal, 0.6));
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      const color = down ? glow : ink;
      if (r.action === 'left' || r.action === 'right') {
        const dir = r.action === 'left' ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + dir * 14, cy);        // tip points the way the ship moves
        ctx.lineTo(cx - dir * 12, cy - 16);
        ctx.lineTo(cx - dir * 12, cy + 16);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
      } else if (r.action === 'fire') {
        ui.text('FIRE', cx, cy, ui.display(16), color, 'center');
      } else if (r.action === 'pause') {
        ui.fill(cx - 7, cy - 8, 4, 16, color);   // two bars, centred in the button
        ui.fill(cx + 3, cy - 8, 4, 16, color);
      }
    }
  }
}

G.TouchControls = TouchControls;
G.TouchRegions = REGIONS;
G.touchShouldShow = shouldShow;
G.detectCoarsePointer = detectCoarse;
})();
