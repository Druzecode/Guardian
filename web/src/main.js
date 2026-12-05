(function () {
'use strict';
// Entry point: canvas scaling (DPR + letterbox), the per-frame loop, the services, and the screen stack
// (src/screens/ScreenStack.js) with the title at the bottom. The game itself is G.GameplayScreen (src/gameplay.js),
// a non-overlay screen, so the pause and game-over overlays draw over it. Browser only; loaded last by index.html.
const G = (globalThis.Guardian ??= {});
const C = G.GameConfig;

const VERSION = '2.0.0';              // shown on About; the latest release tag (the .NET build shows its assembly version)
const MAX_FRAME_MS = 250;             // no catch-up burst after a hidden tab or a breakpoint
const params = new URLSearchParams(location.search);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// --- Canvas: one full-window canvas, backing store in device pixels. G.Layout (src/layout.js) decides where the
// logical 790x570 game goes (centred, beside the touch-control columns, above the deck) and where the controls go.
let view = { s: 1, ox: 0, oy: 0, dpr: 1 };
let layoutNow = null;
function applyLayout(layout) {
  layoutNow = layout;
  const dpr = globalThis.devicePixelRatio || 1;
  canvas.style.width = `${layout.width}px`;
  canvas.style.height = `${layout.height}px`;
  canvas.width = Math.round(layout.width * dpr);
  canvas.height = Math.round(layout.height * dpr);
  const c = layout.canvas;
  view = { s: c.scale * dpr, ox: c.x * dpr, oy: c.y * dpr, dpr };
  touch?.setLayout(layout);
  nameInput?.updateRect();
}

// Client (CSS px) -> logical coordinates, for menu taps.
const toLogical = (clientX, clientY) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((clientX - r.left) * view.dpr - view.ox) / view.s, y: ((clientY - r.top) * view.dpr - view.oy) / view.s };
};

// --- Services.
const audio = new G.GameAudio(G.EffectsData);
const input = new G.Input({ keyTarget: globalThis, onFirstInput: () => audio.unlock() });
const store = G.createBrowserStore();
const scores = G.HighScoreTable.load(store);
const settings = G.Settings.load(store);
const effects = new G.EffectsDirector(G.EffectsConfig.fromData(G.EffectsData));
// On-screen buttons for gameplay (src/touch.js): a touch device is a coarse pointer, or one where a touch was seen.
// ?touch forces touch mode (desktop testing). They are an Input source, drawn in screen space after the game.
const touch = new G.TouchControls(params.has('touch') ? { touched: true } : {});
touch.attach(canvas, input);

// Layout, recomputed on resize / orientationchange / visualViewport resize. ?insets=top,right,bottom,left overrides
// the safe-area insets (testing on a desktop, where env() is 0).
const insetsParam = params.get('insets')?.split(',').map(Number);
// Name entry with the device keyboard (src/nameInput.js). While its input has focus the layout is held, so the
// soft keyboard's visualViewport resize does not move the canvas (touch-design §5).
let layout = null;
const nameInput = new G.NameInput({
  getCanvasRect: () => { const c = layoutNow.canvas; return { left: c.x, top: c.y, width: c.w, height: c.h }; },
  onKeyboardOpen: () => layout?.hold(true),
  onKeyboardClosed: () => layout?.hold(false),
});
layout = new G.LayoutWatcher({
  touchDevice: () => touch.touchDevice,
  swap: () => settings.touchSwap === true,
  insetsOverride: insetsParam?.length === 4 ? { top: insetsParam[0], right: insetsParam[1], bottom: insetsParam[2], left: insetsParam[3] } : null,
  onChange: applyLayout,
});

// Last input device, for the screens' hints (app.lastInput) and the hybrid rule: a hardware key hides the touch
// controls until the next touch. Keys typed into the name <input> (the soft keyboard sends keydowns too) don't count.
addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA)$/.test(e.target?.tagName ?? '')) return;
  touch.noteKey();
  app.lastInput = 'keyboard';
});

// Audio unlock: iOS counts the END of a gesture (touchend / click) as the activation, so unlock there too.
// These stay for the whole page on purpose: iOS can re-suspend the AudioContext after a call or backgrounding, and
// unlock() then has to run again on the next gesture. Once running, unlock() is a cheap no-op.
canvas.addEventListener('pointerup', () => audio.unlock());
addEventListener('touchend', () => audio.unlock(), { passive: true });
addEventListener('click', () => audio.unlock());
audio.setMuted(settings.muted);

