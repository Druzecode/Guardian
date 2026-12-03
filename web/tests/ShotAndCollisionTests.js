(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/Simulation/ShotAndCollisionTests.cs. Test names and expected values kept from the C# suite.
// Shots: spawn, speed, fire timers, and hits in both collision modes. Spec: gameplay-reference.md §6.
const H = G.harness;
const { GameSimulation, CollisionMode, EnemyType, SplitSide, InputState } = G;
const { ScriptedRandom, advance, stepUntil, ofKind, single, ok, SmallRollValue, BigRollValue } = G.SimKit;

const FireHeld = InputState.of({ fire: true });
const LeftHeld = InputState.of({ left: true });
const RightHeld = InputState.of({ right: true });
const sim0 = (x, options = {}) => new GameSimulation(options, new ScriptedRandom(SmallRollValue, x));

// --- Spawn, speed, removal ---

H.test('Press_FiresImmediately_FromTheShipCentre', () => {
  const sim = sim0(100);
  const events = advance(sim, 1, FireHeld);
  const fired = single(ofKind(events, 'ShotFired'));
  H.eq([fired.x, fired.y], [389, 335]);                 // Guardian.cpp:636 (cx/2 - 6), Shot.cpp:19 (cy-175)
  const shot = single(sim.shots);
  H.eq([shot.x, shot.y], [389, 335]);
});

H.test('Shot_SpawnsWhereTheShipIsNow', () => {
  // Original movement (15 px steps), so the move is exactly -180.
  const sim = sim0(100, { collision: CollisionMode.Original });
  advance(sim, 1, LeftHeld);
  advance(sim, 562.5, LeftHeld);                        // twelve steps: move -180
  advance(sim, 1, FireHeld);
  H.eq(single(sim.shots).x, 209);                       // 389 - 180
});

H.test('Shot_MovesTwentyPixelsPerShotTick', () => {
  const sim = sim0(100);
  advance(sim, 1, FireHeld);
  advance(sim, 15.625);
  H.eq(single(sim.shots).y, 315);
  advance(sim, 15.625);
  H.eq(single(sim.shots).y, 295);
});

H.test('Shot_IsRemovedOnceItPassesTheTop', () => {
  const sim = sim0(100);
  advance(sim, 1, FireHeld);
  advance(sim, 1000);                                   // 64 shot ticks, far more than the ~18 to the top
  H.eq(sim.shots.length, 0);
});

// --- Fire timers ---

H.test('HoldingFire_RepeatsEvery406Point25Ms', () => {
  const sim = sim0(100);
  advance(sim, 1, FireHeld);                            // press: one shot at once
  advance(sim, 1000, FireHeld);                         // repeats at 406.25 and 812.5 ms
  H.eq(sim.shotsFired, 3);
});

H.test('PressDuringCooldown_IsIgnored', () => {
  const sim = sim0(100);
  advance(sim, 1, FireHeld);                            // shot 1
  advance(sim, 100);                                    // released
  advance(sim, 1, FireHeld);                            // at 101 ms, inside the 312.5 ms cooldown
  H.eq(sim.shotsFired, 1);
});

H.test('PressAfterCooldown_FiresAgain_AndMultipleShotsAreAllowed', () => {
  const sim = sim0(100);
  advance(sim, 1, FireHeld);
  advance(sim, 400);                                    // released; cooldown over
  const events = advance(sim, 1, FireHeld);
  single(ofKind(events, 'ShotFired'));
  H.eq(sim.shotsFired, 2);                              // no one-shot-at-a-time cap (gameplay-reference §6.1)
});

H.test('Accuracy_IsTheIntegerPercentOfShotsFired', () => {
  const sim = sim0(380);
  advance(sim, 1, FireHeld);                            // shot 1 hits the small rock near the top
  advance(sim, 1000, FireHeld);                         // shots 2 and 3 (repeats) hit nothing
  H.eq([sim.shotsFired, sim.hits, sim.accuracy], [3, 1, 33]);   // 1*100/3
});

// --- Hits, both modes ---

H.theory('Shot_DestroysASmallRock_AndScores', [[CollisionMode.Original], [CollisionMode.PreciseAabb]], (mode) => {
  const sim = sim0(380, { collision: mode });
  advance(sim, 1, FireHeld);
  const events = stepUntil(sim, (ev) => ofKind(ev, 'EnemyDestroyed').length > 0, 3000);
  const destroyed = single(ofKind(events, 'EnemyDestroyed'));
  H.eq([destroyed.type, destroyed.points], [EnemyType.SmallRock, 10]);
  H.eq(sim.progress.score, 10);
  H.eq([sim.hits, sim.accuracy], [1, 100]);
  H.eq(sim.shots.length, 0);                            // a hit removes the shot
  H.eq(sim.enemies.length, 0);
});

H.theory('LowRock_BottomAtOrBelowCyMinus155_IsShootableOnlyInPreciseMode',
  [[CollisionMode.PreciseAabb, true], [CollisionMode.Original, false]], (mode, expectHit) => {
    // Rock.cpp:163: the original refuses rocks whose bottom is at or below cy-155 (= 355). Precise mode does not.
    const sim = sim0(150, { collision: mode });
    // Hold left until the ship is at about -210, so the shot column is x ~179 (inside 150..200).
    let elapsed = 1;
    advance(sim, 1, LeftHeld);
    while (sim.ship.move > -210) {
      advance(sim, 1, LeftHeld);
      elapsed += 1;
    }
    advance(sim, 1);                                    // release left
    elapsed += 1;
    advance(sim, 9687.5 - elapsed);                     // rock reaches y 310 (bottom 355) at t = 9687.5 ms
    H.eq(sim.enemies[0].y, 310);

    const events = [...advance(sim, 1, FireHeld), ...advance(sim, 100)];
    H.eq(ofKind(events, 'EnemyDestroyed').some((d) => d.x === 150), expectHit);
  });

H.test('BigRock_HitNearTheTop_SplitsIntoTwoHalves_AndScores15', () => {
  const sim = new GameSimulation({}, new ScriptedRandom(BigRollValue, 300));
  advance(sim, 1, FireHeld);                            // shot at x 389 is inside the rock's 300..395
  const events = stepUntil(sim, (ev) => ofKind(ev, 'RockSplit').length > 0, 3000);

  // The big rock is both destroyed (scored) and split: both events come from the same hit.
  const destroyed = single(ofKind(events, 'EnemyDestroyed'));
  H.eq([destroyed.type, destroyed.points], [EnemyType.BigRock, 15]);
  const split = single(ofKind(events, 'RockSplit'));
  H.eq(split.enemyId, destroyed.enemyId);
  H.eq(split.x, 300);
  const left = single(sim.enemies, (e) => e.split === SplitSide.Left);
  const right = single(sim.enemies, (e) => e.split === SplitSide.Right);
  H.eq([split.leftHalfId, split.rightHalfId], [left.id, right.id]);
  ok(left.x <= 280 && right.x >= 320, 'halves created at x1 -20 / +20 (Rock.cpp:69-72)');
  H.eq([left.definition.width, left.hitHeight], [50, 40]);   // half: 50 wide, hit height 40 (Rock.cpp:78)
  H.eq(sim.progress.score, 15);                         // the big rock's own 15 points
});

// --- Misses ---

H.test('RockReachingTheMissLine_CostsTwiceItsPoints_AndIsRemoved', () => {
  const sim = sim0(100);
  const events = stepUntil(sim, (ev) => ofKind(ev, 'EnemyMissed').length > 0, 20000, undefined, 50);
  const miss = single(ofKind(events, 'EnemyMissed'));
  H.eq([miss.type, miss.penalty], [EnemyType.SmallRock, 20]);   // Rocks.cpp:72
  H.eq(sim.progress.score, -20);                        // scores may go negative
  H.eq([sim.progress.misses, sim.progress.lives], [1, 3]);
  ok(!sim.enemies.some((e) => e.id === miss.enemyId), 'missed rock removed');
});

H.test('Miss_IsCheckedBeforeTheRockMovesAgain', () => {
  // Rock.cpp:93 tests the bottom before the move: at y 435 (bottom 480) the next tick removes it at y 435.
  const sim = sim0(100);
  advance(sim, 13593.75);                               // 435 ticks of 31.25 ms
  H.eq(sim.enemies[0].y, 435);
  const miss = single(ofKind(advance(sim, 31.25), 'EnemyMissed'));
  H.eq(miss.y, 435);
});

H.test('TwoHalvesReachingTheMissLineOnOneTick_CountAsTwoMisses', () => {
  // Big rock hit at y 290 with the ship moved left and then right (so the drifting halves never meet the ship).
  const sim = new GameSimulation({}, new ScriptedRandom(BigRollValue, 130));
  advance(sim, 1, LeftHeld);
  advance(sim, 562.5, LeftHeld);                        // move -180: shot column x 209, inside 130..225
  advance(sim, 1);
  advance(sim, 8498);                                   // t = 9062.5 ms: rock at y 290
  H.eq(sim.enemies[0].y, 290);

  const hitEvents = stepUntil(sim, (ev) => ofKind(ev, 'RockSplit').length > 0, 3000, InputState.of({ right: true, fire: true }));
  single(ofKind(hitEvents, 'RockSplit'));

  const missEvents = stepUntil(sim, (ev) => ofKind(ev, 'EnemyMissed').length >= 2, 15000, RightHeld);
  H.eq(ofKind(missEvents, 'EnemyMissed').length, 2);
  H.eq([sim.progress.misses, sim.progress.lives], [2, 3]);
  H.eq(sim.progress.score, -25);                        // +15 for the big rock, -20 for each half
});

// --- Ship movement ---

H.test('Ship_MovesFifteenPixelsPerShipTick', () => {
  const sim = sim0(100, { collision: CollisionMode.Original });
  advance(sim, 1, LeftHeld);                            // the timer starts counting on the next update
  advance(sim, 468.75, LeftHeld);                       // ten 46.875 ms ticks
  H.eq([sim.ship.move, sim.ship.left], [-150, 206]);
});

H.test('Ship_StopsAtTheLeftAndRightClamps', () => {
  const sim = sim0(100);
  advance(sim, 1, LeftHeld);
  advance(sim, 3000, LeftHeld);
  H.eq(sim.ship.left, 11);                              // Guardian.cpp:556
  advance(sim, 1, RightHeld);
  advance(sim, 3000, RightHeld);
  H.eq(sim.ship.left, 701);                             // Guardian.cpp:562, the +39 check
});
})();
