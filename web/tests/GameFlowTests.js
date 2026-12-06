(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/Simulation/GameFlowTests.cs. Test names and expected values kept from the C# suite.
// Ship hits, lives, respawn, pause, new game and game over. Spec: port-design.md; gameplay-reference.md §7-§8.
const H = G.harness;
const { GameSimulation, GameConfig: C, InputState } = G;
const { ScriptedRandom, advance, stepUntil, ofKind, single, ok, SmallRollValue } = G.SimKit;

const FireHeld = InputState.of({ fire: true });

H.test('ShipHit_ClearsEnemies_KeepsShots_AndRespawnsInvulnerable', () => {
  // A small rock at x 400 overlaps the ship (356..430) but not the shot column (389..397).
  const sim = new GameSimulation({}, new ScriptedRandom(SmallRollValue, 400));
  advance(sim, 9600);                                   // the rock is at y 307, about to enter the ship's band
  advance(sim, 1, FireHeld);                            // a shot is in flight when the ship is hit

  const events = stepUntil(sim, (ev) => ofKind(ev, 'ShipHit').length > 0, 3000);

  const hit = single(ofKind(events, 'ShipHit'));
  H.eq([hit.byMisses, hit.livesRemaining], [false, 2]); // a collision, not misses; 3 lives -> 2
  H.eq(sim.enemies.length, 0);                          // Guardian.cpp:599: all enemies cleared
  ok(sim.shots.length > 0, 'the player\'s shots are kept');
  ok(!sim.ship.isAlive, 'ship destroyed');

  const respawn = advance(sim, 1200);
  ok(respawn.some((e) => e.kind === 'ShipRespawned'), 'ShipRespawned raised');
  ok(sim.ship.isAlive, 'alive');
  ok(sim.ship.isInvulnerable, 'invulnerable');
  H.eq(sim.ship.move, 0);                               // ship re-centres (Guardian.cpp:597)

  advance(sim, 1500);
  ok(!sim.ship.isInvulnerable, 'invulnerability ended');
});

H.test('ThirdMiss_LosesALife_ByMisses_AfterTwoMissesKeepLives', () => {
  // Three small rocks at x 100, 200 and 300 (none overlaps the ship): misses at about 13.6, 16.6 and 19.6 s.
  const sim = new GameSimulation({}, new ScriptedRandom(SmallRollValue, 100, SmallRollValue, 200, SmallRollValue, 300));

  stepUntil(sim, (ev) => ofKind(ev, 'EnemyMissed').length > 0, 20000, undefined, 50);
  stepUntil(sim, (ev) => ofKind(ev, 'EnemyMissed').length > 0, 20000, undefined, 50);
  H.eq([sim.progress.misses, sim.progress.lives], [2, 3]);

  const events = stepUntil(sim, (ev) => ofKind(ev, 'ShipHit').length > 0, 20000, undefined, 50);

  const hit = single(ofKind(events, 'ShipHit'));
  H.eq([hit.byMisses, hit.livesRemaining], [true, 2]);
  H.eq(sim.progress.misses, 0);                         // the counter resets on any life loss
});

H.test('Pause_FreezesShotsShipEnemiesAndTimers', () => {
  const sim = new GameSimulation({}, new ScriptedRandom(SmallRollValue, 300));
  advance(sim, 1000);
  advance(sim, 1, FireHeld);
  const shotY = single(sim.shots).y;
  const rockY = sim.enemies[0].y;

  sim.togglePause();
  ok(sim.isPaused, 'paused');
  const events = advance(sim, 5000, InputState.of({ left: true, fire: true }));

  H.eq(events.length, 0);
  H.eq([single(sim.shots).y, sim.enemies[0].y, sim.ship.move, sim.shotsFired], [shotY, rockY, 0, 1]);

  sim.togglePause();
  advance(sim, 312.5);
  ok(sim.enemies[0].y > rockY, 'rock moves again after unpausing');
});

H.test('NewGame_ResetsScoreLivesAccuracyAndField', () => {
  const sim = new GameSimulation({}, new ScriptedRandom(SmallRollValue, 380));
  advance(sim, 1, FireHeld);
  stepUntil(sim, (ev) => ofKind(ev, 'EnemyDestroyed').length > 0, 3000);
  H.eq(sim.accuracy, 100);

  sim.newGame();

  H.eq([sim.progress.score, sim.progress.level, sim.progress.lives], [0, 1, 3]);
  H.eq([sim.shotsFired, sim.hits, sim.accuracy], [0, 0, 0]);
  H.eq(sim.enemies.length, 1);                          // one rock spawned at once
  H.eq(sim.shots.length, 0);
  ok(!sim.isPaused, 'not paused');
  ok(!sim.isGameOver, 'not game over');
});

H.test('GameOver_FollowsTheLastShipHit_AndNothingAdvancesAfterwards', () => {
  // Every spawn is a small rock on the ship, so each one costs a life.
  const sim = new GameSimulation({}, ScriptedRandom.cycling(SmallRollValue, 400));

  const events = stepUntil(sim, (ev) => ofKind(ev, 'GameOver').length > 0, 150000, undefined, 50);

  const hitAt = events.map((e) => e.kind).lastIndexOf('ShipHit');
  const overAt = events.findIndex((e) => e.kind === 'GameOver');
  ok(hitAt >= 0 && hitAt < overAt, 'ShipHit must come before GameOver in the same update');
  H.eq(ofKind(events, 'ShipHit').at(-1).livesRemaining, 0);
  ok(sim.isGameOver, 'sim is game over');
  ok(sim.progress.isGameOver, 'progress is game over');

  const before = sim.enemies.map((e) => [e.id, e.x, e.y]);
  const after = advance(sim, 5000, FireHeld);

  H.eq(after.length, 0);
  H.eq(sim.enemies.map((e) => [e.id, e.x, e.y]), before);
});

H.test('LevelUp_ShortensTheSpawnInterval_ForTheNextSpawn', () => {
  const sim = new GameSimulation({}, new ScriptedRandom(SmallRollValue, 100, SmallRollValue, 200));
  sim.progress.addScore(C.pointsPerLevel);              // level 2: spawn interval 2750 instead of 3000
  advance(sim, 2750);
  H.eq(sim.enemies.length, 2);
});

// Issue #21 (web-only names; mirrored in Guardian.Core.Tests GameFlowTests.EndRun_*).
H.test('EndRun_EndsTheGameWithTheScoreSoFar_AsAGameOver', () => {
  const sim = new GameSimulation({}, new ScriptedRandom(SmallRollValue, 100));
  sim.progress.addScore(C.pointsPerLevel + 30);
  advance(sim, 1000);

  const events = sim.endRun();

  H.eq(events.length, 1);
  const over = single(ofKind(events, 'GameOver'));
  H.eq([over.finalScore, over.level, over.accuracy], [C.pointsPerLevel + 30, 2, sim.accuracy]);
  ok(sim.isGameOver, 'sim is game over');
  H.eq(advance(sim, 5000, FireHeld).length, 0, 'nothing advances afterwards');
});

H.test('EndRun_WorksWhilePaused_AndOnlyOnce', () => {
  const sim = new GameSimulation({}, new ScriptedRandom(SmallRollValue, 100));
  sim.togglePause();
  H.eq(ofKind(sim.endRun(), 'GameOver').length, 1);
  H.eq(sim.endRun().length, 0, 'already over: no second GameOver');
});
})();
