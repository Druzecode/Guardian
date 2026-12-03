(function () {
'use strict';
// Port of Guardian.Game/Screens/HowToPlayScreen.cs (ui-spec 8). Static reference; any key returns.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const CONTROLS = Object.freeze([
  { keys: ['LEFT', 'RIGHT'], label: 'MOVE' },
  { keys: ['SPACE'], label: 'FIRE' },
  { keys: ['P'], label: 'PAUSE' },
  { keys: ['ESC'], label: 'MENU' },
]);

const ENEMY_ROWS = Object.freeze([
  { type: 'SmallRock', name: 'SMALL ROCK', note: 'falls straight down' },
  { type: 'BigRock', name: 'BIG ROCK', note: 'splits into two small rocks' },
  { type: 'Comet', name: 'COMET', note: 'falls straight down' },
  { type: 'Alien', name: 'ALIEN', note: 'flies sideways, never descends' },
]);

class HowToPlayScreen {
  constructor(app) {
    this.app = app;
  }

  get isOverlay() { return false; }

  update(dtMs, actions, app) {
    const dt = dtMs / 1000;   // API is milliseconds; these timers work in seconds
    app.backdrop?.update(dt);
    if (actions.anyKey) app.nav.pop();
  }

  hitRegions() {
    return [{ id: 'any', x: 0, y: 0, w: G.GameConfig.screenWidth, h: G.GameConfig.screenHeight }];
  }

  tap(_id, app) {
    app.nav.pop();
  }

  draw(ctx, ui) {
    const { ink, dim, gold, glow, teal } = ui.colors;
    const C = G.GameConfig;
    const E = G.EnemyCatalog;
    const mono12 = ui.mono(12), mono13 = ui.mono(13), mono14 = ui.mono(14), mono20 = ui.mono(20);

    ui.menuBackdrop(this.app.backdrop);
    ui.panel(75, 40, 640, 500);
    ui.text('HOW TO PLAY', 395, 72, ui.display(24), ink, 'center');
    ui.rule(105, 685, 96, G.Ui.rgba(teal, 0.35));

    // Controls: key caps, then the label 14 px after the last cap.
    ui.text('CONTROLS', 107, 118, mono12, dim);
    let x = 107;
    for (const { keys, label } of CONTROLS) {
      for (const key of keys) {
        const w = Math.ceil(ui.width(key, mono13)) + 20;
        ui.fill(x, 132, w, 26, G.Ui.SPEC.keyCap);
        ui.border(x, 132, w, 26, teal);
        ui.text(key, x + w / 2, 145, mono13, ink, 'center');
        x += w + 6;
      }
      x -= 6;
      ui.text(label, x + 14, 145, mono14, ink);
      x += 14 + ui.width(label, mono14) + 24;
    }

    ui.text('ENEMIES', 107, 188, mono12, dim);
    ui.text('POINTS', 405, 188, mono12, dim);
    ui.text('FROM LEVEL', 495, 188, mono12, dim);
    ENEMY_ROWS.forEach((row, i) => {
      const def = E[row.type];
      const top = 202 + 52 * i;
      // Sprite fits a 96x50 box at x=107: scaled down when needed, centred.
      const scale = Math.min(1, 96 / def.width, 50 / def.height);
      const dw = Math.round(def.width * scale), dh = Math.round(def.height * scale);
      ui.sprite(G.Ui.enemySprite(row.type), 107 + Math.floor((96 - dw) / 2), top + Math.floor((50 - dh) / 2), dw, dh,
        1, { w: def.width, h: def.height });

      ui.text(row.name, 217, top + 17, ui.display(14), ink);
      ui.text(row.note, 217, top + 38, mono12, dim);
      ui.text(String(def.points), 405, top + 25, mono20, gold);
      ui.text(String(def.unlockLevel), 495, top + 25, mono20, ink);
    });

    ui.rule(105, 685, 416, G.Ui.rgba(teal, 0.24));
    const rules = [
      ['LIVES', `You start with ${C.startingLives}. A rock hitting your ship costs a life.`],
      ['BREACH', `3 rocks past you also cost a life, and score loses double its points.`],
      ['LEVELS', `Level up every ${C.pointsPerLevel} points (max ${C.maxLevel}). Every ${C.extraLifeEveryLevels}th level gives an extra life.`],
    ];
    rules.forEach(([keyword, text], i) => {
      const y = 438 + 24 * i;
      ui.text(keyword, 107, y, mono13, glow);
      ui.text(text, 185, y, mono13, ink);
    });

    ui.text('ANY KEY / ESC  BACK', 395, 524, mono12, dim, 'center');
  }
}

G.Screens.HowToPlayScreen = HowToPlayScreen;
})();
