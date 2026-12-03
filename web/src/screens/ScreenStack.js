(function () {
'use strict';
// Screen stack for the web build. Port of ScreenManager in Guardian.Game/Screens/Screen.cs.
//
// INTEGRATION (for the owner of main.js; the screens themselves do not touch main.js, render.js or effects.js)
//
//   const app = {
//     scores,                       // G.HighScoreTable (add, save, entries)
//     settings,                     // G.Settings (lastPilot, setLastPilot)
//     backdrop,                     // G.Render.Backdrop instance, shared by the menus (may be omitted)
//     version: '1.0.0',             // shown on About
//     startGame(pilot) { ... },     // NameEntry and GameOver call this. Clear the stack down to the title,
//                                   // then push a gameplay screen for `pilot`.
//     quit() { ... },               // Title > QUIT. Optional on the web (no-op or close the tab).
//     openUrl(url) { ... },         // About > Enter. e.g. window.open(url, '_blank', 'noopener')
//   };
//   const stack = new G.ScreenStack(app);
//   stack.push(new G.Screens.TitleScreen(app));
//
//   per frame:  stack.update(dtMs, input.actions());   // only the top screen updates
//               stack.draw(ctx, new G.Ui(ctx, images)); // overlays draw over the screen below them
//
//   Pointer: stack.tap(logicalX, logicalY) runs the top screen's hit region (menu rows, buttons, or any tap on
//   the any-key screens). Use the same toLogical() as the input source.
//
//   Gameplay as a screen: the frozen game must be a NON-overlay screen on the stack, so that the pause and
//   game-over overlays draw on top of it and returnToTitle() removes it. PauseScreen takes callbacks:
//     new G.Screens.PauseScreen(app, { onResume() { /* end pause, start the 500 ms grace */ },
//                                      onQuit() { /* end the game without recording a score */ } })
//   GameOverScreen records the score itself (as the .NET screen does). If main.js also records it, the score
//   is added twice. Create the game-over screen only once per game.
//
// Each screen is a plain class with:
//   update(dtMs, actions, app)  actions = G.Input.actions(); app = the stack's context (adds app.nav)
//   draw(ctx, ui)               ui = G.Ui
//   isOverlay                   optional getter; true draws over the screen beneath
//   enter() / exit()            optional, on push and on pop
//   hitRegions()                optional, [{ id, x, y, w, h }] in logical coordinates
//   tap(id, app)                optional, runs a hit region
//
// app.nav (inside screens) provides push(screen), pop(), replace(screen), returnToTitle() and clear().
const G = (globalThis.Guardian ??= {});

class ScreenStack {
  constructor(app = {}) {
    this.app = app;
    this.screens = [];
    // Screens see the app through a prototype chain, so they always read live values (e.g. app.scores)
    // and get navigation through app.nav without changing the app object.
    this.context = Object.create(app);
    Object.defineProperty(this.context, 'nav', { value: this, enumerable: false });
  }

  get top() { return this.screens.length > 0 ? this.screens[this.screens.length - 1] : null; }
  get size() { return this.screens.length; }

  push(screen) {
    this.screens.push(screen);
    screen.enter?.();
  }

  pop() {
    const screen = this.screens.pop();
    screen?.exit?.();
    return screen;
  }

  replace(screen) {
    this.pop();
    this.push(screen);
  }

  // Drops every screen above the bottom one (the title), like ScreenManager.ReturnToTitle.
  returnToTitle() {
    while (this.screens.length > 1) this.pop();
  }

  clear() {
    while (this.screens.length > 0) this.pop();
  }

  update(dtMs, actions) {
    this.top?.update(dtMs, actions, this.context);
  }

  // Draws from the lowest non-overlay screen up to the top, as ScreenManager.Draw does.
  draw(ctx, ui) {
    if (this.screens.length === 0) return;
    let first = this.screens.length - 1;
    while (first > 0 && this.screens[first].isOverlay) first--;
    for (let i = first; i < this.screens.length; i++) this.screens[i].draw(ctx, ui);
  }

  // Runs the top screen's hit region under (x, y). Returns true if one was hit.
  tap(x, y) {
    const top = this.top;
    if (!top?.hitRegions) return false;
    const hit = top.hitRegions().find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    if (!hit) return false;
    top.tap?.(hit.id, this.context);
    return true;
  }
}

G.ScreenStack = ScreenStack;
G.Screens = Object.assign(G.Screens ?? {}, {});
})();
