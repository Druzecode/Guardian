(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core/GameConfig.cs. Citations (Rock.cpp:NN etc.) refer to the C++ original in Original/.
// Members are camelCase; the C# names map 1:1 (EffectiveTimerMs -> effectiveTimerMs).

// --- Timer model (GameConfig.cs:12-35) ---------------------------------------------------------
const timerTickMs = 15.625; // Windows default timer resolution (1000/64 ms)

// --- Playfield (GameConfig.cs:37-70) ----------------------------------------------------------
const screenWidth = 790;
const screenHeight = 570;
const playfieldWidth = 790;   // cx
const playfieldHeight = 510;  // cy
const playfieldTopOffset = screenHeight - playfieldHeight;

// cy-relative anchors (world y)
const shipTopY = playfieldHeight - 154;        // Player.cpp:36
const shipBandBottomY = playfieldHeight - 80;  // Rocks.cpp:247
const shotStartY = playfieldHeight - 175;      // Shot.cpp:19
const shotLowerLimitY = playfieldHeight - 155; // Rock.cpp:163
const missLineY = playfieldHeight - 30;        // Rock.cpp:93
const cargoTopY = playfieldHeight - 70;        // Guardian.cpp:235

// --- Lives / misses ---------------------------------------------------------------------------
const startingLives = 3;          // Player.cpp:19
const missesPerLife = 3;          // Guardian.cpp:593
const missPenaltyMultiplier = 2;  // Rocks.cpp:72

// --- Levels -----------------------------------------------------------------------------------
const pointsPerLevel = 250;       // deliberately changed from 500 (Player.cpp:73)
const maxLevel = 12;              // Player.cpp:74-75
const extraLifeEveryLevels = 4;   // Player.cpp:84-85
const speedUpEveryLevels = 3;     // Player.cpp:82-83, Guardian.cpp:265-269

// --- Enemy spawning ---------------------------------------------------------------------------
const initialSpawnIntervalMs = 3000; // Guardian.cpp:216
const spawnIntervalStepMs = 250;     // Guardian.cpp:263
const minSpawnIntervalMs = 500;      // Guardian.cpp:262
const spawnMarginX = 20;             // Rock.cpp:33, :43, :53
const alienSpawnX = 0;               // Rock.cpp:23-24
const alienSpawnY = 10;

// --- Rock motion ------------------------------------------------------------------------------
const initialMoveIntervalMs = 20;  // Guardian.cpp:215
const moveIntervalStepMs = 5;      // Guardian.cpp:268
const initialMovePx = 1;           // Rocks.cpp:17
const splitHalfOffsetX = 20;       // Rock.cpp:70, :72
const splitHalfHitHeight = 40;     // Rock.cpp:78

// --- Shots ------------------------------------------------------------------------------------
const shotTimerMs = 10;            // Guardian.cpp:219
const shotPxPerTick = 20;          // Shot.cpp:38
const shotWidth = 8;               // Shot.cpp:48
const shotHeight = 29;             // Shot.cpp:48
const shotOffsetX = -6;            // Guardian.cpp:636
const shotRepeatIntervalMs = 400;  // Guardian.cpp:312
const shotCooldownMs = 300;        // Guardian.cpp:310

// --- Player ship ------------------------------------------------------------------------------
const shipWidth = 74;              // Player.cpp:60, Rock.cpp:177
const shipHeight = 74;
const shipStepPx = 15;             // Globals.h:8
const shipTimerMs = 35;            // Guardian.cpp:288, :301
const shipCenterOffsetX = 39;      // Player.cpp:34

// Precise mode (modern only; Original keeps the constants above)
const preciseShipStepPx = 5;
const preciseShipTimerMs = 15;
const shipAccelDelayMs = 350;
const shipAccelRampMs = 450;
const shipAccelMaxMultiplier = 2.0;
const shipMinLeft = 11;            // Guardian.cpp:556
const shipMaxLeft = 701;           // Guardian.cpp:562

const GameConfig = {
  timerTickMs,
  screenWidth,
  screenHeight,
  playfieldWidth,
  playfieldHeight,
  playfieldTopOffset,
  shipTopY,
  shipBandBottomY,
  shotStartY,
  shotLowerLimitY,
  missLineY,
  cargoTopY,
  startingLives,
  missesPerLife,
  missPenaltyMultiplier,
  pointsPerLevel,
  maxLevel,
  extraLifeEveryLevels,
  speedUpEveryLevels,
  initialSpawnIntervalMs,
  spawnIntervalStepMs,
  minSpawnIntervalMs,
  spawnMarginX,
  alienSpawnX,
  alienSpawnY,
  initialMoveIntervalMs,
  moveIntervalStepMs,
  initialMovePx,
  splitHalfOffsetX,
  splitHalfHitHeight,
  shotTimerMs,
  shotPxPerTick,
  shotWidth,
  shotHeight,
  shotOffsetX,
  shotRepeatIntervalMs,
  shotCooldownMs,
  shipWidth,
  shipHeight,
  shipStepPx,
  shipTimerMs,
  shipCenterOffsetX,
  preciseShipStepPx,
  preciseShipTimerMs,
  shipAccelDelayMs,
  shipAccelRampMs,
  shipAccelMaxMultiplier,
  shipMinLeft,
  shipMaxLeft,

  // GameConfig.cs:44-46. Effective period of a timer requested at requestedMs: rounded UP to whole ticks.
  effectiveTimerMs(requestedMs) {
    return Math.ceil(requestedMs / timerTickMs) * timerTickMs;
  },

  get preciseShipSpeedPxPerSec() {
    return (preciseShipStepPx * 1000) / this.effectiveTimerMs(preciseShipTimerMs);
  },

  // GameConfig.cs:Precise mode. 1.0 until the hold delay, then linear to the maximum over the ramp.
  preciseShipSpeedMultiplier(holdMs) {
    const t = G.clamp((holdMs - shipAccelDelayMs) / shipAccelRampMs, 0.0, 1.0);
    return 1.0 + (shipAccelMaxMultiplier - 1.0) * t;
  },

  clampPreciseShipMove(move) {
    return G.clamp(move, shipMinLeft - this.shipLeft(0), shipMaxLeft - this.shipLeft(0));
  },

  shipLeft(move, cx = playfieldWidth) {
    return G.idiv(cx, 2) - shipCenterOffsetX + move;
  },

  canShipMoveLeft(move, cx = playfieldWidth) {
    return this.shipLeft(move, cx) > shipStepPx;
  },

  canShipMoveRight(move, cx = playfieldWidth) {
    return G.idiv(cx, 2) + shipCenterOffsetX + move < cx - shipStepPx;
  },

  shotX(move, cx = playfieldWidth) {
    return G.idiv(cx, 2) + move + shotOffsetX;
  },

  get shotTickMs() {
    return this.effectiveTimerMs(shotTimerMs);
  },
  get shipTickMs() {
    return this.effectiveTimerMs(shipTimerMs);
  },
  get shotRepeatTickMs() {
    return this.effectiveTimerMs(shotRepeatIntervalMs);
  },
  get shotCooldownTickMs() {
    return this.effectiveTimerMs(shotCooldownMs);
  },
  get shotSpeedPxPerSec() {
    return (shotPxPerTick * 1000) / this.shotTickMs;
  },
  get shipSpeedPxPerSec() {
    return (shipStepPx * 1000) / this.shipTickMs;
  },

  // GameConfig.cs LevelForScore: negative or sub-250 scores are level 1.
  levelForScore(score) {
    if (score < pointsPerLevel) return 1;
    return Math.min(G.idiv(score, pointsPerLevel) + 1, maxLevel);
  },

  grantsExtraLife(level) {
    return level % extraLifeEveryLevels === 0;
  },

  // 3000 ms, -250 per level, floor 500 (Guardian.cpp:262-263).
  spawnIntervalMs(level) {
    const steps = Math.max(level, 1) - 1;
    return Math.max(minSpawnIntervalMs, initialSpawnIntervalMs - steps * spawnIntervalStepMs);
  },

  // Number of speed-ups applied by this level (one per level divisible by 3).
  speedUps(level) {
    return G.idiv(Math.max(level, 1), speedUpEveryLevels);
  },

  movePxAtLevel(level) {
    return initialMovePx + this.speedUps(level);
  },

  moveIntervalMsAtLevel(level) {
    return initialMoveIntervalMs + this.speedUps(level) * moveIntervalStepMs;
  },

  moveTickMsAtLevel(level) {
    return this.effectiveTimerMs(this.moveIntervalMsAtLevel(level));
  },

  // px per MOVE_ROCK tick for an enemy: (speed + rspeed), Rock.cpp:102, :112.
  enemyPxPerTick(def, level) {
    return this.movePxAtLevel(level) + def.speedBonusPx;
  },

  enemySpeedPxPerSec(def, level) {
    return (this.enemyPxPerTick(def, level) * 1000) / this.moveTickMsAtLevel(level);
  },

  // Inclusive range for a spawned rock's x1 given its width (Rock.cpp:33).
  spawnXRange(width, cx = playfieldWidth) {
    return { min: spawnMarginX, max: cx - (width + spawnMarginX) };
  },
};

G.GameConfig = Object.freeze(GameConfig);
})();
