(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core/Simulation/GameSimulation.cs (plus its InputState, IRandomSource, CollisionMode and
// GameOptions). The whole game, with no rendering, audio or DOM dependency. Positions are integer world pixels
// (0..playfieldWidth x 0..playfieldHeight).
//
// Timing: the original runs independent Win32 timers. The simulation keeps one accumulator per timer (ship step,
// shot move, rock move, spawn, fire repeat, fire cooldown), each firing every GameConfig.effectiveTimerMs of its
// requested period, so it is deterministic for any caller dt. A timer that is (re)started by an input edge (ship
// direction change, fire press) begins counting on the NEXT update. See docs/port-design.md for the per-tick order.
const { GameConfig, EnemyCatalog, OriginalCollision, PlayerProgress, GameEvents: E, SplitSide } = G;

// --- InputState ------------------------------------------------------------------------------------------------
// Held-key state for one update: a plain object { left, right, fire }. Any source (keyboard, pointer/touch
// buttons, gamepad) can produce one; extra fields are ignored. Edge handling (e.g. pause toggle) is the caller's
// job: use togglePause(). Missing fields count as not held.
G.InputState = Object.freeze({
  none: Object.freeze({ left: false, right: false, fire: false }),
  of: ({ left = false, right = false, fire = false } = {}) => Object.freeze({ left: !!left, right: !!right, fire: !!fire }),
});

// --- Random sources ----------------------------------------------------------------------------------------------
// IRandomSource: any object with next(minInclusive, maxInclusive) returning a uniform integer in that range.
// Original: randnum(lo, hi) (RANDOM.CPP). Tests pass a scripted source; the game uses SeededRandom.

// mulberry32: a small, fast 32-bit PRNG. Deterministic for a given seed (System.Random's sequence can't be
// reproduced in JS, so seeds do not match the .NET build).
G.SeededRandom = class SeededRandom {
  constructor(seed = (Math.random() * 0x100000000) >>> 0) {
    this.seed = seed >>> 0;
    this.state = this.seed;
  }

  // Uniform float in [0, 1).
  nextFloat() {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Uniform integer in [minInclusive, maxInclusive].
  next(minInclusive, maxInclusive) {
    return minInclusive + Math.floor(this.nextFloat() * (maxInclusive - minInclusive + 1));
  }
};

// --- Options -----------------------------------------------------------------------------------------------------
// Which hit-test the simulation uses.
G.CollisionMode = Object.freeze({
  Original: 'Original',          // faithful original tests (OriginalCollision): coarse, one-sided shot test
  PreciseAabb: 'PreciseAabb',    // rectangle overlap of real hitboxes (sprite size shrunk by the definition's inset)
});

// Tunable behaviour of one simulation. Defaults are the "modern" settings.
G.GameOptions = Object.freeze({
  defaults: Object.freeze({
    collision: G.CollisionMode.PreciseAabb,
    respawnDelaySeconds: 1.2,      // ship hidden this long after a hit; the game keeps running (art spec)
    invulnerabilitySeconds: 1.5,   // after respawn (art spec)
    playerName: '',
  }),
  of: (overrides = {}) => Object.freeze({ ...G.GameOptions.defaults, ...overrides }),
});

const { roundHalfEven, idiv } = G;

// .NET TimeSpan resolution: 100 ns ticks. The C# simulation sees dt.TotalMilliseconds and dt.TotalSeconds of a
// TimeSpan; quantising the same way keeps the floating-point sums identical to the C# build.
const TICKS_PER_MS = 10000;
const TICKS_PER_SECOND = 10000000;

G.GameSimulation = class GameSimulation {
  // Creates a new game (equivalent of NewGame: level 1, 3 lives, one rock spawned immediately).
  // options: GameOptions.of({...}) or a partial object; random: an IRandomSource (default: a new SeededRandom).
  constructor(options = {}, random = new G.SeededRandom()) {
    this.options = G.GameOptions.of(options);
    this._random = random;
    this.newGame();
  }

  // --- State (read-only views for the renderer) -----------------------------------------------------------------
  get ship() { return this._ship; }
  get enemies() { return this._enemies; }
  get shots() { return this._shots; }
  get progress() { return this._progress; }   // score, level, lives and miss counter
  get shotsFired() { return this._shotsFired; }
  get hits() { return this._hits; }

  // Integer percent, hits*100/shots, or 0 before the first shot (Guardian.cpp:245). Unlike the original it is
  // always current and reset by newGame().
  get accuracy() { return this._shotsFired > 0 ? idiv(this._hits * 100, this._shotsFired) : 0; }

  get isPaused() { return this._paused; }
  get isGameOver() { return this._gameOver; }

  // --- Control ----------------------------------------------------------------------------------------------------

  // While paused, update() advances nothing (shots, ship, timers and invulnerability all freeze) and returns no events.
  togglePause() { this._paused = !this._paused; }

  // Resets everything for a new game (score 0, level 1, lives 3, accuracy counters 0, field empty plus one spawned
  // rock). Pause is off.
  newGame() {
    this._enemies = [];
    this._shots = [];
    this._events = [];
    this._ship = new G.Ship();
    this._progress = new PlayerProgress();
    this._nextId ??= 0;
    this._shotsFired = this._hits = 0;
    this._paused = this._gameOver = false;
    this._shipAcc = this._shotAcc = this._rockAcc = this._spawnAcc = this._cooldownAcc = this._repeatAcc = 0;   // ms
    this._shipDir = 0;
    this._shipX = 0;     // Precise mode: exact ship offset in sub-pixels; ship.move is its rounded value
    this._holdMs = 0;    // Precise mode: time the current direction has been held (acceleration timer)
    this._prevFire = this._waiting = this._repeating = false;
    this._spawnEnemy();  // WM_CREATE / NewGame create one rock at once (Guardian.cpp:203, :702)
  }

  // Advances the game by dtMs milliseconds, firing each internal timer as many times as its effective period fits,
  // and returns the events raised (empty when paused or game over). A new array each call.
  // A zero or negative dt returns at once without reading input, so a press delivered with dt = 0 is lost.
  // Ends the run now, as if the last life had been lost (issue #21: QUIT TO MENU and other mid-game quits). Returns
  // the normal GameOver event with the score, level and accuracy so far, so the caller shows the game-over screen and
  // the score can reach the high-score table. Works while paused; no events if the game is already over.
  endRun() {
    this._events = [];
    if (this._gameOver) return this._events;
    this._gameOver = true;
    this._events.push(E.GameOver(this._progress.score, this._progress.level, this.accuracy));
    return this._events;
  }

  update(dtMs, input = G.InputState.none) {
    this._events = [];
    if (this._paused || this._gameOver || !(dtMs > 0)) return this._events;
    const ticks = Math.round(dtMs * TICKS_PER_MS);
    if (ticks <= 0) return this._events;
    const ms = ticks / TICKS_PER_MS;
    const held = { left: !!input.left, right: !!input.right, fire: !!input.fire };

    // Respawn/invulnerability first, so a hit raised later in this update is not counted down by this update's dt.
    this._tickShipTimers(ticks / TICKS_PER_SECOND);
    this._stepShip(ms, held);
    this._fire(ms, held);
    this._moveShots(ms);
    if (!this._moveRocks(ms)) return this._events;   // game over
    this._spawn(ms);
    return this._events;
  }

  // ===== 1. Ship step ================================================================================================

  _stepShip(ms, input) {
    const dir = input.left === input.right ? 0 : input.left ? -1 : 1;
    const precise = this.options.collision === G.CollisionMode.PreciseAabb;
    if (dir !== this._shipDir) {
      this._shipDir = dir;
      this._shipAcc = 0;
      this._holdMs = 0;
      // Precise: a press moves one step at once. Original: the timer starts counting next update.
      if (precise && dir !== 0 && this._ship.isAlive) this._moveShipPrecise(dir * GameConfig.preciseShipStepPx);
      return;
    }
    if (dir === 0 || !this._ship.isAlive) return;

    if (precise) {
      // Per ship tick (15.625 ms), like the timer: the hold time advances and the multiplier is sampled once per
      // tick, so the result depends only on total time, not on how the caller splits it into updates.
      this._shipAcc += ms;
      const tick = GameConfig.effectiveTimerMs(GameConfig.preciseShipTimerMs);
      while (this._shipAcc >= tick) {
        this._shipAcc -= tick;
        this._holdMs += tick;
        const speed = GameConfig.preciseShipSpeedPxPerSec * GameConfig.preciseShipSpeedMultiplier(this._holdMs);
        this._moveShipPrecise(dir * speed * tick / 1000.0);
      }
      return;
    }

    this._shipAcc += ms;
    const period = GameConfig.shipTickMs;
    while (this._shipAcc >= period) {
      this._shipAcc -= period;
      if (dir < 0 && GameConfig.canShipMoveLeft(this._ship.move)) this._ship.move -= GameConfig.shipStepPx;
      else if (dir > 0 && GameConfig.canShipMoveRight(this._ship.move)) this._ship.move += GameConfig.shipStepPx;
    }
  }

  // Precise mode: moves the ship by a sub-pixel delta, clamped; the integer ship.move is rounded from it
  // (C# Math.Round: ties to even).
  _moveShipPrecise(delta) {
    this._shipX = GameConfig.clampPreciseShipMove(this._shipX + delta);
    this._ship.move = roundHalfEven(this._shipX);
  }

  // ===== 2. Fire =====================================================================================================

  _fire(ms, input) {
    const pressed = input.fire && !this._prevFire;
    this._prevFire = input.fire;
    if (!input.fire) this._repeating = false;

    if (pressed) {
      // Keydown: ignored during the cooldown flag (Guardian.cpp:310).
      if (!this._waiting && this._ship.isAlive) {
        this._fireShot();
        this._waiting = true;
        this._cooldownAcc = 0;
        this._repeating = true;
        this._repeatAcc = 0;
      }
      return;   // timers start counting next update
    }

    if (this._waiting) {
      this._cooldownAcc += ms;
      if (this._cooldownAcc >= GameConfig.shotCooldownTickMs) this._waiting = false;   // WAIT_FIRE one-shot
    }

    if (this._repeating && input.fire) {
      this._repeatAcc += ms;
      const period = GameConfig.shotRepeatTickMs;
      while (this._repeatAcc >= period) {
        this._repeatAcc -= period;
        if (this._ship.isAlive) this._fireShot();
      }
    }
  }

  _fireShot() {
    const shot = new G.Shot({ id: this._nextId++, x: GameConfig.shotX(this._ship.move), y: GameConfig.shotStartY });
    this._shots.push(shot);
    this._shotsFired++;
    this._events.push(E.ShotFired(shot.id, shot.x, shot.y));
  }

  // ===== 3. Shot move + hit test =====================================================================================

  _moveShots(ms) {
    this._shotAcc += ms;
    const period = GameConfig.shotTickMs;
    while (this._shotAcc >= period) {
      this._shotAcc -= period;
      for (let i = 0; i < this._shots.length; i++) {
        const s = this._shots[i];
        if (s.y > 0) s.y -= GameConfig.shotPxPerTick;     // Shot.cpp:34-38
        else { this._shots.splice(i, 1); i--; }
      }
      this._shotHitTest();
    }
  }

  _shotHitTest() {
    const original = this.options.collision === G.CollisionMode.Original;
    for (let i = 0; i < this._shots.length; i++) {
      const e = this._findEnemyHitBy(this._shots[i], original);
      if (e < 0) continue;

      this._shots.splice(i, 1);
      i--;
      this._hits++;
      this._destroyEnemy(e);
      if (original) return;                               // one scoring shot per tick (Shots.cpp:111)
    }
  }

  _findEnemyHitBy(shot, original) {
    for (let e = 0; e < this._enemies.length; e++) {
      const en = this._enemies[e];
      const hit = original
        ? OriginalCollision.shotHitsRock(shot.x, shot.y, en.x, en.y, en.width, en.hitHeight)
        : overlap(shot.x, shot.y, GameConfig.shotWidth, GameConfig.shotHeight, preciseRect(en));
      if (hit) return e;
    }
    return -1;
  }

  _destroyEnemy(index) {
    const en = this._enemies[index];
    const points = en.definition.points;
    this._events.push(E.EnemyDestroyed(en.id, en.definition.type, en.x, en.y, points));

    if (en.definition.splitsWhenHit) {
      const left = new G.Enemy({ id: this._nextId++, definition: EnemyCatalog.SplitHalf, split: SplitSide.Left, x: en.x - GameConfig.splitHalfOffsetX, y: en.y });
      const right = new G.Enemy({ id: this._nextId++, definition: EnemyCatalog.SplitHalf, split: SplitSide.Right, x: en.x + GameConfig.splitHalfOffsetX, y: en.y });
      this._enemies.splice(index, 1, left, right);
      this._events.push(E.RockSplit(en.id, en.x, en.y, left.id, right.id));
    } else {
      this._enemies.splice(index, 1);
    }
    this._score(this._progress.addScore(points));
  }

  // ===== 4. Rock move, misses, ship collision, life check =========================================================

  // Returns false if the game ended.
  _moveRocks(ms) {
    this._rockAcc += ms;
    for (;;) {
      const period = GameConfig.moveTickMsAtLevel(this._progress.level);
      if (this._rockAcc < period) return true;
      this._rockAcc -= period;
      if (!this._rockTick()) return false;
    }
  }

  _rockTick() {
    const step = GameConfig.movePxAtLevel(this._progress.level);
    const vulnerable = this._ship.isAlive && !this._ship.isInvulnerable;

    for (let i = 0; i < this._enemies.length; i++) {
      const en = this._enemies[i];

      if (OriginalCollision.isMissed(en.y, en.hitHeight)) {               // Rock.cpp:93
        let penalty = 0;
        if (vulnerable) {
          penalty = en.definition.points * GameConfig.missPenaltyMultiplier;
          this._score(this._progress.registerMiss(en.definition.points));
        }
        this._events.push(E.EnemyMissed(en.id, en.definition.type, en.x, en.y, penalty));
        this._enemies.splice(i--, 1);
        continue;
      }

      const move = step + en.definition.speedBonusPx;
      if (en.definition.movesHorizontally) en.x += move;                  // aliens: left to right only
      else {
        en.y += move;
        if (en.split === SplitSide.Left) en.x -= move;                    // Rock.cpp:121-142
        else if (en.split === SplitSide.Right) en.x += move;
      }

      if (en.x > GameConfig.playfieldWidth || en.x + en.width < 0) {
        this._events.push(E.EnemyLeftField(en.id));
        this._enemies.splice(i--, 1);
      }
    }

    let shipHit = false;
    if (vulnerable) shipHit = this._findEnemyHittingShip() >= 0;   // the colliding enemy stays until the clear so FieldCleared lists it

    const byMisses = !shipHit;
    if (!vulnerable || !this._progress.resolveTick(shipHit)) return true;   // one life check per tick (Guardian.cpp:593)

    this._events.push(E.FieldCleared(this._enemies.map((e) => G.ClearedEnemy(e.id, e.definition.type, e.x, e.y))));
    this._enemies = [];                                                     // Guardian.cpp:599
    this._ship.isAlive = false;
    this._ship.move = 0;
    this._shipX = this._holdMs = 0;   // the acceleration multiplier resets on death
    this._ship.respawnRemaining = this.options.respawnDelaySeconds;
    this._events.push(E.ShipHit(byMisses, this._progress.lives));
    if (this._progress.isGameOver) {
      this._gameOver = true;
      this._events.push(E.GameOver(this._progress.score, this._progress.level, this.accuracy));
      return false;
    }
    return true;
  }

  _findEnemyHittingShip() {
    const original = this.options.collision === G.CollisionMode.Original;
    for (let i = 0; i < this._enemies.length; i++) {
      const en = this._enemies[i];
      const hit = original
        ? OriginalCollision.rockHitsShip(en.x, en.y, en.width, en.hitHeight, this._ship.left)
        : overlap(this._ship.left, this._ship.top, GameConfig.shipWidth, GameConfig.shipHeight, preciseRect(en));
      if (hit) return i;
    }
    return -1;
  }

  // ===== 5. Spawn ====================================================================================================

  _spawn(ms) {
    this._spawnAcc += ms;
    for (;;) {
      const period = GameConfig.spawnIntervalMs(this._progress.level);
      if (this._spawnAcc < period) return;
      this._spawnAcc -= period;
      this._spawnEnemy();
    }
  }

  _spawnEnemy() {
    const roll = this._random.next(1, 100);                // Rock.cpp:15
    const def = EnemyCatalog.pick(this._progress.level, roll);
    let x, y;
    if (def.movesHorizontally) { x = GameConfig.alienSpawnX; y = GameConfig.alienSpawnY; }
    else {
      const { min, max } = GameConfig.spawnXRange(def.width);
      x = this._random.next(min, max);
      y = 0;
    }
    this._enemies.push(new G.Enemy({ id: this._nextId++, definition: def, x, y }));
  }

  // ===== 6. Ship respawn / invulnerability ===========================================================================

  _tickShipTimers(seconds) {
    const ship = this._ship;
    if (!ship.isAlive) {
      ship.respawnRemaining -= seconds;
      if (ship.respawnRemaining <= 0) {
        ship.isAlive = true;
        this._holdMs = 0;   // and on respawn
        ship.respawnRemaining = 0;
        ship.invulnerableRemaining = this.options.invulnerabilitySeconds;
        this._events.push(E.ShipRespawned());
      }
    } else if (ship.invulnerableRemaining > 0) {
      ship.invulnerableRemaining = Math.max(0, ship.invulnerableRemaining - seconds);
    }
  }

  // ===== test hooks (internal in C#, visible to the tests through InternalsVisibleTo) ===============================

  // Adds an enemy of `type` (an EnemyType) at world (x, y) with no random roll. For tests only.
  addEnemyForTest(type, x, y) {
    const enemy = new G.Enemy({ id: this._nextId++, definition: EnemyCatalog.get(type), x, y });
    this._enemies.push(enemy);
    return enemy;
  }

  // Adds points through the simulation's own scoring path, so level-up events are raised. For tests only.
  // Returns its own array; it does not touch the array the previous update() returned.
  addScoreForTest(points) {
    const events = [];
    this._score(this._progress.addScore(points), events);
    return events;
  }

  // ===== helpers =====================================================================================================

  _score(ups, target = this._events) {
    for (const up of ups) {
      target.push(E.LevelReached(up.newLevel));
      if (up.extraLife) target.push(E.ExtraLife(up.newLevel, this._progress.lives));
      if (up.rockSpeedUp) target.push(E.RockSpeedUp(up.newLevel));
    }
  }
};

function preciseRect(e) {
  const d = e.definition;
  return { x: e.x + d.inset.left, y: e.y + d.inset.top, w: d.preciseWidth, h: d.preciseHeight };
}

function overlap(ax, ay, aw, ah, b) {
  return ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y;
}
})();
