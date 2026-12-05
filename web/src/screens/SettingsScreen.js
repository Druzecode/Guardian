(function () {
'use strict';
// SETTINGS (touch-design §4, §7). Rows, each a toggle:
//   BUTTON SIDE     NORMAL / SWAPPED (FIRE on the left)   touch devices only (app.touchDevice)
//   REDUCE EFFECTS  ON / OFF                              always
//   SOUND           ON / OFF                              always (Settings.muted)
//   FULLSCREEN      ON / OFF                              only where the browser supports it (app.fullscreen)
// Keyboard: Up/Down select, Enter or Left/Right toggles, Esc back. Touch: a row toggles on lift; BACK chip.
// The app supplies the side effects: applyReduceEffects(), applyAudio(), applyLayout(), fullscreen { supported,
// active, toggle() }. All optional, so the screen also works in tests with a bare app.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const ROW_X = 215, ROW_W = 360, ROW_H = 48, PITCH = 58;

class SettingsScreen {
  constructor(app) {
    this.app = app;
    this.selected = 0;
    this.pressedRegion = null;   // set by ScreenStack while a finger is on a row
  }

  get isOverlay() { return false; }

  get hasBack() { return true; }

  // The rows shown on this device, in order.
  get rows() {
    const out = [];
    if (this.app.touchDevice) out.push('swap');
    out.push('reduce', 'sound');
    if (this.app.fullscreen?.supported) out.push('fullscreen');
    return out;
  }

  // The value shown and toggled: the stored choice, else the effective value (the system's motion preference).
  get reduceEffects() {
    return this.app.settings?.reduceEffects ?? this.app.reduceEffects === true;
  }

  label(id) {
    const s = this.app.settings ?? {};
    switch (id) {
      case 'swap': return ['BUTTON SIDE', s.touchSwap ? 'SWAPPED' : 'NORMAL', !!s.touchSwap];
      case 'reduce': return ['REDUCE EFFECTS', this.reduceEffects ? 'ON' : 'OFF', this.reduceEffects];
      case 'sound': return ['SOUND', s.muted ? 'OFF' : 'ON', !s.muted];
      case 'fullscreen': { const on = !!this.app.fullscreen?.active; return ['FULLSCREEN', on ? 'ON' : 'OFF', on]; }
      default: return [id, '', false];
    }
  }

  toggle(id) {
    const app = this.app, s = app.settings;
    switch (id) {
      case 'swap': s?.setFlag?.('touchSwap', !s.touchSwap); app.applyLayout?.(); break;
      case 'reduce': s?.setReduceEffects?.(!this.reduceEffects); app.applyReduceEffects?.(); break;
      case 'sound': s?.setFlag?.('muted', !s.muted); app.applyAudio?.(); break;
      case 'fullscreen': app.fullscreen?.toggle?.(); break;
    }
  }

  update(dtMs, actions, app) {
    app.backdrop?.update(dtMs / 1000);
    const n = this.rows.length;
    if (actions.down) this.selected = (this.selected + 1) % n;
    if (actions.up) this.selected = (this.selected + n - 1) % n;
    this.selected = Math.min(this.selected, n - 1);
    if (actions.confirm || actions.left || actions.right) this.toggle(this.rows[this.selected]);
    if (actions.back) app.nav.pop();
  }

  // Panel geometry: centred on y 285, one 58 px pitch per row. Rows start at rowTop(); the whole pitch is the target.
  get panelH() { return 120 + PITCH * this.rows.length; }
  get panelTop() { return Math.round(285 - this.panelH / 2); }
  rowTop(i) { return this.panelTop + 76 + PITCH * i; }

  hitRegions() {
    return this.rows.map((id, i) => ({ id, x: ROW_X, y: this.rowTop(i) - (PITCH - ROW_H) / 2, w: ROW_W, h: PITCH }));
  }

  tap(id) {
    const i = this.rows.indexOf(id);
    if (i < 0) return;
    this.selected = i;
    this.toggle(id);
  }

  draw(ctx, ui) {
    const { ink, dim, glow, teal } = ui.colors;
    const mono12 = ui.mono(12), mono14 = ui.mono(14);
    const touch = this.app.lastInput === 'touch';
    const rows = this.rows;
    const panelH = this.panelH, top = this.panelTop;

    ui.menuBackdrop(this.app.backdrop);
    ui.panel(195, top, 400, panelH);
    ui.text('SETTINGS', 395, top + 34, ui.display(24), ink, 'center');
    ui.rule(215, 575, top + 56, G.Ui.rgba(teal, 0.35));

    rows.forEach((id, i) => {
      const y = this.rowTop(i);
      const active = i === this.selected || id === this.pressedRegion;
      const [name, value, on] = this.label(id);
      ui.fill(ROW_X, y, ROW_W, ROW_H, active ? G.Ui.rgba(teal, 0.25) : 'rgba(6,10,26,0.6)');
      ui.border(ROW_X, y, ROW_W, ROW_H, active ? G.Ui.rgba(glow, 0.8) : G.Ui.rgba(teal, 0.43));
      ui.text(name, ROW_X + 16, y + ROW_H / 2, ui.display(14), active ? ink : dim);
      ui.text(value, ROW_X + ROW_W - 16, y + ROW_H / 2, mono14, on ? glow : dim, 'right');
    });
    if (!touch) ui.text('UP / DOWN  SELECT    ENTER  TOGGLE    ESC  BACK', 395, top + panelH - 20, mono12, dim, 'center');
  }
}

G.Screens.SettingsScreen = SettingsScreen;
})();
