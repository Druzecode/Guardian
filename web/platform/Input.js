(function () {
'use strict';
// Input for the web build: keyboard and pointer/touch sources feeding one sim InputState and one set of menu actions.
// Ported from Guardian.Game/KeyInput.cs (held + pressed-this-frame + typed text) and the keys the screens read.
// Node-safe: nothing here touches window/document at load time. The event target is injected.
const G = (globalThis.Guardian ??= {});

// Key code (KeyboardEvent.code, layout independent) -> actions. Sources: the .NET Screens/*.cs key reads.
const KEY_ACTIONS = Object.freeze({
  ArrowLeft: Object.freeze(['left']),       // GameplayScreen.cs:55, GameOverScreen.cs:67
  ArrowRight: Object.freeze(['right']),     // GameplayScreen.cs:55, GameOverScreen.cs:68
  ArrowUp: Object.freeze(['up']),           // TitleScreen.cs:22, PauseScreen.cs:23
  ArrowDown: Object.freeze(['down']),       // TitleScreen.cs:21, PauseScreen.cs:23
  Space: Object.freeze(['fire']),           // GameplayScreen.cs:55
  Enter: Object.freeze(['confirm']),        // TitleScreen.cs:31, PauseScreen.cs:24, GameOverScreen.cs:74
  NumpadEnter: Object.freeze(['confirm']),
  Escape: Object.freeze(['back', 'pause']), // GameplayScreen.cs:39, PauseScreen.cs:18, TitleScreen.cs:25
  KeyP: Object.freeze(['pause']),           // GameplayScreen.cs:39, PauseScreen.cs:18
  Backspace: Object.freeze(['backspace']),  // NameEntryScreen.cs:30
  F2: Object.freeze(['toggleArt']),         // GameplayScreen.cs:37 (modern/classic art)
  // Web-only extras. The .NET build does not read these.
  KeyA: Object.freeze(['left']),
  KeyD: Object.freeze(['right']),
});

// anyKey: any fresh key or pointer press (the .NET AnyPressed() used by the About, GameOver, HighScores and HowToPlay screens).
const ACTIONS = Object.freeze(['left', 'right', 'fire', 'up', 'down', 'confirm', 'back', 'pause', 'toggleArt', 'backspace', 'anyKey']);

// Keys the game owns: suppress the browser's default (page scroll, Backspace navigation).
const isEditable = (target) => !!target && (target.isContentEditable === true ||
  /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName ?? ''));

// Keyboard source. Held = keys down right now. Presses and typed text go to the sink; the Input decides what to do with them.
class KeyboardSource {
  constructor(target, sink) {
    this.target = target;
    this.sink = sink;
    this.codes = new Set();
    this.listeners = [];
    this.on('keydown', (e) => this.onKeyDown(e));
    this.on('keyup', (e) => this.codes.delete(e.code));
    this.on('blur', () => this.sink.reset());   // nothing may stay held or latched when focus leaves the page
  }

  on(type, fn) {
    this.target.addEventListener(type, fn);
    this.listeners.push([type, fn]);
  }

  onKeyDown(e) {
    const actions = KEY_ACTIONS[e.code];
    const first = !e.repeat;
    if (actions) {
      if (!isEditable(e.target)) e.preventDefault?.();
      if (first) {
        this.codes.add(e.code);
        actions.forEach((a) => this.sink.press(a));
      }
    }
    // Typed text: single printable characters, no Ctrl/Alt/Meta chord.
    if (typeof e.key === 'string' && [...e.key].length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      this.sink.typed(e.key);
    }
    if (first) this.sink.anyKey();   // AnyPressed(): any fresh key press, not auto-repeat
  }

  held() {
    const out = new Set();
    for (const code of this.codes) for (const a of KEY_ACTIONS[code] ?? []) out.add(a);
    return out;
  }

  reset() {
    this.codes.clear();
  }

  destroy() {
    for (const [type, fn] of this.listeners) this.target.removeEventListener?.(type, fn);
    this.listeners = [];
  }
}

// Pointer/touch source. Regions are rectangles in logical (790x570) coordinates; a press inside a region holds that
// region's action until the pointer lifts. Each pointer id is tracked separately, so two fingers can hold two actions.
class PointerSource {
  // regions: [{ action, x, y, w, h }]. toLogical(clientX, clientY) -> { x, y } in logical coordinates.
  constructor(target, sink, { regions = [], toLogical = (x, y) => ({ x, y }) } = {}) {
    this.target = target;
    this.sink = sink;
    this.regions = regions.slice();
    this.toLogical = toLogical;
    this.pointers = new Map();   // pointerId -> action
    this.listeners = [];
    this.on('pointerdown', (e) => this.onDown(e));
    this.on('pointerup', (e) => this.pointers.delete(e.pointerId));
    this.on('pointercancel', (e) => this.drop(e.pointerId));
    // A touch that leaves the canvas is a cancelled gesture. A mouse keeps its hold until the button comes up.
    this.on('pointerleave', (e) => { if (e.pointerType !== 'mouse') this.drop(e.pointerId); });
  }

  // Releases a press that did not complete (cancelled gesture, e.g. the browser took over for scrolling).
  // Its tap is retracted too, so a swipe can't fire.
  drop(pointerId) {
    const action = this.pointers.get(pointerId);
    this.pointers.delete(pointerId);
    if (action) {
      this.sink.retract(action);
      this.sink.retract('anyKey');   // the press also counted as an any-key press
    }
  }

  on(type, fn) {
    this.target.addEventListener(type, fn);
    this.listeners.push([type, fn]);
  }

  // Replaces the regions (e.g. the touch buttons appear or go). Presses already held keep their action.
  setRegions(regions) {
    this.regions = regions.slice();
  }

  regionAt(x, y) {
    return this.regions.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? null;
  }

  onDown(e) {
    const p = this.toLogical(e.clientX, e.clientY);
    const region = this.regionAt(p.x, p.y);
    if (!region) return;
    e.preventDefault?.();
    this.pointers.set(e.pointerId, region.action);
    this.sink.press(region.action);
    this.sink.anyKey();
  }

  held() {
    return new Set(this.pointers.values());
  }

  reset() {
    this.pointers.clear();
  }

  destroy() {
    for (const [type, fn] of this.listeners) this.target.removeEventListener?.(type, fn);
    this.listeners = [];
  }
}

// Merges the sources. Two independent latches, because the sim steps at 60 Hz and the screens run per frame:
//   sample()  -> InputState for the sim. A tap since the last sample still counts (a tap cannot fall between steps).
//   actions() -> menu actions pressed since the last actions() call, plus typed text.
class Input {
  constructor({ keyTarget = null, pointer = null, onFirstInput = null } = {}) {
    this.stepTaps = new Set();
    this.frameTaps = new Set();
    this.typedBuffer = '';
    this.sawInput = false;
    this.onFirstInput = onFirstInput;
    this.sources = [];

    const sink = {
      press: (action) => this.press(action),
      retract: (action) => this.retract(action),
      typed: (ch) => { this.typedBuffer += ch; },
      anyKey: () => { this.press('anyKey'); this.markInput(); },
      reset: () => this.reset(),
    };
    if (keyTarget) this.sources.push(new KeyboardSource(keyTarget, sink));
    if (pointer?.target) this.sources.push(new PointerSource(pointer.target, sink, pointer));
  }

  // Replaces the pointer regions of every pointer source (touch buttons). Call it when the set can change.
  setPointerRegions(regions) {
    for (const s of this.sources) if (s instanceof PointerSource) s.setRegions(regions);
  }

  press(action) {
    if (!ACTIONS.includes(action)) return;
    this.stepTaps.add(action);
    this.frameTaps.add(action);
  }

  // Removes a tap that has not been read yet. A tap already consumed by sample()/actions() stays (it happened).
  retract(action) {
    this.stepTaps.delete(action);
    this.frameTaps.delete(action);
  }

  markInput() {
    if (this.sawInput) return;
    this.sawInput = true;
    this.onFirstInput?.();
  }

  // Held state of every source, merged. Only left/right/fire matter to the sim.
  held() {
    const out = new Set();
    for (const s of this.sources) for (const a of s.held()) out.add(a);
    return out;
  }

  sample() {
    const held = this.held();
    const taps = this.stepTaps;
    const pick = (a) => held.has(a) || taps.has(a);
    this.stepTaps = new Set();
    return G.InputState.of({ left: pick('left'), right: pick('right'), fire: pick('fire') });
  }

  actions() {
    const taps = this.frameTaps;
    const typed = this.typedBuffer;
    this.frameTaps = new Set();
    this.typedBuffer = '';
    const out = { typed };
    for (const a of ACTIONS) out[a] = taps.has(a);
    return Object.freeze(out);
  }

  // Call on window blur or when the page is hidden: nothing should stay held or latched.
  reset() {
    for (const s of this.sources) s.reset();
    this.stepTaps = new Set();
    this.frameTaps = new Set();
    this.typedBuffer = '';
  }

  destroy() {
    for (const s of this.sources) s.destroy();
    this.sources = [];
  }
}

G.Input = Input;
G.InputKeyMap = KEY_ACTIONS;
G.InputActions = ACTIONS;
})();
