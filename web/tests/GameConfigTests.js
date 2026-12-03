(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/GameConfigTests.cs. Test names kept from the C# suite.
const H = G.harness;
const { GameConfig: C, EnemyCatalog } = G;

const P = C.pointsPerLevel;

H.theory('LevelForScore_IsScoreOverPointsPerLevelPlusOne_CappedAt12', [
  [-50, 1],
  [0, 1],
  [P - 1, 1],
  [P, 2],                 // exact multiples count as the higher level
  [2 * P - 1, 2],
  [2 * P, 3],
  [11 * P, 12],           // level 12 is reached at 11 steps
  [100000, 12],
], (score, expected) => H.eq(C.levelForScore(score), expected));

H.theory('SpawnInterval_StepsDownAndFloorsAt500', [
  [1, 3000],
  [2, 2750],
  [11, 500],
  [12, 500],
], (level, expected) => H.eq(C.spawnIntervalMs(level), expected));

H.test('SpawnIntervals_AreExactMultiplesOfTheTimerTick', () => {
  for (let level = 1; level <= C.maxLevel; level++) {
    const ms = C.spawnIntervalMs(level);
    H.eq(C.effectiveTimerMs(ms), ms, `level ${level}`);
  }
});

H.theory('ExtraLife_OnlyEveryFourthLevel', [
  [3, false],
  [4, true],
  [8, true],
  [12, true],
  [5, false],
], (level, expected) => H.eq(C.grantsExtraLife(level), expected));

// --- Timer rounding rule (pinned): periods round UP to whole 15.625 ms ticks ---

H.test('TimerTick_IsTheWindowsDefault', () => H.eq(C.timerTickMs, 15.625));

H.theory('EffectiveTimerMs_RoundsUpToWholeTicks', [
  [1, 15.625],
  [10, 15.625],    // MOVE_SHOTS
  [15, 15.625],
  [16, 31.25],     // just over one tick rounds up
  [20, 31.25],     // MOVE_ROCK L1-2
  [25, 31.25],
  [30, 31.25],
  [35, 46.875],    // MOVE_LEFT/RIGHT; MOVE_ROCK L9-11
  [40, 46.875],
  [300, 312.5],    // WAIT_FIRE
  [400, 406.25],   // SHOOT
  [250, 250],      // exact multiple (16 ticks) is unchanged
  [3000, 3000],
], (requested, expected) => H.near(C.effectiveTimerMs(requested), expected, 5e-7));

H.test('ShotAndShipSpeeds_UseEffectiveTicks', () => {
  H.eq(C.shotPxPerTick, 20);
  H.eq(C.shipStepPx, 15);
  H.near(C.shotSpeedPxPerSec, 1280.0);   // 20 px / 15.625 ms
  H.near(C.shipSpeedPxPerSec, 320.0);    // 15 px / 46.875 ms
});

// level, small/big px/s, comet px/s (original px per tick over the effective period)
H.theory('EnemySpeed_MatchesEffectiveOriginal', [
  [1, 32.0, 64.0],
  [2, 32.0, 64.0],
  [3, 64.0, 96.0],
  [5, 64.0, 96.0],
  [6, 96.0, 128.0],
  [8, 96.0, 128.0],
  [9, 256.0 / 3, 320.0 / 3],
  [11, 256.0 / 3, 320.0 / 3],
  [12, 320.0 / 3, 128.0],
], (level, rock, comet) => {
  H.near(C.enemySpeedPxPerSec(EnemyCatalog.SmallRock, level), rock);
  H.near(C.enemySpeedPxPerSec(EnemyCatalog.BigRock, level), rock);
  H.near(C.enemySpeedPxPerSec(EnemyCatalog.Comet, level), comet);
  H.near(C.enemySpeedPxPerSec(EnemyCatalog.Alien, level), comet);
});

H.theory('RockStepAndTimer_ByLevel', [
  [1, 1, 2, 20, 31.25],
  [3, 2, 3, 25, 31.25],
  [6, 3, 4, 30, 31.25],
  [9, 4, 5, 35, 46.875],
  [12, 5, 6, 40, 46.875],
], (level, px, cometPx, requestedMs, effectiveMs) => {
  H.eq(C.movePxAtLevel(level), px);
  H.eq(C.enemyPxPerTick(EnemyCatalog.Comet, level), cometPx);
  H.eq(C.moveIntervalMsAtLevel(level), requestedMs);
  H.near(C.moveTickMsAtLevel(level), effectiveMs);
});

// --- Sizes and anchors ---

H.test('ShipAndShotSizes_MatchTheOriginalBlits', () => {
  H.eq([C.shipWidth, C.shipHeight], [74, 74]);   // Player.cpp:60
  H.eq([C.shotWidth, C.shotHeight], [8, 29]);    // Shot.cpp:48
});

H.test('Playfield_AnchorsAreOriginalCyRelativeOffsets', () => {
  H.eq(C.playfieldHeight, 510);
  H.eq(C.playfieldTopOffset, 60);
  H.eq(C.screenHeight, C.playfieldTopOffset + C.playfieldHeight);
  H.eq(C.shipTopY, 356);
  H.eq(C.shipBandBottomY, 430);
  H.eq(C.shotStartY, 335);
  H.eq(C.shotLowerLimitY, 355);
  H.eq(C.missLineY, 480);
  H.eq(C.cargoTopY, 440);
  // Ship band is exactly the ship height.
  H.eq(C.shipHeight, C.shipBandBottomY - C.shipTopY);
});

H.test('ShipMovement_StopsAtTheOriginalLimits', () => {
  // Documented for cx = 790: left edge ends at 11, and at 701 on the right (Guardian.cpp:556-563).
  let move = 0;
  while (C.canShipMoveLeft(move)) move -= C.shipStepPx;
  H.eq(C.shipLeft(move), 11);

  move = 0;
  while (C.canShipMoveRight(move)) move += C.shipStepPx;
  H.eq(C.shipLeft(move), 701);
});

H.test('ShotSpawn_IsCentredOnTheShip', () => {
  const move = 30;
  // shot centre (x + 4) == ship centre (left + 37)
  H.eq(C.shipLeft(move) + 37, C.shotX(move) + 4);
});

H.test('SpawnXRange_UsesTheOriginalMargins', () => {
  H.eq(C.spawnXRange(50), { min: 20, max: 720 });    // cx - 70
  H.eq(C.spawnXRange(95), { min: 20, max: 675 });    // cx - 115
  H.eq(C.spawnXRange(40), { min: 20, max: 730 });    // cx - 60
});

H.test('FireTimers_AreRoundedUpToTicks_AndRepeatOutlastsCooldown', () => {
  // The original has no concurrent-shot cap; only these two timers limit fire.
  H.near(C.shotCooldownTickMs, 312.5);
  H.near(C.shotRepeatTickMs, 406.25);
  H.eq(C.shotRepeatTickMs > C.shotCooldownTickMs, true);
});
})();