// Fullscreen (touch-design §6): where the browser has it (Android Chrome, iPadOS; not iPhone Safari). Entering also
// tries to lock landscape, which only Android allows; a refusal is ignored.
const fullscreen = {
  get supported() { return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled); },
  get active() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  toggle() {
    try {
      if (this.active) {
        (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
        return;
      }
      const el = document.documentElement;
      const p = (el.requestFullscreen ?? el.webkitRequestFullscreen)?.call(el);
      Promise.resolve(p).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    } catch { /* not allowed here */ }
  },
};

// Reduce effects: the saved setting if the player chose one, else the system's prefers-reduced-motion.
// Applies to the particles/shake/flashes (EffectsDirector) and to the screen transitions (ScreenStack).
const motionQuery = (() => { try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null; } catch { return null; } })();
function applyReduceEffects() {
  const reduce = settings.reduceEffects ?? motionQuery?.matches ?? false;
  effects.reduceEffects = reduce;
  app.reduceEffects = reduce;
}
// Follows the system while no setting is saved. Lives as long as the page, so it is never removed.
motionQuery?.addEventListener?.('change', applyReduceEffects);
let renderer = null;
let ui = null;
let stack = null;

// The context the screens see (ScreenStack.js integration note).
const app = {
  scores,
  settings,
  backdrop: null,                     // set once the renderer exists
  version: VERSION,
  canQuit: false,                     // a browser tab cannot close itself: the title hides QUIT
  reduceEffects: false,               // set by applyReduceEffects()
  lastInput: touch.touchDevice ? 'touch' : 'keyboard',   // 'touch' | 'keyboard': which hints the screens show
  nameInput,                          // NameEntryScreen: the device keyboard on touch
  get layout() { return layoutNow; }, // G.Layout result: canvas, columns, deck, controls, chips (CSS px)
  get touchDevice() { return touch.touchDevice; },
  // The BACK chip in logical coordinates (ScreenStack.backRect), from the layout's chip position.
  get backRect() { return layoutNow?.chips ? G.Layout.toLogicalRect(layoutNow, layoutNow.chips.back) : undefined; },
  // NameEntry and GameOver call this: clear down to the title, then push a fresh game. On a touch device the first
  // game opens with the controls overlay (touch-design §6), once.
  startGame(pilot) {
    stack.returnToTitle();
    stack.push(new G.GameplayScreen(app, { input, audio, effects, renderer, touch }, pilot));
    if (touch.touchDevice && !settings.touchTutorialSeen) {
      settings.setFlag('touchTutorialSeen', true);
      stack.push(new G.Screens.ControlsOverlayScreen(app));
    }
  },
  // How to play: SHOW CONTROLS OVERLAY.
  showControlsOverlay() { stack.push(new G.Screens.ControlsOverlayScreen(app)); },
  // Settings screen side effects.
  applyReduceEffects: () => applyReduceEffects(),
  applyAudio: () => audio.setMuted(settings.muted),
  applyLayout: () => layout.update(),
  fullscreen,
  quit() {},                          // unreachable while canQuit is false
  openUrl(url) {
    globalThis.open?.(url, '_blank', 'noopener');
  },
};

applyReduceEffects();

const topIs = (cls) => !!cls && stack?.top instanceof cls;
const gameplayOnTop = () => topIs(G.GameplayScreen) && !stack.top.sim.isGameOver;

