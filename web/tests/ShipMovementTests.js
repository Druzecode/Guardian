(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/Simulation/ShipMovementTests.cs. Test names and expected values kept from the C# suite.
// Precise (default): 5 px per 15.625 ms tick, accelerating while the same arrow is held.
// Original: 15 px per 46.875 ms, no acceleration. Windows of ten ticks (156.25 ms) cover a whole number of ticks.
const H = G.harness;
const { GameSimulation, GameConfig: C, CollisionMode, EnemyType, InputState } = G;
const { ScriptedRandom, advance, inRange, ok, SmallRollValue } = G.SimKit;

const LeftHeld = InputState.of({ left: true });
const RightHeld = InputState.of({ right: true });
const NoInput = InputState.none;

const PreciseStepPx = 5;                 // precise base step per tick (px)
const Ten = 10 * C.timerTickMs;          // 156.25 ms
const Five = 5 * C.timerTickMs;          // 78.125 ms

const Precise = () => new GameSimulation({}, new ScriptedRandom(SmallRollValue, 300));
const Original = () => new GameSimulation({ collision: CollisionMode.Original }, new ScriptedRandom(SmallRollValue, 300));

// Signed distance the ship moved during one update (positive = right).
function moved(sim, ms, input) {
  const before = sim.ship.move;
  advance(sim, ms, input);
  return sim.ship.move - before;
}

// Moves the ship right of centre (about +90 px) so a long hold to the left stays inside the clamps.
function startRightOfCentre(sim) {
  advance(sim, 1, RightHeld);
  advance(sim, 300, RightHeld);
  advance(sim, 1, NoInput);
}

// --- Base speed (Precise) ---

H.test('Press_StepsImmediately_InPreciseMode', () => {
  const sim = Precise();
  advance(sim, 1, LeftHeld);
  H.eq(sim.ship.move, -PreciseStepPx);
});

H.test('BaseSpeed_IsFivePixelsPerTick_SoTenTicksMoveFifty', () => {
  const sim = Precise();
  advance(sim, 1, LeftHeld);
  H.eq(moved(sim, Ten, LeftHeld), -50);                 // 320 px/s base
});

H.test('Distance_AfterAGivenTime_GrowsLinearlyAtBaseSpeed', () => {
  const sim = Precise();
  advance(sim, 1, LeftHeld);
  const first = moved(sim, Ten, LeftHeld);
  const second = moved(sim, Ten, LeftHeld);
  H.eq([first, second], [-50, -50]);
});

// --- Acceleration (Precise only) ---

H.test('NoAcceleration_BeforeTheDelay', () => {
  const sim = Precise();
  advance(sim, 1, LeftHeld);
  // Hold reaches about 300 ms, before shipAccelDelayMs (350): still base speed.
  inRange(-moved(sim, C.shipAccelDelayMs - 50, LeftHeld), 90, 100);   // 19 ticks x 5 px = 95
});

H.test('Ramp_IncreasesFromTheDelayUntilFullSpeed', () => {
  const sim = Precise();
  startRightOfCentre(sim);
  advance(sim, 1, LeftHeld);
  const w0 = -moved(sim, Ten, LeftHeld);
  const w1 = -moved(sim, Ten, LeftHeld);
  const w2 = -moved(sim, Ten, LeftHeld);
  const w3 = -moved(sim, Ten, LeftHeld);
  inRange(w0, 45, 55);                                  // hold ~1..157 ms: base
  inRange(w1, 45, 55);                                  // hold ~157..313 ms: base
  ok(w2 > w1, `ramp should be under way by ${w2}`);
  ok(w3 > w2, `ramp should keep rising: ${w2} then ${w3}`);
});

H.test('FullSpeed_AfterTheDelayPlusRamp_IsTwiceBase', () => {
  const sim = Precise();
  startRightOfCentre(sim);
  advance(sim, 1, LeftHeld);
  advance(sim, C.shipAccelDelayMs + C.shipAccelRampMs, LeftHeld);   // 800 ms of hold
  inRange(-moved(sim, Five, LeftHeld), 45, 55);         // five ticks at 5 px x 2.0 = 50 px
});

H.test('FullSpeed_ReachesTheSameMultiplierForTheRamp_ToItsEnd', () => {
  // A window that ends at full speed must not overshoot: the multiplier stops at shipAccelMaxMultiplier.
  const sim = Precise();
  startRightOfCentre(sim);
  advance(sim, 1, LeftHeld);
  advance(sim, C.shipAccelDelayMs + C.shipAccelRampMs + 100, LeftHeld);
  const three = 3 * C.timerTickMs;                      // 46.875 ms: 3 ticks at 5 px x 2 = 30 px
  inRange(-moved(sim, three, LeftHeld), 25, 35);        // still 2x, not more
  H.eq(C.shipAccelMaxMultiplier, 2.0);
});

// --- Reset on release and reversal ---

H.test('Release_ResetsTheMultiplierToOne', () => {
  const sim = Precise();
  startRightOfCentre(sim);
  advance(sim, 1, LeftHeld);
  advance(sim, C.shipAccelDelayMs + C.shipAccelRampMs, LeftHeld);   // fully accelerated
  advance(sim, 50, NoInput);                            // released
  advance(sim, 1, LeftHeld);                            // pressed again: a new hold
  inRange(-moved(sim, Ten, LeftHeld), 45, 55);          // base again, not 100
});

H.test('Reversal_ResetsTheMultiplierToOne', () => {
  const sim = Precise();
  startRightOfCentre(sim);
  advance(sim, 1, LeftHeld);
  advance(sim, C.shipAccelDelayMs + C.shipAccelRampMs, LeftHeld);   // fully accelerated
  advance(sim, 1, RightHeld);                           // direction change: immediate step, new hold
  inRange(moved(sim, Ten, RightHeld), 45, 55);          // base again, not 100
});

// --- Clamps ---

H.test('AtFullSpeed_LeftStillStopsAtEleven', () => {
  const sim = Precise();
  advance(sim, 1, LeftHeld);
  advance(sim, 3000, LeftHeld);                         // far more than the 345 px to the clamp
  H.eq(sim.ship.left, 11);                              // Guardian.cpp:556
});

H.test('AtFullSpeed_RightStillStopsAtSevenHundredAndOne', () => {
  const sim = Precise();
  advance(sim, 1, RightHeld);
  advance(sim, 3000, RightHeld);
  H.eq(sim.ship.left, 701);                             // Guardian.cpp:562
});

// --- Pause ---

H.test('Pause_FreezesTheHoldTimer', () => {
  const sim = Precise();
  startRightOfCentre(sim);
  advance(sim, 1, LeftHeld);
  advance(sim, 500, LeftHeld);                          // hold about 500 ms: the ramp is part way up
  sim.togglePause();
  advance(sim, 5000, LeftHeld);                         // paused: nothing moves, and the hold timer must not run
  sim.togglePause();
  // Ramp multiplier over hold 500..656 ms averages about 1.5 (75 px). Had the timer run for 5 s it would be 100 px.
  inRange(-moved(sim, Ten, LeftHeld), 65, 85);
});

H.test('Pause_DoesNotMoveTheShip', () => {
  const sim = Precise();
  advance(sim, 1, LeftHeld);
  const before = sim.ship.move;
  sim.togglePause();
  advance(sim, 2000, LeftHeld);
  H.eq(sim.ship.move, before);
});

// --- Death and respawn ---

H.test('ShipHitAndRespawn_ResetsTheMultiplier', () => {
  const sim = Precise();
  startRightOfCentre(sim);
  advance(sim, 1, LeftHeld);
  advance(sim, C.shipAccelDelayMs + C.shipAccelRampMs, LeftHeld);   // fully accelerated
  advance(sim, 1, NoInput);

  sim.addEnemyForTest(EnemyType.SmallRock, sim.ship.left + 10, 330);   // overlaps the ship in its band
  const hit = advance(sim, 31.25, NoInput);
  ok(hit.some((e) => e.kind === 'ShipHit'), 'expected ShipHit');
  advance(sim, 1200, NoInput);                          // respawn

  advance(sim, 1, LeftHeld);
  inRange(-moved(sim, Ten, LeftHeld), 45, 55);          // the new hold starts at 1.0, not 2.0
});

// --- Original mode ---

H.test('Original_PressDoesNotStepImmediately', () => {
  const sim = Original();
  advance(sim, 1, LeftHeld);
  H.eq(sim.ship.move, 0);                               // the timer starts on the next update
});

H.test('Original_MovesFifteenPixelsPerShipTick_WithNoAcceleration', () => {
  const sim = Original();
  advance(sim, 1, LeftHeld);
  H.eq(moved(sim, 1000, LeftHeld), -315);               // 21 whole ticks of 46.875 ms x 15 px
  H.eq(-C.shipStepPx, -15);
  H.near(C.shipTickMs, 46.875, 5e-4);
});

H.test('Original_IsNotAffectedByHoldTime', () => {
  const sim = Original();
  advance(sim, 1, RightHeld);
  advance(sim, 1000, RightHeld);                        // +315: room to come back without the clamp
  advance(sim, 1, LeftHeld);                            // reverse: no acceleration state carries over
  H.eq(moved(sim, 1000, LeftHeld), -315);
  inRange(-moved(sim, 500, LeftHeld), 150, 165);        // 10 or 11 ticks, never ramped
});
})();
