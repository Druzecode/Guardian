(function () {
'use strict';
// Screen stack for the web build. Port of ScreenManager in Guardian.Game/Screens/Screen.cs, with the transitions
// from docs/ui-spec.md section 0.
//
// INTEGRATION (for the owner of main.js; the screens themselves do not touch main.js, render.js or effects.js)
//
//   const app = {
//     scores,                       // G.HighScoreTable (add, save, entries)
//     settings,                     // G.Settings (lastPilot, setLastPilot)
//     backdrop,                     // G.Render.Backdrop instance, shared by the menus (may be omitted)
//     version: '1.0.0',             // shown on About
//     reduceEffects: false,         // true: slides become plain fades (ui-spec 0)
//     startGame(pilot) { ... },     // NameEntry and GameOver call this. Clear the stack down to the title,
//                                   // then push a gameplay screen for `pilot`.
//     quit() { ... },               // Title > QUIT. Optional on the web (no-op or close the tab).
//     openUrl(url) { ... },         // About > Enter. e.g. window.open(url, '_blank', 'noopener')
//   };
//   const stack = new G.ScreenStack(app);
//   stack.push(new G.Screens.TitleScreen(app));
//
//   per frame:  stack.update(dtMs, input.actions());    // dtMs: MILLISECONDS, passed to screens unchanged
//               stack.draw(ctx, new G.Ui(ctx, images)); // overlays draw over the screen below them
//
//   Pointer: stack.tap(logicalX, logicalY) runs the top screen's hit region (menu rows, buttons, or any tap on
//   the any-key screens). Use the same toLogical() as the input source.
//
//   Transitions (ui-spec 0), run by the stack, no change to the calls above:
//     push:  the new screen fades in over 150 ms and slides up 12 px (a plain fade with reduceEffects).
//     pop:   the popped screen fades out over 100 ms, drawn over what is left.
//     replace: both of the above. returnToTitle() and clear() cut to the result at once, with no transition.
//   While a transition runs, the top screen still gets update() (its timers run) but with no actions, and
//   tap() returns false. finishTransitions() ends transitions at once (for tests, or to skip one).
//
//   Gameplay as a screen: the frozen game must be a NON-overlay screen on the stack, so that the pause and
//   game-over overlays draw on top of it and returnToTitle() removes it. PauseScreen takes callbacks:
//     new G.Screens.PauseScreen(app, { onResume() { /* end pause, start the 500 ms grace */ },
//                                      onQuit(app) { /* pause closed: end the run as a game over (issue #21) */ } })
//   GameOverScreen records the score itself (as the .NET screen does). If main.js also records it, the score
//   is added twice. Create the game-over screen only once per game.
//
// Each screen is a plain class with:
//   update(dtMs, actions, app)  dtMs in MILLISECONDS (the same unit as the stack); actions = G.Input.actions();
//                               app = the stack's context (adds app.nav). Convert inside if you need seconds.
//   draw(ctx, ui)               ui = G.Ui
//   isOverlay                   optional getter; true draws over the screen beneath
//   enter() / exit()            optional, on push and on pop
//   hitRegions()                optional, [{ id, x, y, w, h }] in logical coordinates
//   tap(id, app)                optional, runs a hit region
//
// app.nav (inside screens) provides push(screen), pop(), replace(screen), returnToTitle() and clear().
const G = (globalThis.Guardian ??= {});

const ENTER_SECONDS = 0.15;   // ui-spec 0: panels fade in over 150 ms...
const EXIT_SECONDS = 0.1;     // ...and fade out over 100 ms
const SLIDE_PX = 12;          // ...while sliding up 12 px

const NO_ACTIONS = Object.freeze({
  left: false, right: false, fire: false, up: false, down: false, confirm: false, back: false,
  pause: false, toggleArt: false, backspace: false, anyKey: false, typed: '',
});

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);

class ScreenStack {
  constructor(app = {}) {
    this.app = app;
    this.screens = [];
    this.enterState = null;   // { screen, elapsed } while the top screen fades in
    this.exitState = null;    // { screen, elapsed } while the last popped screen fades out
    this.press = null;        // { screen, region, cancelled } while a touch is down on a region
    // Screens see the app through a prototype chain, so they always read live values (e.g. app.scores)
    // and get navigation through app.nav without changing the app object.
    this.context = Object.create(app);
    Object.defineProperty(this.context, 'nav', { value: this, enumerable: false });
  }

  get top() { return this.screens.length > 0 ? this.screens[this.screens.length - 1] : null; }
  get size() { return this.screens.length; }
  get transitioning() { return this.enterState !== null || this.exitState !== null; }

  // The entering screen's fade and slide, or null. progress 0..1; alpha and offsetY are what draw() applies.
  enterInfo() {
    if (!this.enterState) return null;
    const reduced = this.app.reduceEffects === true;
    const progress = clamp01(this.enterState.elapsed / ENTER_SECONDS);
    return {
      kind: 'enter', screen: this.enterState.screen, progress,
      alpha: progress, offsetY: reduced ? 0 : SLIDE_PX * (1 - progress),
    };
  }

  // The fading-out screen, or null. Both can run at once (replace), so they are separate.
  exitInfo() {
    if (!this.exitState) return null;
    const progress = clamp01(this.exitState.elapsed / EXIT_SECONDS);
    return { kind: 'exit', screen: this.exitState.screen, progress, alpha: 1 - progress, offsetY: 0 };
  }

  // The running transition (the entering one if both run), or null.
  get transition() {
    return this.enterInfo() ?? this.exitInfo();
  }

  push(screen) {
    this.screens.push(screen);
    screen.enter?.(this.context);
    this.enterState = { screen, elapsed: 0 };
  }

  pop() {
    const screen = this.popRaw();
    if (screen) this.exitState = { screen, elapsed: 0 };
    return screen;
  }

  // Removes the top screen without starting a transition.
  popRaw() {
    const screen = this.screens.pop();
    screen?.exit?.();
    if (this.enterState?.screen === screen) this.enterState = null;
    return screen;
  }

  replace(screen) {
    this.pop();
    this.push(screen);
  }

  // Drops every screen above the bottom one (the title), like ScreenManager.ReturnToTitle. No transition.
  returnToTitle() {
    while (this.screens.length > 1) this.popRaw();
    this.finishTransitions();
  }

  clear() {
    while (this.screens.length > 0) this.popRaw();
    this.finishTransitions();
  }

  // Ends any running transition at once.
  finishTransitions() {
    this.enterState = null;
    this.exitState = null;
  }

  tick(dt) {
    if (this.enterState) {
      this.enterState.elapsed += dt;
      if (this.enterState.elapsed >= ENTER_SECONDS) this.enterState = null;
    }
    if (this.exitState) {
      this.exitState.elapsed += dt;
      if (this.exitState.elapsed >= EXIT_SECONDS) this.exitState = null;
    }
  }

  // dtMs in milliseconds, passed to the top screen unchanged. Input is ignored while a transition runs
  // (the screen gets NO_ACTIONS, but its timers still advance).
  update(dtMs, actions) {
    const blocked = this.transitioning;
    this.tick(dtMs / 1000);
    this.top?.update(dtMs, blocked ? NO_ACTIONS : actions, this.context);
  }

  // Draws from the lowest non-overlay screen up to the top, as ScreenManager.Draw does, then any fading-out screen.
  draw(ctx, ui) {
    const enter = this.enterInfo();
    const exit = this.exitInfo();
    if (this.screens.length > 0) {
      let first = this.screens.length - 1;
      while (first > 0 && this.screens[first].isOverlay) first--;
      for (let i = first; i < this.screens.length; i++) {
        const screen = this.screens[i];
        const entering = enter !== null && enter.screen === screen;
        this.drawOne(ctx, ui, screen, entering ? enter.alpha : 1, entering ? enter.offsetY : 0);
      }
    }
    if (exit) this.drawOne(ctx, ui, exit.screen, exit.alpha, 0);
  }

  // The BACK chip (touch-design §4), on top of whatever the screen drew. Separate from draw() because in the column
  // layout it sits outside the 790x570 field, which main.js clips while the screens draw. Touch mode only.
  drawChrome(ctx, ui) {
    if (!this.showsBack(this.top)) return;
    const pressed = this.press !== null && !this.press.cancelled && this.press.region.id === 'back';
    ui.backChip(this.backRect(), pressed);
  }

  showsBack(screen) {
    return !!screen?.hasBack && this.app.lastInput === 'touch';
  }

  drawOne(ctx, ui, screen, alpha, offsetY) {
    ctx.save();
    ctx.globalAlpha = alpha;
    if (offsetY !== 0) ctx.translate(0, offsetY);
    screen.draw(ctx, ui);
    ctx.restore();
  }

  // Runs the top screen's hit region under (x, y). Returns true if one was hit. Ignored during a transition.
  tap(x, y) {
    if (this.transitioning) return false;
    const hit = this.regionAt(x, y);
    if (!hit) return false;
    this.activate(hit);
    return true;
  }

  // --- Touch: press, move, lift, cancel (touch-design §4) -------------------------------------------------------

  // The top screen's regions, with the BACK chip first when the screen has a back action.
  regionsOf(top) {
    const own = top?.hitRegions ? top.hitRegions() : [];
    return this.showsBack(top) ? [{ id: 'back', action: 'back', ...this.backRect() }, ...own] : own;
  }

  backRect() {
    return this.app.backRect ?? { x: 0, y: 0, w: 116, h: 44 };
  }

  regionAt(x, y) {
    const top = this.top;
    if (!top) return null;
    return this.regionsOf(top).find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? null;
  }

  activate(region) {
    if (region.action === 'back') this.back();
    else this.top?.tap?.(region.id, this.context);
  }

  // Rows and buttons act when the finger lifts inside the region it went down on. Sliding off cancels.
  // type: 'down' | 'move' | 'up' | 'cancel'. Returns true when a region was activated (on 'up').
  pointer(type, x, y) {
    if (type === 'down') {
      this.noteInput('touch');
      if (this.transitioning) return false;
      const hit = this.regionAt(x, y);
      if (!hit) return false;
      this.press = { screen: this.top, region: hit, cancelled: false };
      this.top.pressedRegion = hit.id;
      return true;
    }
    if (!this.press) return false;
    const press = this.press;
    if (type === 'move') {
      if (this.regionAt(x, y)?.id !== press.region.id) press.cancelled = true;
      press.screen.pressedRegion = press.cancelled ? null : press.region.id;
      return true;
    }
    if (type === 'up') {
      const hit = !press.cancelled && press.screen === this.top && this.regionAt(x, y)?.id === press.region.id;
      this.clearPress();
      if (hit) this.activate(press.region);
      return hit;
    }
    if (type === 'cancel') this.clearPress();
    return false;
  }

  clearPress() {
    if (this.press) this.press.screen.pressedRegion = null;
    this.press = null;
  }

  // The BACK action: the screen's onBack if it has one (Pause resumes, GameOver goes to the title), else pop.
  back() {
    const top = this.top;
    if (!top?.hasBack) return false;
    if (top.onBack) top.onBack(this.context);
    else this.pop();
    return true;
  }

  // Called by main.js on keyboard input ('keys') and by touch ('touch'). Drives the hint lines (app.lastInput).
  noteInput(source) {
    this.app.lastInput = source;
  }
}

G.ScreenStack = ScreenStack;
G.Screens = Object.assign(G.Screens ?? {}, {});
G.ScreenTransitions = Object.freeze({ ENTER_SECONDS, EXIT_SECONDS, SLIDE_PX });
})();
