(function () {
'use strict';
// Port of Guardian.Core.Tests/ParticleSystemTests.cs, with its ScreenShakeTests (same C# file).
// Test names kept from the C# suite.
const G = (globalThis.Guardian ??= {});
const H = G.harness;
const { ParticleSystem, ScreenShake, EmitterDef } = G;

const ORIGIN = { x: 0, y: 0 };

function burst(count, { lifeMs = 100, speed = [0, 0], gravity = 0 } = {}) {
  return new EmitterDef({
    texture: ['fx_spark'],
    count,
    lifetimeMs: [lifeMs, lifeMs],
    speed,
    angleDeg: [0, 360],
    gravity,
    scale: [1, 1],
  });
}

const Pool = (capacity = 400) => new ParticleSystem(capacity, new G.SeededRandom(1));

H.test('Spawn_CreatesCountParticles_AndReturnsHowManyWereMade', () => {
  const ps = Pool();
  const made = ps.spawn(burst(20), ORIGIN);
  H.eq([made, ps.count], [20, 20]);
});

H.test('Capacity_IsTheConstructorArgument', () => {
  H.eq(Pool().capacity, 400);
  H.eq(Pool(5).capacity, 5);
});

H.test('PoolCap_NeverExceeds400_AndLaterSpawnsAreDropped', () => {
  const ps = Pool();
  for (let i = 0; i < 20; i++) ps.spawn(burst(20), ORIGIN);   // 400 requested in total
  const extra = ps.spawn(burst(20), ORIGIN);
  H.eq([ps.count, extra], [400, 0]);
});

H.test('WhenNearlyFull_ASpawnIsTruncatedToTheRoom', () => {
  const ps = Pool();
  ps.spawn(burst(395), ORIGIN);
  const made = ps.spawn(burst(20), ORIGIN);
  H.eq([made, ps.count], [5, 400]);
});

H.test('Particles_ExpireAfterTheirLifetime', () => {
  const ps = Pool();
  ps.spawn(burst(3, { lifeMs: 100 }), ORIGIN);
  ps.update(0.05);
  H.eq(ps.count, 3);
  ps.update(0.06);                        // 110 ms in total
  H.eq(ps.count, 0);
});

H.test('SteadyChurn_DoesNotGrowThePool', () => {
  const ps = Pool();
  const emitter = burst(10, { lifeMs: 100 });   // about six frames alive at 60 Hz
  let maxSeen = 0;
  for (let frame = 0; frame < 1000; frame++) {
    ps.spawn(emitter, ORIGIN);
    ps.update(1 / 60);
    maxSeen = Math.max(maxSeen, ps.count);
  }
  H.eq(maxSeen <= 80, true, `pool grew to ${maxSeen}`);
  ps.update(10);
  H.eq(ps.count, 0);
});

H.test('Clear_EmptiesThePool', () => {
  const ps = Pool();
  ps.spawn(burst(50), ORIGIN);
  ps.clear();
  H.eq(ps.count, 0);
});

H.test('Expiry_KeepsTheSurvivorsState_WhenAnotherParticleIsRemoved', () => {
  const ps = Pool();
  ps.spawn(burst(1, { lifeMs: 100 }), ORIGIN);    // expires first
  ps.spawn(burst(1, { lifeMs: 500 }), ORIGIN);    // swapped in when the first is removed
  ps.update(0.2);
  H.eq(ps.count, 1);
  const survivor = ps.get(0);
  H.near(survivor.life, 0.5, 1e-4);
  H.near(survivor.age, 0.2, 1e-4);
});

H.test('Gravity_BendsTheVelocityDownward', () => {
  const ps = Pool();
  ps.spawn(burst(1, { lifeMs: 1000, gravity: 100 }), ORIGIN);
  ps.update(0.1);
  H.near(ps.get(0).velocity.y, 10, 1e-3);    // 100 px/s^2 for 0.1 s
  H.near(ps.get(0).position.y, 1, 1e-3);     // then moves by velocity * dt
});

H.test('Speed_AndAngle_SetTheInitialVelocity', () => {
  const ps = Pool();
  const def = burst(1, { lifeMs: 1000, speed: [100, 100] });
  def.angleDeg = [0, 0];                     // 0 = right
  ps.spawn(def, ORIGIN);
  H.eq([ps.get(0).velocity.x, ps.get(0).velocity.y], [100, 0]);
});

H.test('Lifetime_IsRandomWithinItsRange', () => {
  const ps = Pool();
  const def = burst(200);
  def.lifetimeMs = [100, 300];
  ps.spawn(def, ORIGIN);
  for (let i = 0; i < ps.count; i++) {
    const life = ps.get(i).life;
    H.eq(life >= 0.1 - 1e-6 && life <= 0.3 + 1e-6, true, `life ${life}`);
  }
});

H.test('Texture_IsPickedFromTheList_WhenThereIsMoreThanOne', () => {
  const ps = Pool();
  const def = burst(60);
  def.texture = ['fx_debris_a', 'fx_debris_b', 'fx_debris_c'];
  ps.spawn(def, ORIGIN);
  const names = [...new Set(Array.from({ length: ps.count }, (_, i) => ps.get(i).textureName))];
  for (const n of names) H.eq(def.texture.includes(n), true, `unexpected texture ${n}`);
  H.eq(names.length > 1, true);
});

H.test('ScaleAndColor_InterpolateOverTheLifetime', () => {
  const ps = Pool();
  const def = burst(1, { lifeMs: 200 });
  def.scale = [1, 0.3];
  def.colorRamp = ['#FFFFFFFF', '#FFFFFF00'];
  ps.spawn(def, ORIGIN);
  ps.update(0.1);                            // halfway
  H.near(ps.get(0).scale, 0.65, 1e-3);
  H.near(ps.get(0).color.w, 0.5, 1e-3);
});

H.test('ReduceEffects_ScalesCountByCeiling', () => {
  const ps = Pool();
  H.eq(ps.spawn(burst(20), ORIGIN, 0.5), 10);
  H.eq(ps.spawn(burst(1), ORIGIN, 0.5), 1);  // ceil(0.5) = 1: small bursts keep one particle
});

// --- ScreenShakeTests ----------------------------------------------------------------------------

const Shake = () => new ScreenShake(new G.SeededRandom(7));
const ZERO = { x: 0, y: 0 };

H.test('ScreenShake_Starts_Inactive_WithNoOffset', () => {
  const s = Shake();
  H.eq(s.isActive, false);
  H.eq(s.offset, ZERO);
});

H.test('ScreenShake_Trigger_ActivatesTheShake', () => {
  const s = Shake();
  s.trigger(6, 250);
  H.eq(s.isActive, true);
});

H.test('ScreenShake_Shake_ExpiresAfterItsDuration_AndTheOffsetIsZero', () => {
  const s = Shake();
  s.trigger(6, 250);
  s.update(0.3);
  H.eq(s.isActive, false);
  H.eq(s.offset, ZERO);
});

H.test('ScreenShake_Offset_StaysWithinTheDecayingAmplitude', () => {
  const s = Shake();
  s.trigger(6, 250);
  let elapsed = 0;
  for (let i = 0; i < 200 && s.isActive; i++) {
    s.update(0.001);
    elapsed += 0.001;
    const bound = 6 * Math.max(0, 1 - elapsed / 0.25) + 1e-3;
    H.eq(Math.abs(s.offset.x) <= bound && Math.abs(s.offset.y) <= bound, true,
      `offset ${JSON.stringify(s.offset)} exceeds ${bound} at ${elapsed}s`);
  }
});

H.test('ScreenShake_WeakerRequest_DuringAStrongerShake_IsIgnored', () => {
  const s = Shake();
  s.trigger(6, 250);
  s.trigger(2, 500);                         // weaker and longer: ignored, so it still ends at 250 ms
  s.update(0.3);
  H.eq(s.isActive, false);
});

H.test('ScreenShake_StrongerRequest_ReplacesTheCurrentShake', () => {
  const s = Shake();
  s.trigger(2, 100);
  s.trigger(6, 300);                         // stronger: replaces, so it runs its full 300 ms
  s.update(0.2);
  H.eq(s.isActive, true);
});

H.theory('ScreenShake_ZeroOrNegativeRequests_AreIgnored', [
  [0, 100],
  [5, 0],
  [-1, 100],
], (amplitude, durationMs) => {
  const s = Shake();
  s.trigger(amplitude, durationMs);
  H.eq(s.isActive, false);
});

H.test('ScreenShake_Clear_StopsTheShakeImmediately', () => {
  const s = Shake();
  s.trigger(6, 250);
  s.update(0.01);
  s.clear();
  H.eq(s.isActive, false);
  H.eq(s.offset, ZERO);
});
})();