// Title chips (touch-design §6): SOUND, and FULLSCREEN where supported. Touch mode on the title only. CSS px.
function titleChips() {
  if (!layoutNow?.chips || app.lastInput !== 'touch' || !topIs(G.Screens.TitleScreen) || stack.transitioning) return [];
  const out = [{ id: 'sound', rect: layoutNow.chips.sound }];
  if (fullscreen.supported) out.push({ id: 'fullscreen', rect: layoutNow.chips.fullscreen });
  return out;
}
const chipAt = (x, y) => titleChips().find(({ rect: r }) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? null;
function activateChip(id) {
  if (id === 'fullscreen') { fullscreen.toggle(); return; }
  // SOUND: drawn muted until audio is unlocked; the first tap is a guaranteed unlock (and unmutes), later taps mute.
  if (!audio.unlocked) { audio.unlock(); settings.setFlag('muted', false); }
  else settings.setFlag('muted', !settings.muted);
  audio.setMuted(settings.muted);
}

// Pointer input for menus. Mouse: a press activates at once, as before. Touch and pen (touch-design §4): the press
// shows the pressed style, the lift inside the same region activates, sliding off cancels (ScreenStack.pointer).
// Presses on the gameplay touch controls are theirs, and the rotate prompt blocks everything.
let menuPointer = null;   // { id: pointerId, chip: id | null } for the touch press being tracked
const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();                     // a click unlocks audio too
  if (e.pointerType !== 'mouse') app.lastInput = 'touch';
  if (!stack || e.guardianTouchControl || layoutNow?.kind === 'rotate') return;
  const p = toLogical(e.clientX, e.clientY);
  if (e.pointerType === 'mouse') { stack.tap(p.x, p.y); return; }
  if (menuPointer) return;            // one menu finger at a time
  const c = local(e);
  const chip = chipAt(c.x, c.y);
  menuPointer = { id: e.pointerId, chip: chip?.id ?? null, pressed: chip?.id ?? null };
  if (!chip) stack.pointer('down', p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  if (!menuPointer || e.pointerId !== menuPointer.id) return;
  if (menuPointer.chip) { const c = local(e); menuPointer.pressed = chipAt(c.x, c.y)?.id === menuPointer.chip ? menuPointer.chip : null; return; }
  const p = toLogical(e.clientX, e.clientY);
  stack?.pointer('move', p.x, p.y);
});
canvas.addEventListener('pointerup', (e) => {
  if (!menuPointer || e.pointerId !== menuPointer.id) return;
  const mp = menuPointer;
  menuPointer = null;
  if (mp.chip) { const c = local(e); if (chipAt(c.x, c.y)?.id === mp.chip) activateChip(mp.chip); return; }
  const p = toLogical(e.clientX, e.clientY);
  stack?.pointer('up', p.x, p.y);
});
canvas.addEventListener('pointercancel', (e) => {
  if (!menuPointer || e.pointerId !== menuPointer.id) return;
  menuPointer = null;
  stack?.pointer('cancel', 0, 0);
});

// Auto-pause (touch-design §4): a hidden page or a blurred window pauses a running game.
const autoPause = () => {
  input.reset();
  if (gameplayOnTop()) stack.top.pause(stack.context);
};
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
addEventListener('blur', () => { if (touch.touchDevice) autoPause(); });   // desktop: unchanged (hidden page only)

let lastTouchDevice = touch.touchDevice;
let clock = 0;

// One frame. Only the top screen updates (and moves the backdrop); effects run on every screen except pause.
function update(frameMs) {
  const dt = frameMs / 1000;
  clock += dt;
  if (touch.touchDevice !== lastTouchDevice) { lastTouchDevice = touch.touchDevice; layout.update(); }   // first touch

  // Rotate prompt (portrait phone): pauses a running game and blocks every input until the device is turned.
  const rotate = layoutNow?.kind === 'rotate';
  nameInput.root.style.visibility = rotate ? 'hidden' : '';     // the prompt covers the DOM name field too
  if (rotate) {
    if (gameplayOnTop()) stack.top.pause(stack.context);
    input.actions(); input.sample();
    touch.setActive(false);
    audio.setPaused(true);
    effects.update(dt, true);
    return;
  }

  stack.update(frameMs, input.actions());            // the stack and its screens take milliseconds
  if (!topIs(G.GameplayScreen)) input.sample();   // keep the sim latch empty while the sim is not stepping

  // Touch buttons only during live gameplay; dimmed while the sim ignores them (resume grace, ship respawning).
  // The controls overlay shows them too, glowing and labelled, but they take no input there.
  const tutorial = !!stack.top?.showsTouchTutorial;
  touch.setTutorial(tutorial);
  touch.setActive(gameplayOnTop() || tutorial);
  touch.setDisabled(gameplayOnTop() && stack.top.controlsDisabled);

  const paused = topIs(G.Screens.PauseScreen);
  audio.setPaused(paused);
  effects.update(dt, paused);         // explosions keep playing behind the game-over panel
  if (topIs(G.Screens.TitleScreen)) audio.ensureMusic();   // music on the title, restarting after a game over
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (layoutNow?.kind === 'rotate') {                           // opaque, over everything (menus included)
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    const gameRunning = stack.screens.some((sc) => sc instanceof G.GameplayScreen && !sc.sim.isGameOver);
    G.drawRotatePrompt(ctx, layoutNow.width, layoutNow.height, { time: clock, paused: gameRunning, reduce: app.reduceEffects });
    return;
  }
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);              // letterbox bars / control columns
  ctx.setTransform(view.s, 0, 0, view.s, view.ox, view.oy);
  ctx.imageSmoothingEnabled = true;                             // modern 2x art: linear filtering (art-direction 2.3a)
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, C.screenWidth, C.screenHeight); ctx.clip();   // shake must not draw into the bars
  stack.draw(ctx, ui);
  if (params.has('debug')) {
    const line = `audio: ${audio.mode}   storage: ${store.persistent ? 'localStorage' : 'memory'}   ${location.protocol.replace(':', '')}`;
    renderer.text(line, 774, 562, G.Render.fonts.mono(10), 'rgba(127,147,181,0.7)', 'right');
  }
  ctx.restore();
  stack.drawChrome(ctx, ui);                                    // BACK chip: may sit in the column, so unclipped
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);            // screen space (CSS px) for the touch controls
  touch.draw(ctx);
  for (const { id, rect } of titleChips()) {
    const pressed = menuPointer?.pressed === id;
    if (id === 'sound') G.drawTouchChip(ctx, rect, settings.muted || !audio.unlocked ? 'SOUND OFF' : 'SOUND ON', { on: !settings.muted && audio.unlocked, pressed });
    else G.drawTouchChip(ctx, rect, 'FULLSCREEN', { on: fullscreen.active, pressed });
  }
}

