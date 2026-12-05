(function () {
'use strict';
// Port of Guardian.Game/Screens/PauseScreen.cs (ui-spec 5). An overlay over the frozen game: RESUME, then the settings
// rows (ToggleRows.js: BUTTON SIDE on touch, REDUCE EFFECTS, SOUND, FULLSCREEN where supported), then QUIT TO MENU
// (which records no score). P or Esc resumes. The game owns the pause timing, so the callbacks do the work: onResume
// starts the 500 ms grace, onQuit ends the game without recording a score. The settings rows change at once and keep
// the pause open.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const ROW_X = 275, ROW_W = 240, PANEL_TOP = 164, TITLE_Y = 206, FIRST_ROW_Y = 248;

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
    app.nav.returnToTitle();
    this.onQuit();
  }

  get touch() { return this.app.lastInput === 'touch'; }

  // Row centres, top to bottom: 48 px rows on a 54 px pitch on touch (touch-design §4), 34 px rows on a 40 px pitch
  // with the keyboard. Six rows (a touch device with fullscreen) still fit the 570 px canvas.
  rowY(i) { return FIRST_ROW_Y + (this.touch ? 54 : 40) * i; }

  get rowH() { return this.touch ? 48 : 34; }

  // The panel ends just below the last row (and the keyboard hint).
  get panelBottom() { return this.rowY(this.rows.length - 1) + (this.touch ? 32 : 48); }

  hitRegions() {
    const h = this.rowH;
    return this.rows.map((id, i) => ({ id, x: ROW_X, y: this.rowY(i) - h / 2, w: ROW_W, h }));
  }

  tap(id, app) {
    this.selected = id;
    this.activate(id, app);
  }

  draw(ctx, ui) {
    const { ink, dim } = ui.colors;
    const h = this.rowH;
    ui.fill(0, 0, G.GameConfig.screenWidth, G.GameConfig.screenHeight, 'rgba(0,0,0,0.5)');   // 50% over the frozen game
    ui.panel(235, PANEL_TOP, 320, this.panelBottom - PANEL_TOP);
    ui.text('PAUSED', 395, TITLE_Y, ui.display(32), ink, 'center');
    this.rows.forEach((id, i) => {
      const y = this.rowY(i);
      // A pressed row takes the selected style (touch-design §4).
      const active = this.selected === id || this.pressedRegion === id;
      if (id === 'resume' || id === 'quit') {
        const row = this.touch ? { h: 48, outlined: true } : {};
        ui.menuRow(this.label(id)[0], 395, y, ROW_W, active,
          { ...row, nudge: this.selected === id ? G.Ui.nudgeOffset(this.nudge) : 0 });
      } else {
        G.ToggleRows.drawRow(ui, ROW_X, y - h / 2, ROW_W, h, this.label(id), active,
          { outlined: this.touch, font: ui.display(18) });
      }
    });
    if (!this.touch) ui.text('P / ESC  RESUME', 395, this.rowY(this.rows.length - 1) + 30, ui.mono(12), dim, 'center');
  }
}

G.Screens.PauseScreen = PauseScreen;
})();
