(function () {
'use strict';
// Port of Guardian.Game/Screens/TitleScreen.cs (ui-spec 2): NEW GAME, HIGH SCORES, HOW TO PLAY, ABOUT, then SETTINGS
// (touch-design §7) and QUIT. app.canQuit === false (the web build: a tab cannot close itself) drops QUIT: it is not
// drawn, selected or tapped, and Esc does nothing. Absent or true keeps the .NET behaviour.
// Touch (touch-design §4): rows act when the finger lifts inside the row (see ScreenStack.pointer), the pressed row
// shows the selected style, and the keyboard hint is hidden when the last input was touch.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const LABELS = Object.freeze(['NEW GAME', 'HIGH SCORES', 'HOW TO PLAY', 'ABOUT', 'SETTINGS', 'QUIT']);
const SETTINGS = 4;
const QUIT = 5;
const rowY = (i) => 262 + 44 * i;   // ui-spec 2: rows at y 262, 306, 350, 394, 438 (44 px pitch)
const ROW_WIDTH = 320;
// Touch layout (touch-design §4): outlined 340x48 rows on a 58 px pitch; the whole pitch is the target.
const TOUCH_ROW = Object.freeze({ w: 340, h: 48 });
const TOUCH_PITCH = 58;
const touchRowY = (i) => 252 + TOUCH_PITCH * i;   // 252 .. 484 for five rows, clear of the pilot line at 548

class TitleScreen {
  constructor(app) {
    this.app = app;
    this.selected = 0;
    this.time = 0;
    this.nudge = 0;           // chevron nudge timer, seconds
    this.pressedRegion = null; // set by ScreenStack while a finger is on a row
  }

  get isOverlay() { return false; }

  get canQuit() { return this.app.canQuit !== false; }

  // Number of menu items shown: six, or five without QUIT.
  get count() { return this.canQuit ? LABELS.length : QUIT; }

  select(index) {
    if (index === this.selected) return;
    this.selected = index;
    this.nudge = 0.1;
  }

  moveBy(delta) {
    this.select((this.selected + delta + this.count) % this.count);
  }

  update(dtMs, actions, app) {
    const dt = dtMs / 1000;   // API is milliseconds; these timers work in seconds
    this.time += dt;
    this.nudge = Math.max(0, this.nudge - dt);
    app.backdrop?.update(dt);

    if (actions.down) this.moveBy(1);
    if (actions.up) this.moveBy(-1);

    // Esc moves to QUIT; a second Esc (or Enter) on QUIT exits. Without QUIT (web), Esc does nothing.
    if (actions.back) {
      if (!this.canQuit) return;
      if (this.selected === QUIT) app.quit?.();
      else this.select(QUIT);
      return;
    }
    if (actions.confirm) this.activate(this.selected, app);
  }

  activate(index, app) {
    const S = G.Screens;
    switch (index) {
      case 0: app.nav.push(new S.NameEntryScreen(this.app)); break;
      case 1: app.nav.push(new S.HighScoresScreen(this.app)); break;
      case 2: app.nav.push(new S.HowToPlayScreen(this.app)); break;
      case 3: app.nav.push(new S.AboutScreen(this.app)); break;
      case SETTINGS: app.nav.push(new S.SettingsScreen(this.app)); break;
      case QUIT: if (this.canQuit) app.quit?.(); break;
    }
  }

  // Keyboard/mouse: the 34 px rows as before. Touch: the whole 58 px pitch.
  hitRegions() {
    if (this.touch) {
      return LABELS.slice(0, this.count).map((_, i) => ({ id: i, x: 395 - TOUCH_ROW.w / 2, y: touchRowY(i) - TOUCH_PITCH / 2, w: TOUCH_ROW.w, h: TOUCH_PITCH }));
    }
    return LABELS.slice(0, this.count).map((_, i) => ({ id: i, x: 395 - ROW_WIDTH / 2, y: rowY(i) - 17, w: ROW_WIDTH, h: 34 }));
  }

  get touch() { return this.app.lastInput === 'touch'; }

  tap(id, app) {
    this.select(id);
    this.activate(id, app);
  }

  draw(ctx, ui) {
    const { ink, dim, glow } = ui.colors;
    const breathe = 1 + 0.15 * Math.sin((2 * Math.PI * this.time) / 3);   // logo glow, +-15% over 3 s
    const touch = this.touch;

    ui.menuBackdrop(this.app.backdrop);
    ui.spaced('GUARDIAN', 395, 120, ui.display(56), 8, ink, G.Ui.rgba(glow, 0.14 * breathe));
    ui.rule(225, 565, 168, G.Ui.rgba(glow, 0.78));
    ui.text('ORIGINAL 2001 // MODERNIZED 2026', 395, 190, ui.mono(14), dim, 'center');

    LABELS.slice(0, this.count).forEach((label, i) => {
      const nudge = i === this.selected ? G.Ui.nudgeOffset(this.nudge) : 0;
      // A pressed row shows the selected style (touch-design §4); selection itself does not move on press.
      const active = i === this.selected || i === this.pressedRegion;
      if (touch) ui.menuRow(label, 395, touchRowY(i), TOUCH_ROW.w, active, { nudge, h: TOUCH_ROW.h, outlined: true });
      else ui.menuRow(label, 395, rowY(i), ROW_WIDTH, active, { nudge });
    });

    // Ship decoration: 74x74 at (358, 458), drifting +-6 px over 6 s. Dropped on touch to make room for the rows.
    if (!touch) {
      const drift = Math.round(6 * Math.sin((2 * Math.PI * this.time) / 6));
      ui.sprite('ship', 358 + drift, 458, 74, 74);
    }

    const mono12 = ui.mono(12);
    const pilot = this.app.settings?.lastPilot ?? '';
    const pilotLabelWidth = ui.text('PILOT ', 16, 548, mono12, dim);
    if (pilot.length > 0) ui.text(pilot, 16 + pilotLabelWidth, 548, mono12, ink);
    // Touch: the rows look tappable, so no hint line (touch-design §4).
    if (!touch) ui.text('UP / DOWN  SELECT      ENTER  CONFIRM', 395, 548, mono12, dim, 'center');
  }
}

G.Screens.TitleScreen = TitleScreen;
})();
