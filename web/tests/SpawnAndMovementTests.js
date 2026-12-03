(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/Simulation/SpawnAndMovementTests.cs. Test names and expected values kept from the C# suite.
// Spawn timing, spawn type and position, and per-type movement. Spec: gameplay-reference.md §2, §4.
const H = G.harness;
const { GameSimulation, GameConfig: C, EnemyType, SplitSide, InputState } = G;
const { ScriptedRandom, advance, stepUntil, ofKind, single, inRange, ok,
  SmallRollValue, BigRollValue, CometRollValue, AlienRollValue } = G.SimKit;

const FireHeld = InputState.of({ fire: true });
const make = (...script) => new GameSimulation({}, new ScriptedRandom(...script));

// --- Spawning ---

H.test('NewGame_SpawnsOneRockImmediately', () => {
  const sim = make(BigRollValue, 130);
  const rock = single(sim.enemies);
  H.eq(rock.definition.type, EnemyType.BigRock);
  H.eq([rock.x, rock.y], [130, 0]);
});

H.test('Spawn_ArrivesEveryThreeSecondsAtLevelOne', () => {
  const sim = make(SmallRollValue, 100, SmallRollValue, 200);
  advance(sim, 2999);
  H.eq(sim.enemies.length, 1);
  advance(sim, 1);                                      // 3000 ms exactly
  H.eq(sim.enemies.length, 2);
  H.eq(sim.enemies[1].x, 200);
});

H.test('Spawn_XRangeUsesTheOriginalMargins', () => {
  const random = new ScriptedRandom(BigRollValue, 300);
  new GameSimulation({}, random);
  // Rock.cpp:33-53: randnum(20, cx - (width + 20)); big rock width 95 gives 675.
  H.eq(random.requests[0], [1, 100]);
  H.eq(random.requests[1], [20, 675]);
});

H.test('Spawn_LevelTwoCanRollAComet_AndIntervalDropsTo2750', () => {
  const sim = make(SmallRollValue, 100, CometRollValue, 200);
  sim.progress.addScore(C.pointsPerLevel);              // level 2
  advance(sim, 2749);
  H.eq(sim.enemies.length, 1);
  advance(sim, 1);                                      // 2750 ms
  H.eq(sim.enemies.length, 2);
  H.eq(sim.enemies[1].definition.type, EnemyType.Comet);
  H.eq(sim.enemies[1].x, 200);
});

H.test('Spawn_AlienAppearsFromLevelFourAtFixedTopLeft_WithoutAPositionRoll', () => {
  const random = new ScriptedRandom(SmallRollValue, 100, AlienRollValue);
  const sim = new GameSimulation({}, random);
  sim.progress.addScore(3 * C.pointsPerLevel);          // level 4: interval 2250 ms
  advance(sim, 2249);
  H.eq(sim.enemies.length, 1);
  advance(sim, 1);
  const alien = sim.enemies[1];
  H.eq(alien.definition.type, EnemyType.Alien);
  H.eq([alien.x, alien.y], [0, 10]);                    // Rock.cpp:23-24
  H.eq(random.requests.length, 3);                      // constructor: roll + x; alien spawn: roll only
});

// --- Movement ---

H.test('SmallRock_FallsOnePixelPerRockTickAtLevelOne', () => {
  const sim = make(SmallRollValue, 100);
  advance(sim, 312.5);                                  // ten 31.25 ms ticks
  H.eq([sim.enemies[0].x, sim.enemies[0].y], [100, 10]);
});

H.test('Comet_FallsTwoPixelsPerTickAtLevelTwo', () => {
  const sim = make(SmallRollValue, 100, CometRollValue, 200);
  sim.progress.addScore(C.pointsPerLevel);
  advance(sim, 3000);                                   // the comet spawns at the end of this update
  const comet = single(sim.enemies, (e) => e.definition.type === EnemyType.Comet);
  H.eq(comet.y, 0);
  advance(sim, 312.5);
  H.eq(comet.y, 20);                                    // step = 1 + 1 comet bonus, ten ticks
});

H.test('RockStep_IncreasesToTwoPixelsAtLevelThree', () => {
  const sim = make(SmallRollValue, 100);
  sim.progress.addScore(2 * C.pointsPerLevel);          // level 3: 2 px per 31.25 ms
  advance(sim, 312.5);
  H.eq(sim.enemies[0].y, 20);
});

H.test('Alien_MovesLeftToRightAtItsStep_AndNeverDescends', () => {
  const sim = make(SmallRollValue, 100, AlienRollValue);
  sim.progress.addScore(3 * C.pointsPerLevel);          // level 4: alien step = 2 + 1 = 3 px per tick
  advance(sim, 2250);
  const alien = single(sim.enemies, (e) => e.definition.type === EnemyType.Alien);
  advance(sim, 312.5);                                  // ten ticks
  H.eq([alien.x, alien.y], [30, 10]);
});

H.test('Alien_LeavingTheRightEdge_IsRemovedWithoutAPenalty', () => {
  const sim = make(SmallRollValue, 100, AlienRollValue);
  sim.progress.addScore(3 * C.pointsPerLevel);
  advance(sim, 2250);
  const alien = single(sim.enemies, (e) => e.definition.type === EnemyType.Alien);

  const events = stepUntil(sim, (ev) => ofKind(ev, 'EnemyLeftField').length > 0, 15000);

  ok(ofKind(events, 'EnemyLeftField').some((e) => e.enemyId === alien.id), 'alien left the field');
  ok(!sim.enemies.some((e) => e.id === alien.id), 'alien removed');
  ok(!ofKind(events, 'EnemyMissed').some((e) => e.enemyId === alien.id), 'an alien is never a miss');
});

H.test('SplitHalves_DriftDiagonally_LeftDownLeftRightDownRight', () => {
  const sim = make(BigRollValue, 300);
  advance(sim, 1, FireHeld);                            // shot at x 389 lands inside the big rock near the top
  stepUntil(sim, (ev) => ofKind(ev, 'RockSplit').length > 0, 3000);
  const left = single(sim.enemies, (e) => e.split === SplitSide.Left);
  const right = single(sim.enemies, (e) => e.split === SplitSide.Right);
  const [lx, ly, rx, ry] = [left.x, left.y, right.x, right.y];

  advance(sim, 312.5);                                  // about ten move ticks

  const dy = left.y - ly;
  inRange(dy, 9, 11);                                   // +-1 tick for the accumulator phase
  H.eq([left.x, left.y], [lx - dy, ly + dy]);
  H.eq([right.x, right.y], [rx + dy, ry + dy]);
});
})();
