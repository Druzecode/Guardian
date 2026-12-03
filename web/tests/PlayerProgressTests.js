(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/PlayerProgressTests.cs. Test names kept from the C# suite.
const H = G.harness;
const { PlayerProgress, LevelUp, GameConfig: C } = G;

// Score thresholds are written in pointsPerLevel units (level L is reached at (L-1) * pointsPerLevel).
const P = C.pointsPerLevel;

H.test('StartsAtLevel1WithThreeLives', () => {
  const p = new PlayerProgress();
  H.eq([p.score, p.level, p.lives, p.misses], [0, 1, 3, 0]);
});

H.test('Level_IsAHighWaterMark_NoSecondLevelUpAfterScoreDropsAndRecovers', () => {
  const p = new PlayerProgress();
  const ups = p.addScore(2 * P);                       // level 3: speed-up, no extra life
  H.eq(ups, [LevelUp(2, false, false), LevelUp(3, false, true)]);

  H.eq(p.addScore(-P).length, 0);                      // score P: level stays 3
  H.eq(p.level, 3);
  H.eq(p.addScore(P).length, 0);                       // back to 2P: no second level-up
  H.eq([p.level, p.lives], [3, 3]);
});

H.test('MultiLevelJump_AppliesEveryCrossedLevelsEffects', () => {
  const p = new PlayerProgress();
  p.addScore(3 * P);                                   // level 4 (+1 life)
  H.eq([p.level, p.lives], [4, 4]);

  let ups = p.addScore(4 * P);                         // now level 8: crosses 5, 6, 7, 8
  H.eq(ups.map((u) => u.newLevel), [5, 6, 7, 8]);
  H.eq(ups.filter((u) => u.rockSpeedUp).map((u) => u.newLevel), [6]);   // speed-up at 6
  H.eq(ups.filter((u) => u.extraLife).map((u) => u.newLevel), [8]);     // life at 8
  H.eq([p.level, p.lives], [8, 5]);

  ups = p.addScore(4 * P);                             // now level 12: crosses 9, 10, 11, 12
  H.eq(ups.filter((u) => u.rockSpeedUp).map((u) => u.newLevel), [9, 12]);
  H.eq(ups.filter((u) => u.extraLife).map((u) => u.newLevel), [12]);
  H.eq([p.level, p.lives], [12, 6]);
  H.eq(p.addScore(10000).length, 0);                   // cap
});

H.test('ExtraLife_OnlyOnceAtEachExtraLifeLevel', () => {
  const p = new PlayerProgress();
  p.addScore(3 * P);                                   // level 4
  p.addScore(-P);
  p.addScore(P);                                       // drop and recover: nothing
  H.eq(p.lives, 4);
});

H.test('Misses_CostLifeOnlyWhenTheTickIsResolved', () => {
  const p = new PlayerProgress();
  p.registerMiss(10);
  p.registerMiss(15);
  H.eq(p.resolveTick(false), false);                   // 2 misses
  p.registerMiss(30);
  H.eq(p.resolveTick(false), true);                    // 3rd
  H.eq([p.lives, p.misses], [2, 0]);
  H.eq(p.score, -(10 + 15 + 30) * 2);                  // 2x points each; score may go negative
});

H.test('TwoMissesInOneTick_FromTwoPriorMisses_CostOneLifeAndResetToZero', () => {
  const p = new PlayerProgress();
  p.registerMiss(10);
  p.registerMiss(10);
  p.resolveTick(false);
  p.registerMiss(10);
  p.registerMiss(10);                                  // countLost = 4 in the same tick (original)
  H.eq(p.resolveTick(false), true);
  H.eq([p.lives, p.misses], [2, 0]);                   // one life, counter back to 0 (not 1)
});

H.test('MissPlusShipHitInTheSameTick_CostOneLife', () => {
  const p = new PlayerProgress();
  p.registerMiss(10);
  p.registerMiss(10);
  p.registerMiss(10);
  H.eq(p.resolveTick(true), true);
  H.eq([p.lives, p.misses], [2, 0]);
});

H.test('ShipHit_ResetsMissesFromBeforeTheHit', () => {
  const p = new PlayerProgress();
  p.registerMiss(10);
  p.registerMiss(10);
  H.eq(p.resolveTick(true), true);
  H.eq(p.misses, 0);
  p.registerMiss(10);
  H.eq(p.resolveTick(false), false);                   // needs 3 more
});

H.test('GameOver_WhenLivesReachZero', () => {
  const p = new PlayerProgress();
  p.resolveTick(true);
  p.resolveTick(true);
  H.eq(p.isGameOver, false);
  p.resolveTick(true);
  H.eq(p.isGameOver, true);
});
})();
