(function () {
'use strict';
// Port of Guardian.Game/Screens/NameEntryScreen.cs (ui-spec 3). Pre-filled with the last pilot and fully selected,
// so typing replaces it. Name rules are PilotName (HighScores.js): letters, digits and spaces, 12 characters.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const FLASH_SECONDS = 0.15;     // red border after an empty Enter
const CURSOR_PERIOD = 1.06;     // 530 ms on, 530 ms off

// Touch (touch-design.md section 5): when app.nameInput (G.NameInput, src/nameInput.js) exists and the player is on
// touch, a real <input> is laid over the field and the device keyboard is used. The canvas then draws the field
// frame, START and BACK, but not the text. The keyboard path below is unchanged.
const TOUCH_FIELD = Object.freeze({ x: 215, y: 242, w: 360, h: 48 });
const TOUCH_START = Object.freeze({ id: 'start', x: 295, y: 328, w: 200, h: 52 });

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

  get hasBack() { return true; }

  // --- Touch: device keyboard via G.NameInput -------------------------------------------------------------
  enter(ctx) {
    this.ctx = ctx ?? this.ctx;   // the stack's context (has nav), for BACK from the overlay
    const ni = this.app.nameInput;
    const touch = this.app.lastInput === 'touch' || G.detectCoarsePointer?.() === true;
    if (!ni || !touch) return;
    this.overlay = ni;
    ni.show({
      value: this.name,
      fieldRect: TOUCH_FIELD,
      onChange: (v) => { this.name = v; this.selectAll = false; },
      onSubmit: () => this.start(this.ctx ?? this.app),
      onBack: () => this.ctx?.nav.pop(),   // this.app has no nav; the stack's context (from update) does
    });
  }

  exit() {
    this.overlay?.hide();
  }

  hitRegions() {
    return this.overlay && !this.overlay.focused ? [TOUCH_START] : [];
  }

  tap(id, app) {
    if (id === 'start') this.start(app);
  }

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
    this.ctx = app;

    for (const ch of actions.typed) this.type(ch);
    if (actions.backspace) this.deleteChar();
    // Hardware keys reach the screen while the input has no focus: mirror the name into it.
    if (this.overlay && !this.overlay.focused) this.overlay.setValue(this.name);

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
      return false;
    }
    app.settings?.setLastPilot(pilot);
    app.startGame?.(pilot);
    return true;
  }

  draw(ctx, ui) {
    const { ink, dim, glow, teal, danger } = ui.colors;
    const mono12 = ui.mono(12);
    const mono24 = ui.mono(24);

    ui.menuBackdrop(this.app.backdrop);
    if (this.overlay) {
      this.drawTouch(ui);
      return;
    }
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
    if (this.app.lastInput !== 'touch') ui.text('ENTER  START        ESC  BACK', 395, 350, mono12, dim, 'center');
  }

  // Touch state A (touch-design.md 5): the <input> draws the text. While it has focus (state B) the DOM bar
  // is the UI, so the canvas shows only the dimmed backdrop.
  drawTouch(ui) {
    const { ink, dim, glow, teal, danger } = ui.colors;
    if (this.overlay.focused) {
      ui.fill(0, 0, 790, 570, 'rgba(0,0,0,0.35)');
      return;
    }
    const mono12 = ui.mono(12);
    const f = TOUCH_FIELD;
    ui.panel(185, 175, 420, 230);
    ui.text('ENTER PILOT NAME', 395, 207, ui.display(20), ink, 'center');
    ui.rule(215, 575, 228, G.Ui.rgba(teal, 0.35));
    ui.fill(f.x, f.y, f.w, f.h, G.Ui.SPEC.panelField);
    ui.border(f.x, f.y, f.w, f.h, this.flash > 0 ? danger : G.Ui.rgba(glow, 0.86));
    ui.text('TAP TO EDIT', f.x + f.w - 12, f.y + f.h / 2, mono12, dim, 'right');
    ui.text(`${this.name.length} / ${G.PilotName.maxLength}`, 575, 304, mono12, dim, 'right');
    ui.text('LETTERS, DIGITS, SPACE', 215, 304, mono12, dim);
    const s = TOUCH_START;
    ui.button('START', { x: s.x, y: s.y, w: s.w, h: s.h }, true, ui.display(20));
    // BACK in state A is the shared BACK chip (app.backRect, owned by the screens/ui.js work), not drawn here.
  }
}

G.Screens.NameEntryScreen = NameEntryScreen;
})();