// Frame-time stats: work = update + draw time per frame (what we control); interval = time between rAF callbacks.
const perf = {
  frames: 0, workSum: 0, workMax: 0, intervalSum: 0, slow: 0,
  record(workMs, intervalMs) {
    this.frames++; this.workSum += workMs; this.intervalSum += intervalMs;
    if (workMs > this.workMax) this.workMax = workMs;
    if (workMs > 8) this.slow++;
  },
  reset() { this.frames = this.workSum = this.workMax = this.intervalSum = this.slow = 0; },
  get summary() {
    const n = Math.max(1, this.frames);
    return { frames: this.frames, avgWorkMs: this.workSum / n, maxWorkMs: this.workMax, avgIntervalMs: this.intervalSum / n, framesOver8ms: this.slow };
  },
};

// Screen name for the debug handle: TitleScreen -> 'title', GameplayScreen -> 'playing' (or 'gameover' once the
// game has ended and its panel is up), PauseScreen -> 'paused', and so on.
function screenName() {
  const top = stack?.top;
  if (!top) return 'loading';
  if (top instanceof G.GameplayScreen) return top.sim.isGameOver ? 'ending' : 'playing';
  const names = { TitleScreen: 'title', NameEntryScreen: 'nameEntry', PauseScreen: 'paused', GameOverScreen: 'gameover',
    HighScoresScreen: 'highScores', AboutScreen: 'about', HowToPlayScreen: 'howToPlay',
    SettingsScreen: 'settings', ControlsOverlayScreen: 'controlsOverlay' };
  return names[top.constructor.name] ?? top.constructor.name;
}

// Read-only handle for debugging in the console and for the headless end-to-end check.
G.App = Object.freeze({
  get state() { return screenName(); },
  get sim() { return stack?.screens.findLast((s) => s instanceof G.GameplayScreen)?.sim ?? null; },
  get scores() { return scores.entries; },
  get stack() { return stack; },
  // Texture name -> loaded (naturalWidth > 0), for checks such as the About avatar.
  get textures() {
    return Object.fromEntries(Object.entries(textures.images).map(([k, img]) => [k, img.complete && img.naturalWidth > 0]));
  },
  audio,
  store,
  effects,
  perf,
  touch,
  get layout() { return layoutNow; },
  get reduceEffects() { return app.reduceEffects; },
});

let last = null;
function frame(now) {
  const frameMs = Math.min(now - (last ?? now), MAX_FRAME_MS);
  last = now;
  const t0 = performance.now();
  update(frameMs);
  draw();
  perf.record(performance.now() - t0, frameMs);
  requestAnimationFrame(frame);
}

// Start once the textures and fonts are in (or after a timeout: missing files are skipped, fonts fall back).
const fontsReady = document.fonts
  ? Promise.all([document.fonts.load(`14px "Share Tech Mono"`), document.fonts.load(`700 18px "Orbitron"`)]).catch(() => {})
  : Promise.resolve();
const textures = G.Render.loadTextures();
const timeout = new Promise((r) => setTimeout(r, 3000));
Promise.race([Promise.all([textures.ready, fontsReady]), timeout]).then(() => {
  renderer = new G.Render.Renderer(ctx, textures.images);
  ui = new G.Ui(ctx, textures.images);
  app.backdrop = renderer.backdrop;
  stack = new G.ScreenStack(app);
  stack.push(new G.Screens.TitleScreen(app));
  audio.ensureMusic();                // starts on the first input (autoplay rules)
  // Dev/test hook: ?autostart begins a game at once with the last pilot (headless screenshots).
  if (params.has('autostart')) app.startGame(settings.lastPilot || 'PILOT');
  requestAnimationFrame(frame);
});
})();
