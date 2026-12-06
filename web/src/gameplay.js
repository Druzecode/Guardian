(function () {
'use strict';
// The game itself as a screen on the ScreenStack: port of Guardian.Game/Screens/GameplayScreen.cs. It is NOT an
// overlay, so the pause and game-over overlays draw over the frozen game, and returnToTitle() removes it.
// It steps G.GameSimulation at the fixed timer tick, feeds the events to audio and effects, and pushes the
// junior's PauseScreen and GameOverScreen (which records the score itself).
const G = (globalThis.Guardian ??= {});
const C = G.GameConfig;

const STEP_MS = C.timerTickMs;            // one Windows timer tick: every sim timer period is a whole number of these
const RESUME_GRACE_MS = 500;              // GameplayScreen.StartResumeGrace / ui-spec 5
const GAME_OVER_DELAY_MS = 1000;          // effects.json GameOver screen_transition delayMs: let the ship explosion play

class GameplayScreen {
  // deps: { input, audio, effects, renderer }. pilot: the name from name entry.
  constructor(app, deps, pilot) {
    this.app = app;
    this.deps = deps;
    this.pilot = pilot;
    this.sim = new G.GameSimulation({ playerName: pilot });
    this.acc = 0;
    this.grace = 0;
    this.overMs = 0;
    this.time = 0;                        // seconds; GameplayScreen._time (beam pulse)
    this.overShown = false;
    this.fireBlocked = true;              // the key that started the game may still be down: ignore fire until released
    deps.effects.reset();
    deps.audio.ensureMusic();
    deps.input.sample();                  // drop taps from the menus
  }

  get isOverlay() { return false; }

  // Touch controls are drawn dimmed while the sim ignores them: the resume grace and the respawn delay.
  get controlsDisabled() { return this.grace > 0 || !this.sim.ship.isAlive; }

  // PauseScreen onResume: the sim waits 500 ms after resuming, as the original did.
  startResumeGrace() {
    this.grace = RESUME_GRACE_MS;
    this.acc = 0;
  }

  pause(app) {
    app.nav.push(new G.Screens.PauseScreen(this.app, {
      onResume: () => this.startResumeGrace(),
      onQuit: (app) => this.endRun(app), // the pause has closed; end the run here (issue #21)
    }));
  }

  // QUIT TO MENU (issue #21): ends the run as if the last life was lost. The sim emits the normal GameOver event
  // (music stops, effects react) and the game-over screen opens at once, with no explosion to wait for. It records
  // the score and leads on to name entry for a top-5 score, exactly as after a normal game over.
  endRun(app) {
    const events = this.sim.endRun();
    if (events.length === 0) return;
    this.deps.audio.handle(events);
    this.deps.effects.handle(events, this.sim);
    this.showGameOver(app);
  }

  // dtMs in milliseconds (ScreenStack convention).
  update(dtMs, actions, app) {
    const { input, audio, effects, renderer } = this.deps;
    const ms = dtMs;
    this.time += dtMs / 1000;             // advances whenever the screen updates, as _time does in .NET
    renderer.backdrop.update(dtMs / 1000);   // Backdrop works in seconds

    if (this.sim.isGameOver) {            // waiting for the game-over panel; effects keep playing
      input.sample();
      this.overMs += ms;
      if (!this.overShown && this.overMs >= GAME_OVER_DELAY_MS) this.showGameOver(app);
      return;
    }
    if (actions.pause) { this.pause(app); return; }
    if (this.grace > 0) { this.grace -= ms; input.sample(); return; }

    this.acc += ms;
    while (this.acc >= STEP_MS) {
      this.acc -= STEP_MS;
      let held = input.sample();
      if (this.fireBlocked) {
        if (held.fire) held = G.InputState.of({ ...held, fire: false });
        else this.fireBlocked = false;
      }
      effects.preUpdate(this.sim);
      const events = this.sim.update(STEP_MS, held);
      audio.handle(events);
      effects.handle(events, this.sim);
      if (this.sim.isGameOver) { this.acc = 0; break; }
    }
  }

  showGameOver(app) {
    this.overShown = true;
    const s = this.sim;
    app.nav.push(new G.Screens.GameOverScreen(this.app, {
      pilot: this.pilot, score: s.progress.score, level: s.progress.level,
      accuracy: s.accuracy, hits: s.hits, shots: s.shotsFired,
    }));
  }

  draw(ctx, ui) {
    this.deps.renderer.drawGameplay(this.sim, this.deps.effects, this.pilot, { time: this.time });
  }
}

G.GameplayScreen = GameplayScreen;
})();
