(function () {
'use strict';
// Port of Guardian.Game/Screens/HighScoresScreen.cs (ui-spec 4). Any key returns. freshPlace (1-based, 0 for none)
// highlights and pulses a new entry: 28%..45% teal, three times over 3 s.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const PULSE_SECONDS = 1;
const PULSE_COUNT = 3;

class HighScoresScreen {
  constructor(app, freshPlace = 0) {
    this.app = app;
    this.freshPlace = freshPlace;
    this.time = 0;
  }

  get isOverlay() { return false; }

  update(dtMs, actions, app) {
    const dt = dtMs / 1000;   // API is milliseconds; these timers work in seconds
    this.time += dt;
    app.backdrop?.update(dt);
    if (actions.anyKey) app.nav.pop();
  }

  get hasBack() { return true; }

  hitRegions() {
    return [{ id: 'any', x: 0, y: 0, w: G.GameConfig.screenWidth, h: G.GameConfig.screenHeight }];
  }

  tap(_id, app) {
    app.nav.pop();
  }

  draw(ctx, ui) {
    const { ink, dim, gold, glow, teal } = ui.colors;
    const mono12 = ui.mono(12);
    const mono22 = ui.mono(22);
    const entries = this.app.scores?.entries ?? [];
    const rows = G.HighScoreTable.SIZE;

    ui.menuBackdrop(this.app.backdrop);

    const height = 140 + 40 * rows;                                  // ui-spec 4: depends on N only
    const top = Math.round((G.GameConfig.screenHeight - height) / 2);
    ui.panel(145, top, 500, height);
    ui.text('HIGH SCORES', 395, top + 34, ui.display(24), ink, 'center');
    ui.rule(175, 615, top + 58, G.Ui.rgba(teal, 0.35));
    ui.text('RANK', 185, top + 76, mono12, dim);
    ui.text('PILOT', 265, top + 76, mono12, dim);
    ui.text('SCORE', 605, top + 76, mono12, dim, 'right');

    for (let i = 0; i < rows; i++) {
      const cy = top + 112 + 40 * i;
      const entry = entries[i] ?? { name: '', score: 0 };
      const empty = entry.name.length === 0 && entry.score === 0;
      const fresh = this.freshPlace === i + 1;

      if (fresh) {
        const pulse = this.time < PULSE_SECONDS * PULSE_COUNT
          ? 0.28 + 0.17 * (0.5 + 0.5 * Math.sin((2 * Math.PI * this.time) / PULSE_SECONDS))
          : 0.28;
        ui.fill(169, cy - 18, 452, 36, G.Ui.rgba(teal, pulse));
        ui.border(169, cy - 18, 452, 36, G.Ui.rgba(glow, 0.8));
      }

      if (empty) {
        ui.text(String(i + 1), 185, cy, mono22, dim);
        ui.text('---', 265, cy, mono22, dim);
        ui.text('0', 605, cy, mono22, dim, 'right');
      } else {
        ui.text(String(i + 1), 185, cy, mono22, i === 0 ? gold : ink);
        // The name runs from x=265 to the score column (right edge 605, 20 px gap), minus the NEW tag.
        const score = G.Ui.thousands(entry.score);
        const tagWidth = fresh ? 14 + ui.width('NEW', mono12) : 0;
        const maxName = 605 - ui.width(score, mono22) - 20 - 265 - tagWidth;
        const name = ui.clip(mono22, entry.name, maxName);
        ui.text(name, 265, cy, mono22, fresh ? glow : ink);
        if (fresh) ui.text('NEW', 265 + ui.width(name, mono22) + 14, cy, mono12, glow);
        ui.text(score, 605, cy, mono22, fresh ? glow : ink, 'right');
      }
      ui.rule(175, 615, cy + 20, G.Ui.rgba(teal, 0.14));
    }

    if (this.app.lastInput === 'touch') ui.text('TAP ANYWHERE TO RETURN', 395, top + height - 20, mono12, dim, 'center');
    else ui.text('ANY KEY  BACK', 395, top + height - 20, mono12, dim, 'center');
  }
}

G.Screens.HighScoresScreen = HighScoresScreen;
})();
