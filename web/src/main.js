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

// --- Canvas: backing store in device pixels; logical 790x570 scaled uniformly and centred (GuardianGame.LogicalToWindow).
let view = { s: 1, ox: 0, oy: 0, dpr: 1 };
function resize() {
  const dpr = globalThis.devicePixelRatio || 1;
  const cssW = innerWidth, cssH = innerHeight;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const s = Math.min(canvas.width / C.screenWidth, canvas.height / C.screenHeight);
  view = { s, ox: (canvas.width - C.screenWidth * s) / 2, oy: (canvas.height - C.screenHeight * s) / 2, dpr };
}
addEventListener('resize', resize);
resize();

// Client (CSS px) -> logical coordinates, for pointer input.
const toLogical = (clientX, clientY) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((clientX - r.left) * view.dpr - view.ox) / view.s, y: ((clientY - r.top) * view.dpr - view.oy) / view.s };
};

// --- Services.
const audio = new G.GameAudio(G.EffectsData);
const input = new G.Input({
  keyTarget: globalThis,
  pointer: { target: canvas, regions: [], toLogical },   // touch controls (regions) are a later extra
  onFirstInput: () => audio.unlock(),
});
const store = G.createBrowserStore();
const scores = G.HighScoreTable.load(store);
const settings = G.Settings.load(store);
const effects = new G.EffectsDirector(G.EffectsConfig.fromData(G.EffectsData));
// On-screen buttons for gameplay: shown on a coarse (touch-first) pointer or after the first touch.
// ?touch forces them on (desktop testing and screenshots).
const touch = new G.TouchControls(params.has('touch') ? { touched: true } : {});
touch.attach(canvas);

// Reduce effects: the saved setting if the player chose one, else the system's prefers-reduced-motion.
// Applies to the particles/shake/flashes (EffectsDirector) and to the screen transitions (ScreenStack).
const motionQuery = (() => { try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null; } catch { return null; } })();
function applyReduceEffects() {
  const reduce = settings.reduceEffects ?? motionQuery?.matches ?? false;
  effects.reduceEffects = reduce;
  app.reduceEffects = reduce;
}
motionQuery?.addEventListener?.('change', applyReduceEffects);   // follows the system while no setting is saved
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
  // NameEntry and GameOver call this: clear down to the title, then push a fresh game.
  startGame(pilot) {
    stack.returnToTitle();
    stack.push(new G.GameplayScreen(app, { input, audio, effects, renderer, touch }, pilot));
  },
  quit() {},                          // unreachable while canQuit is false
  openUrl(url) {
    globalThis.open?.(url, '_blank', 'noopener');
  },
};

applyReduceEffects();

const topIs = (cls) => !!cls && stack?.top instanceof cls;
const gameplayOnTop = () => topIs(G.GameplayScreen) && !stack.top.sim.isGameOver;

// Pointer taps go to the top screen's hit regions (menu rows, buttons, any-key screens).
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();                     // a click unlocks audio too
  if (!stack) return;
  const p = toLogical(e.clientX, e.clientY);
  stack.tap(p.x, p.y);
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  input.reset();
  if (gameplayOnTop()) stack.top.pause(stack.context);
});

let lastRegions = null;

// One frame. Only the top screen updates (and moves the backdrop); effects run on every screen except pause.
function update(frameMs) {
  const dt = frameMs / 1000;
  stack.update(frameMs, input.actions());            // the stack and its screens take milliseconds
  if (!topIs(G.GameplayScreen)) input.sample();   // keep the sim latch empty while the sim is not stepping

  // Touch buttons only during live gameplay; their regions feed the input's pointer source (touch.js note).
  touch.setActive(gameplayOnTop());
  const regions = touch.regions();
  if (regions !== lastRegions) { input.setPointerRegions(regions); lastRegions = regions; }

  const paused = topIs(G.Screens.PauseScreen);
  audio.setPaused(paused);
  effects.update(dt, paused);         // explosions keep playing behind the game-over panel
  if (topIs(G.Screens.TitleScreen)) audio.ensureMusic();   // music on the title, restarting after a game over
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);              // letterbox bars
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
    HighScoresScreen: 'highScores', AboutScreen: 'about', HowToPlayScreen: 'howToPlay' };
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
