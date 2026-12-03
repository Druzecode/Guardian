(function () {
'use strict';
// Port of Guardian.Game/Screens/PauseScreen.cs (ui-spec 5). An overlay over the frozen game: RESUME, or QUIT TO
// MENU (which records no score). P or Esc resumes. The game owns the pause timing, so the callbacks do the work:
// onResume starts the 500 ms grace, onQuit ends the game without recording a score.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const RESUME = 0, QUIT = 1;

class PauseScreen {
  constructor(app, { onResume = () => {}, onQuit = () => {} } = {}) {
    this.app = app;
    this.onResume = onResume;
    this.onQuit = onQuit;
    this.selected = RESUME;
    this.nudge = 0;
  }

  get isOverlay() { return true; }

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

  hitRegions() {
    return [
      { id: RESUME, x: 275, y: 292 - 17, w: 240, h: 34 },
      { id: QUIT, x: 275, y: 332 - 17, w: 240, h: 34 },
    ];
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
    ui.menuRow('RESUME', 395, 292, 240, this.selected === RESUME,
      { nudge: this.selected === RESUME ? G.Ui.nudgeOffset(this.nudge) : 0 });
    ui.menuRow('QUIT TO MENU', 395, 332, 240, this.selected === QUIT,
      { nudge: this.selected === QUIT ? G.Ui.nudgeOffset(this.nudge) : 0 });
    ui.text('P / ESC  RESUME', 395, 362, ui.mono(12), dim, 'center');
  }
}

G.Screens.PauseScreen = PauseScreen;
})();
