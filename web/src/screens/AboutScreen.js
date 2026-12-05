(function () {
'use strict';
// Port of Guardian.Game/Screens/AboutScreen.cs (ui-spec 7). Enter opens the repository (app.openUrl), as the .NET
// build does; any other key returns. The avatar is drawn from textures; a teal "D" disc stands in if missing.
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

const REPOSITORY_URL = 'https://github.com/Druzecode/Guardian';

class AboutScreen {
  constructor(app) {
    this.app = app;
  }

  get isOverlay() { return false; }

  update(dtMs, actions, app) {
    const dt = dtMs / 1000;   // API is milliseconds; these timers work in seconds
    app.backdrop?.update(dt);
    // Enter opens the repo and stays on this screen (as in the .NET code, the Enter press is not a "return").
    if (actions.confirm) {
      app.openUrl?.(REPOSITORY_URL);
      return;
    }
    if (actions.anyKey) app.nav.pop();
  }

  get hasBack() { return true; }

  // Touch (touch-design §7): the URL is a tap target that opens the repo; a tap elsewhere returns.
  hitRegions() {
    return [
      { id: 'url', x: 315, y: 278, w: 360, h: 22 },
      { id: 'any', x: 0, y: 0, w: G.GameConfig.screenWidth, h: G.GameConfig.screenHeight },
    ];
  }

  tap(id, app) {
    if (id === 'url') app.openUrl?.(REPOSITORY_URL);
    else app.nav.pop();
  }

  draw(ctx, ui) {
    const { ink, dim, glow, teal } = ui.colors;
    const mono12 = ui.mono(12), mono14 = ui.mono(14);

    ui.menuBackdrop(this.app.backdrop);
    ui.panel(165, 125, 460, 330);
    // No "GUARDIAN" logo or top rule here: AboutScreen.Draw in the .NET build has neither (the ui-spec 7 mockup
    // does). The web build matches the shipped .NET screen.

    // Avatar 96x96 with a ring at 102x102. Textures are the 2x source, drawn scaled.
    const avatarDrawn = ui.image('avatar_192_round', 195, 217, 96, 96);
    if (!avatarDrawn) {
      ui.fill(195, 217, 96, 96, G.Ui.rgba(teal, 0.6));
      ui.text('D', 243, 265, ui.display(40), ink, 'center');
    }
    ui.image('avatar_ring', 192, 214, 102, 102);

    ui.text('CREDITS', 315, 233, mono12, dim);
    ui.text('Druzecode', 315, 259, ui.display(20), ink);
    ui.text(REPOSITORY_URL, 315, 289, mono12, glow);

    ui.rule(195, 595, 331, G.Ui.rgba(teal, 0.35));
    ui.text('ORIGINAL 2001 - CST 238 FINAL PROJECT', 395, 353, mono14, ink, 'center');
    ui.text('MODERNIZED IN .NET / MONOGAME 2026', 395, 377, mono14, ink, 'center');
    ui.text(`VERSION ${this.app.version ?? '0.0.0'}`, 395, 401, mono14, dim, 'center');
    ui.text('FONTS  ORBITRON + SHARE TECH MONO (SIL OFL 1.1)', 395, 423, mono12, dim, 'center');
    if (this.app.lastInput === 'touch') ui.text('TAP THE LINK TO OPEN   TAP ELSEWHERE TO RETURN', 395, 441, mono12, dim, 'center');
    else ui.text('Enter opens the repo in the browser      ESC  BACK', 395, 441, mono12, dim, 'center');
  }
}

G.Screens.AboutScreen = AboutScreen;
})();
