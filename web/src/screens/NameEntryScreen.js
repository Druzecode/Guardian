(function () {
'use strict';
// Port of Guardian.Game/Screens/NameEntryScreen.cs (ui-spec 3). Pre-filled with the last pilot and fully selected,
// so typing replaces it. Name rules are PilotName (HighScores.js): letters, digits and spaces, 12 characters.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const FLASH_SECONDS = 0.15;     // red border after an empty Enter
const CURSOR_PERIOD = 1.06;     // 530 ms on, 530 ms off

// MOBILE NOTE (not built yet): phones need the soft keyboard, which only opens for a focused text field.
// When touch support lands, add a visually hidden <input> here: focus it on enter(), and feed its `input`
// events into type() (and its Backspace into deleteChar()). Input.js already ignores key events from
// INPUT/TEXTAREA targets, so the game keys and the typed text will not be counted twice.
class NameEntryScreen {
  constructor(app) {
    this.app = app;
    const last = app.settings?.lastPilot ?? '';
    this.name = last;
    this.selectAll = last.length > 0;
    this.flash = 0;
    this.time = 0;
  }

  get isOverlay() { return false; }

  // Adds one typed character, following PilotName: only allowed characters, up to maxLength.
  type(ch) {
    if (!G.PilotName.isAllowed(ch)) return;
    if (this.selectAll) {
      this.name = '';
      this.selectAll = false;
    }
    if (this.name.length < G.PilotName.maxLength) this.name += ch;
  }

  deleteChar() {
    if (this.selectAll) this.name = '';
    else if (this.name.length > 0) this.name = this.name.slice(0, -1);
    this.selectAll = false;
  }

  update(dtMs, actions, app) {
    const dt = dtMs / 1000;   // API is milliseconds; these timers work in seconds
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt);
    app.backdrop?.update(dt);

    for (const ch of actions.typed) this.type(ch);
    if (actions.backspace) this.deleteChar();

    if (actions.back) {
      app.nav.pop();
      return;
    }
    if (actions.confirm) this.start(app);
  }

  start(app) {
    const pilot = this.name.trim();
    if (pilot.length === 0) {
      this.flash = FLASH_SECONDS;   // empty or only spaces: red flash, stay here
      return;
    }
    app.settings?.setLastPilot(pilot);
    app.startGame?.(pilot);
  }

  draw(ctx, ui) {
    const { ink, dim, glow, teal, danger } = ui.colors;
    const mono12 = ui.mono(12);
    const mono24 = ui.mono(24);

    ui.menuBackdrop(this.app.backdrop);
    ui.panel(185, 185, 420, 200);
    ui.text('ENTER PILOT NAME', 395, 217, ui.display(20), ink, 'center');
    ui.rule(215, 575, 238, G.Ui.rgba(teal, 0.35));

    const field = { x: 215, y: 252, w: 360, h: 44 };
    ui.fill(field.x, field.y, field.w, field.h, G.Ui.SPEC.panelField);
    ui.border(field.x, field.y, field.w, field.h, this.flash > 0 ? danger : G.Ui.rgba(glow, 0.86));

    // Widths are logical pixels from measureText, so the highlight and cursor line up with the text.
    const textWidth = ui.width(this.name, mono24);
    if (this.selectAll && this.name.length > 0) {
      ui.fill(229, 262, Math.ceil(textWidth), 24, G.Ui.rgba(teal, 0.45));
    }
    ui.text(this.name, 229, 274, mono24, ink);
    if (!this.selectAll && this.time % CURSOR_PERIOD < CURSOR_PERIOD / 2) {
      ui.fill(Math.round(229 + textWidth) + 1, 261, 2, 26, glow);
    }

    ui.text(`${this.name.length} / ${G.PilotName.maxLength}`, 575, 310, mono12, dim, 'right');
    ui.text('LETTERS, DIGITS, SPACE', 215, 310, mono12, dim);
    ui.text('ENTER  START        ESC  BACK', 395, 350, mono12, dim, 'center');
  }
}

G.Screens.NameEntryScreen = NameEntryScreen;
})();
