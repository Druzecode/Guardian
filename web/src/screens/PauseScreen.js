(function () {
'use strict';
// Port of Guardian.Game/Screens/PauseScreen.cs (ui-spec 5). An overlay over the frozen game: RESUME, then the settings
// rows (ToggleRows.js: BUTTON SIDE on touch, REDUCE EFFECTS, SOUND, FULLSCREEN where supported), then QUIT TO MENU
// (issue #21: ends the run as if the last life was lost). P or Esc resumes. The game owns the pause timing and the run,
// so the callbacks do the work: onResume starts the 500 ms grace; onQuit(app) runs after the pause has closed and ends
// the run (game-over screen, then name entry for a top-5 score). The settings rows change at once and keep the pause open.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const CENTER_X = 395;
const PLAYFIELD_MID_Y = 315;     // the playfield is y 60-570
const PAD = 24, TITLE_H = 40, TITLE_GAP = 20, HINT_GAP = 12, HINT_H = 14;
// Touch rows are big enough for thumbs; the keyboard rows are smaller. panelW = rowW + 2 * 24 on the keyboard.
const TOUCH = Object.freeze({ rowW: 440, rowH: 48, gap: 8, panelW: 500 });
const KEYBOARD = Object.freeze({ rowW: 360, rowH: 34, gap: 6, panelW: 408 });

class PauseScreen {
  constructor(app, { onResume = () => {}, onQuit = () => {} } = {}) {
    this.app = app;
    this.onResume = onResume;
    this.onQuit = onQuit;
    this.selected = 'resume';
    this.nudge = 0;
  }

  get isOverlay() { return true; }

  get hasBack() { return true; }

  // BACK chip resumes, as Esc does.
  onBack(app) {
    this.resume(app);
  }

  // All the rows on this device, in order.
  get rows() {
    return ['resume', ...G.ToggleRows.rows(this.app), 'quit'];
  }

  label(id) {
    switch (id) {
      case 'resume': return ['RESUME'];
      case 'quit': return ['QUIT TO MENU'];
      default: return G.ToggleRows.label(this.app, id);
    }
  }

  // Up/Down move the selection through the rows, wrapping.
  move(delta) {
    const rows = this.rows;
    const i = rows.indexOf(this.selected);
    this.selected = rows[(i + delta + rows.length) % rows.length];
    this.nudge = 0.1;
  }

  // Enter, or a click or tap on a row: resume, quit, or change a settings row (the pause stays open).
  activate(id, app) {
    switch (id) {
      case 'resume': this.resume(app); break;
      case 'quit': this.quit(app); break;
      default: G.ToggleRows.toggle(this.app, id);
    }
  }

  update(dtMs, actions, app) {
    const dt = dtMs / 1000;   // API is milliseconds; these timers work in seconds
    this.nudge = Math.max(0, this.nudge - dt);
    if (actions.pause || actions.back) {
      this.resume(app);
      return;
    }
    if (actions.up) this.move(-1);
    if (actions.down) this.move(1);
    const isSetting = this.selected !== 'resume' && this.selected !== 'quit';
    const flipping = isSetting && (actions.left || actions.right);
    if (actions.confirm || flipping) this.activate(this.selected, app);
  }

  resume(app) {
    app.nav.pop();
    this.onResume();
  }

  quit(app) {
    app.nav.pop();
    this.onQuit(app);
  }

  get touch() { return this.app.lastInput === 'touch'; }

  get metrics() { return this.touch ? TOUCH : KEYBOARD; }

  // The panel: padding, title, a gap, the rows, then (keyboard only) the hint. Centred on the playfield.
  get panelH() {
    const m = this.metrics, n = this.rows.length;
    const rowsH = n * m.rowH + (n - 1) * m.gap;
    const hint = this.touch ? 0 : HINT_GAP + HINT_H;
    return PAD + TITLE_H + TITLE_GAP + rowsH + hint + PAD;
  }

  get panelTop() { return Math.round(PLAYFIELD_MID_Y - this.panelH / 2); }

  get panelBottom() { return this.panelTop + this.panelH; }

  // Centre y of row i.
  rowY(i) {
    const m = this.metrics;
    return this.panelTop + PAD + TITLE_H + TITLE_GAP + i * (m.rowH + m.gap) + m.rowH / 2;
  }

  hitRegions() {
    const m = this.metrics;
    return this.rows.map((id, i) => ({ id, x: CENTER_X - m.rowW / 2, y: this.rowY(i) - m.rowH / 2, w: m.rowW, h: m.rowH }));
  }

  tap(id, app) {
    this.selected = id;
    this.activate(id, app);
  }

  draw(ctx, ui) {
    const { ink, dim } = ui.colors;
    const m = this.metrics;
    ui.fill(0, 0, G.GameConfig.screenWidth, G.GameConfig.screenHeight, 'rgba(0,0,0,0.5)');   // 50% over the frozen game
    ui.panel(CENTER_X - m.panelW / 2, this.panelTop, m.panelW, this.panelH);
    ui.text('PAUSED', CENTER_X, this.panelTop + PAD + TITLE_H / 2, ui.display(32), ink, 'center');
    this.rows.forEach((id, i) => {
      const y = this.rowY(i);
      // A pressed row takes the selected style (touch-design §4).
      const active = this.selected === id || this.pressedRegion === id;
      const x = CENTER_X - m.rowW / 2;
      if (id === 'resume' || id === 'quit') {
        ui.menuRow(this.label(id)[0], CENTER_X, y, m.rowW, active,
          { h: m.rowH, outlined: this.touch, nudge: this.selected === id ? G.Ui.nudgeOffset(this.nudge) : 0 });
      } else {
        G.ToggleRows.drawRow(ui, x, y - m.rowH / 2, m.rowW, m.rowH, this.label(id), active,
          { outlined: this.touch, labelPx: 18 });
      }
    });
    if (!this.touch) {
      const lastBottom = this.rowY(this.rows.length - 1) + m.rowH / 2;
      ui.text('P / ESC  RESUME', CENTER_X, lastBottom + HINT_GAP + HINT_H / 2, ui.mono(12), dim, 'center');
    }
  }
}

G.Screens.PauseScreen = PauseScreen;
})();
