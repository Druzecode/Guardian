(function () {
'use strict';
// Entry point: canvas scaling (DPR + letterbox), the fixed-step loop driving G.GameSimulation, and the minimal game
// flow (start -> playing <-> paused -> game over -> start/playing). Browser only; loaded last by index.html.
// Full screens (name entry, menus, high-score table) are P3; this flow is their placeholder.
const G = (globalThis.Guardian ??= {});
const C = G.GameConfig;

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

// Client (CSS px) -> logical coordinates, for the pointer source (touch controls are a later extra).
const toLogical = (clientX, clientY) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((clientX - r.left) * view.dpr - view.ox) / view.s, y: ((clientY - r.top) * view.dpr - view.oy) / view.s };
};

// --- Services.
const audio = new G.GameAudio(G.EffectsData);
const input = new G.Input({
  keyTarget: globalThis,
  pointer: { target: canvas, regions: [], toLogical },
  onFirstInput: () => audio.unlock(),
});
canvas.addEventListener('pointerdown', () => audio.unlock());   // a click unlocks audio even outside any region
const store = G.createBrowserStore();
const scores = G.HighScoreTable.load(store);
const settings = G.Settings.load(store);
const effects = new G.EffectsDirector(G.EffectsConfig.fromData(G.EffectsData));
let renderer = null;

// --- Game flow.
const STEP = C.timerTickMs;           // one Windows timer tick: every sim timer period is a whole number of these
const MAX_FRAME_MS = 250;             // no catch-up burst after a hidden tab or a breakpoint
const RESUME_GRACE_MS = 500;          // GameplayScreen.StartResumeGrace / ui-spec §5
const GAME_OVER_PANEL_DELAY_MS = 1000; // effects.json GameOver screen_transition delayMs: let the ship explosion play
const GAME_OVER_INPUT_DELAY_MS = 1600; // panel delay + 600 ms, so a held Space at the moment of death can't restart at once

let state = 'start';                  // 'start' | 'playing' | 'paused' | 'gameover'
let sim = null;
let acc = 0, grace = 0, pauseSel = 0, clock = 0;
let fireBlocked = false;              // after a start/restart: ignore fire until Space has been released once
let over = null;                      // game-over info

const pilotName = () => settings.lastPilot || 'PILOT';

function toStart() {
  state = 'start';
  audio.ensureMusic();                // music plays on the title (GuardianGame.Update: EnsureMusic on TitleScreen)
}

function newGame() {
  sim = new G.GameSimulation({ playerName: pilotName() });
  effects.reset();
  audio.ensureMusic();
  input.sample();                     // drop the Space tap that started the game...
  fireBlocked = true;                 // ...and the hold: the key is still down on the first steps, which would fire
  acc = 0; grace = 0;
  state = 'playing';
}

function gameOver() {
  const p = sim.progress;
  const place = scores.add(pilotName(), p.score);
  if (place > 0) scores.save();       // false = kept in memory only; nothing else to do
  over = { score: p.score, level: p.level, accuracy: sim.accuracy, hits: sim.hits, shots: sim.shotsFired, place, age: 0, ready: false };
  state = 'gameover';
}

function pause() { state = 'paused'; pauseSel = 0; }
function resume() { state = 'playing'; grace = RESUME_GRACE_MS; acc = 0; }

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'playing') pause();
  if (document.hidden) input.reset();
});

// One frame: menu actions, then fixed sim steps.
function update(frameMs) {
  const a = input.actions();
  switch (state) {
    case 'start':
      if (a.fire || a.confirm) newGame();
      break;
    case 'paused':
      if (a.pause || a.back) resume();
      else if (a.up || a.down) pauseSel = 1 - pauseSel;
      else if (a.confirm) { if (pauseSel === 0) resume(); else toStart(); }   // quit: no score recorded (ui-spec §5)
      break;
    case 'gameover':
      over.age += frameMs;
      over.ready = over.age >= GAME_OVER_INPUT_DELAY_MS;
      if (over.ready && (a.fire || a.confirm)) newGame();
      else if (over.ready && a.back) toStart();
      break;
    case 'playing':
      if (a.pause) { pause(); break; }
      if (grace > 0) { grace -= frameMs; input.sample(); break; }
      acc += frameMs;
      while (acc >= STEP) {
        acc -= STEP;
        effects.preUpdate(sim);
        let held = input.sample();
        if (fireBlocked) {
          if (held.fire) held = G.InputState.of({ ...held, fire: false });
          else fireBlocked = false;
        }
        const events = sim.update(STEP, held);
        audio.handle(events);
        effects.handle(events, sim);
        if (sim.isGameOver) { gameOver(); break; }
      }
      break;
  }
  if (state !== 'playing') { input.sample(); acc = 0; }   // keep the sim latch empty while the sim is not stepping

  const paused = state === 'paused';
  audio.setPaused(paused);
  effects.update(frameMs / 1000, paused);   // explosions keep playing behind the game-over panel
  renderer.backdrop.update(frameMs / 1000, paused ? 0.1 : 1);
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

  if (state === 'start') {
    const footer = `audio: ${audio.mode}   storage: ${store.persistent ? 'localStorage' : 'memory'}   ${location.protocol.replace(':', '')}`;
    renderer.drawStart(scores.entries, (clock / 1000) % 1, footer);
  } else {
    renderer.drawGameplay(sim, effects, pilotName());
    if (state === 'paused') renderer.drawPause(pauseSel);
    if (state === 'gameover' && over.age >= GAME_OVER_PANEL_DELAY_MS) renderer.drawGameOver(over);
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

// Read-only handle for debugging in the console and for the headless end-to-end check.
G.App = Object.freeze({
  get state() { return state; },
  get sim() { return sim; },
  get scores() { return scores.entries; },
  audio,
  store,
  effects,
  perf,
});

let last = null;
function frame(now) {
  const frameMs = Math.min(now - (last ?? now), MAX_FRAME_MS);
  last = now;
  clock += frameMs;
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
  toStart();
  // Dev/test hook: ?autostart begins a game at once (used for headless screenshots).
  if (new URLSearchParams(location.search).has('autostart')) newGame();
  requestAnimationFrame(frame);
});
})();
