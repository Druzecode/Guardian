(function () {
'use strict';
// First-run controls overlay (touch-design §6). Shown once before the first game on a touch device, over the frozen
// first frame (an overlay screen: the game beneath does not update), and again from How to play.
// The canvas part is the dim and the goal line; the glowing controls and their labels are drawn by
// G.TouchControls in tutorial mode (screen space), which main.js turns on while this screen is on top.
// Any tap or key closes it; onClose runs after (main.js: nothing, the game starts by being on top again).
const G = (globalThis.Guardian ??= {});
G.Screens = Object.assign(G.Screens ?? {}, {});

class ControlsOverlayScreen {
  constructor(app, { onClose = null } = {}) {
    this.app = app;
    this.onClose = onClose;
    this.closed = false;
  }

  get isOverlay() { return true; }

  // main.js reads this to draw the touch controls glowing, with labels.
  get showsTouchTutorial() { return true; }

  close(app) {
    if (this.closed) return;
    this.closed = true;
    app.nav.pop();
    this.onClose?.();
  }

  update(dtMs, actions, app) {
    if (actions.anyKey) this.close(app);
  }

  hitRegions() {
    return [{ id: 'any', x: -10000, y: -10000, w: 20000, h: 20000 }];   // anywhere, the columns included
  }

  tap(_id, app) {
    this.close(app);
  }

  draw(ctx, ui) {
    const { ink, dim } = ui.colors;
    ui.fill(0, 0, G.GameConfig.screenWidth, G.GameConfig.screenHeight, 'rgba(0,0,0,0.6)');
    ui.text('SHOOT THE ROCKS BEFORE THEY REACH THE CARGO SHIP', 395, 250, ui.display(16), ink, 'center');
    ui.text('TAP ANYWHERE TO START', 395, 290, ui.mono(14), dim, 'center');
  }
}

G.Screens.ControlsOverlayScreen = ControlsOverlayScreen;
})();
