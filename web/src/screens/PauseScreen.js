(function () {
'use strict';
// Port of Guardian.Game/Screens/PauseScreen.cs (ui-spec 5). An overlay over the frozen game: RESUME, or QUIT TO
// MENU (which records no score). P or Esc resumes. The game owns the pause timing, so the callbacks do the work:
// onResume starts the 500 ms grace, onQuit ends the game without recording a score.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const RESUME = 0, QUIT = 1;
const TOUCH_ROW_H = 48;

class PauseScreen {
  constructor(app, { onResume = () => {}, onQuit = () => {} } = {}) {
    this.app = app;
    this.onResume = onResume;
    this.onQuit = onQuit;
    this.selected = RESUME;
    this.nudge = 0;
  }

  get isOverlay() { return true; }

  get hasBack() { return true; }

  // BACK chip resumes, as Esc does.
  onBack(app) {
    this.resume(app);
  }

  toggle() {
    this.selected = this.selected === RESUME ? QUIT : RESUME;
    this.nudge = 0.1;
  }

  update(dtMs, actions, app) {
    const dt = dtMs / 1000;   // API is milliseconds; these timers work in seconds
    this.nudge = Math.max(0, this.nudge - dt);
    if (actions.pause || actions.back) {
      this.resume(app);
      return;
    }
    if (actions.up || actions.down) this.toggle();
    if (actions.confirm) {
      if (this.selected === RESUME) this.resume(app);
      else this.quit(app);
    }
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

  // Row centres: 292/332 with 34 px rows (keyboard, as before), or 290/348 with 48 px rows on touch (touch-design §4).
  rowY(id) { return this.touch ? (id === RESUME ? 290 : 348) : (id === RESUME ? 292 : 332); }

  hitRegions() {
    const h = this.touch ? TOUCH_ROW_H : 34;
    return [RESUME, QUIT].map((id) => ({ id, x: 275, y: this.rowY(id) - h / 2, w: 240, h }));
  }

  tap(id, app) {
    this.selected = id;
    if (id === RESUME) this.resume(app);
    else this.quit(app);
  }

  draw(ctx, ui) {
    const { ink, dim } = ui.colors;
    ui.fill(0, 0, G.GameConfig.screenWidth, G.GameConfig.screenHeight, 'rgba(0,0,0,0.5)');   // 50% over the frozen game
    ui.panel(235, 190, 320, 190);
    ui.text('PAUSED', 395, 232, ui.display(32), ink, 'center');
    // A pressed row takes the selected style (touch-design §4).
    const on = (id) => this.selected === id || this.pressedRegion === id;
    const row = this.touch ? { h: TOUCH_ROW_H, outlined: true } : {};
    ui.menuRow('RESUME', 395, this.rowY(RESUME), 240, on(RESUME),
      { ...row, nudge: this.selected === RESUME ? G.Ui.nudgeOffset(this.nudge) : 0 });
    ui.menuRow('QUIT TO MENU', 395, this.rowY(QUIT), 240, on(QUIT),
      { ...row, nudge: this.selected === QUIT ? G.Ui.nudgeOffset(this.nudge) : 0 });
    if (this.app.lastInput !== 'touch') ui.text('P / ESC  RESUME', 395, 362, ui.mono(12), dim, 'center');
  }
}

G.Screens.PauseScreen = PauseScreen;
})();
