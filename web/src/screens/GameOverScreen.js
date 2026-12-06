(function () {
'use strict';
// Port of Guardian.Game/Screens/GameOverScreen.cs (ui-spec 6). An overlay over the frozen game. It records the
// score in the high-score table when it qualifies (as the .NET screen does). A qualifying score shows the table
// first, with the new row highlighted, after a key press. Buttons: PLAY AGAIN, HIGH SCORES, MENU.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const COUNT_UP_SECONDS = 0.7;
const PLAY_AGAIN = 0, SCORES = 1, MENU = 2, BUTTON_COUNT = 3;
const BUTTON_LABELS = Object.freeze(['PLAY AGAIN', 'HIGH SCORES', 'MENU']);

// Geometry (ui-spec 6). The panel is 340 px tall, plus 40 px for the new-high-score banner.
function layout(rank) {
  const banner = rank > 0 ? 40 : 0;
  const height = 340 + banner;
  const top = Math.trunc((G.GameConfig.screenHeight - height) / 2);
  return { banner, top };
}

class GameOverScreen {
  // result: { pilot, score, level, accuracy, hits, shots }. Construction records the score.
  constructor(app, result) {
    this.app = app;
    this.pilot = result.pilot;
    this.score = result.score;
    this.level = result.level;
    this.accuracy = result.accuracy;
    this.hits = result.hits;
    this.shots = result.shots;
    this.time = 0;
    this.button = PLAY_AGAIN;
    this.scoresShown = false;
    this.rank = app.scores ? app.scores.add(this.pilot, this.score) : 0;   // 0 when the score does not qualify
    if (this.rank > 0) app.scores.save();   // false = kept in memory only for this session
  }

  get isOverlay() { return true; }

  get hasBack() { return true; }

  // BACK chip goes to the title, as Esc does (MENU).
  onBack(app) {
    app.nav.returnToTitle();
  }

  update(dtMs, actions, app) {
    const dt = dtMs / 1000;   // API is milliseconds; these timers work in seconds
    this.time += dt;
    app.backdrop?.update(dt);

    if (this.time < COUNT_UP_SECONDS) {
      if (actions.anyKey) this.time = COUNT_UP_SECONDS;   // any key skips the count-up
      return;
    }
    // The first key shows a new high score's table. Arrow keys are not that key: they move the selection.
    const navigating = actions.left || actions.right || actions.up || actions.down;
    if (this.rank > 0 && !this.scoresShown && actions.anyKey && !navigating) {
      this.showScores(app);
      return;
    }

    if (actions.left || actions.up) this.button = (this.button + BUTTON_COUNT - 1) % BUTTON_COUNT;
    if (actions.right || actions.down) this.button = (this.button + 1) % BUTTON_COUNT;
    if (actions.back) {
      app.nav.returnToTitle();
      return;
    }
    if (actions.confirm) this.activate(this.button, app);
  }

  activate(button, app) {
    switch (button) {
      case PLAY_AGAIN: app.startGame?.(this.pilot); break;   // startGame replaces the game and this overlay
      case SCORES: this.showScores(app); break;
      case MENU: app.nav.returnToTitle(); break;
    }
  }

  showScores(app) {
    this.scoresShown = true;
    app.nav.push(new G.Screens.HighScoresScreen(this.app, this.rank));
  }

  buttonRects() {
    const { banner, top } = layout(this.rank);
    // On touch the 36 px buttons grow to 48 px, centred on the same line (touch-design §4).
    const grow = this.app.lastInput === 'touch' ? 6 : 0;
    return BUTTON_LABELS.map((_, i) => ({ id: i, x: 188 + i * 144, y: top + 230 + banner - grow, w: 130, h: 36 + 2 * grow }));
  }

  hitRegions() {
    return this.buttonRects();
  }

  tap(id, app) {
    this.button = id;
    this.activate(id, app);
  }

  draw(ctx, ui) {
    const { ink, dim, gold, dangerInk, danger } = ui.colors;
    const isNew = this.rank > 0;
    const countUp = Math.min(Math.max(this.time / COUNT_UP_SECONDS, 0), 1);
    const shown = Math.trunc(this.score * countUp);
    const { banner: b, top } = layout(this.rank);

    ui.fill(0, 0, G.GameConfig.screenWidth, G.GameConfig.screenHeight, 'rgba(0,0,0,0.67)');   // 67% over the game
    ui.panel(165, top, 460, 340 + b);
    ui.text('GAME OVER', 395, top + 38, ui.display(32), dangerInk, 'center');
    ui.rule(195, 595, top + 66, G.Ui.rgba(danger, 0.43));

    if (isNew) {
      ui.fill(245, top + 80, 300, 30, G.Ui.rgba(gold, 0.14));
      ui.border(245, top + 80, 300, 30, G.Ui.rgba(gold, 0.78));
      ui.text(`NEW HIGH SCORE!   RANK ${this.rank}`, 395, top + 95, ui.mono(14), gold, 'center');
    }

    ui.text('FINAL SCORE', 395, top + 88 + b, ui.mono(12), dim, 'center');
    ui.spaced(G.Ui.thousands(shown), 395, top + 124 + b, ui.mono(44), 0, ink,
      isNew ? G.Ui.rgba(gold, 0.15) : null);

    const stats = [[242, 'LEVEL', String(this.level)], [395, 'ACCURACY', `${this.accuracy}%`], [548, 'HITS / SHOTS', `${this.hits} / ${this.shots}`]];
    for (const [x, label, value] of stats) {
      ui.text(label, x, top + 168 + b, ui.mono(12), dim, 'center');
      ui.text(value, x, top + 190 + b, ui.mono(20), ink, 'center');
    }

    this.buttonRects().forEach((rect, i) => ui.button(BUTTON_LABELS[i], rect, i === this.button || i === this.pressedRegion));
    if (this.app.lastInput !== 'touch') ui.text('LEFT / RIGHT  SELECT      ENTER  CONFIRM', 395, top + 288 + b, ui.mono(12), dim, 'center');
  }
}

G.Screens.GameOverScreen = GameOverScreen;
})();
