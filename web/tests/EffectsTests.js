(function () {
'use strict';
// Port of Guardian.Core.Tests/EffectsTests.cs. Test names kept from the C# suite.
const G = (globalThis.Guardian ??= {});
const H = G.harness;
const { ColorRamp, EffectText, ParticleSystem, ScreenShake, GameEvents, EffectsConfig } = G;
const Config = () => G.realEffectsConfig();

// Event kinds: the GameEvents factories (C# reflected over GameEvent subclasses). ClearedEnemy is not an event.
const EventNames = () => Object.keys(GameEvents);

H.test('EveryGameEvent_HasAnEntryInBothModes', () => {
  const cfg = Config();
  // FieldCleared is consumed by ShipHit's perEnemy list rather than having a response of its own.
  for (const name of EventNames().filter((n) => n !== 'FieldCleared')) {
    H.eq(Object.hasOwn(cfg.events, name), true, `no effects entry for ${name}`);
    H.eq(cfg.getResponse(name, false) !== null, true, `modern ${name}`);
    H.eq(cfg.getResponse(name, true) !== null, true, `classic ${name}`);
  }
});

H.test('EveryReference_ResolvesToADefinition', () => {
  const cfg = Config();
  for (const entry of Object.values(cfg.events)) {
    for (const r of [entry.modern, entry.classic]) {
      if (!r) continue;
      const ids = [
        ...(r.emitters ?? []),
        ...Object.values(r.emittersByType ?? {}).flat(),
        ...(r.perEnemy?.emitters ?? []),
      ];
      for (const id of ids) H.eq(Object.hasOwn(cfg.emitters, id), true, `emitter ${id}`);
      if (r.frames !== null) H.eq(Object.hasOwn(cfg.classicFrames, r.frames), true, `frames ${r.frames}`);
      if (r.sound !== null) H.eq(Object.hasOwn(cfg.sounds, r.sound.id), true, `sound ${r.sound.id}`);
    }
  }
});

H.test('Loader_ReadsEmitterFields', () => {
  const cfg = Config();
  H.eq(cfg.emitters.rock_debris.texture.length, 3);                    // list form
  H.eq(cfg.emitters.muzzle_flash.texture, ['fx_glow']);                // string form
  H.eq(cfg.emitters.explosion_core.isAdditive, true);
  H.eq(cfg.emitters.rock_debris.isAdditive, false);
  H.eq(cfg.sounds.music_guardian.isMusic, true);
});

H.test('ColorRamp_ParsesAndInterpolates', () => {
  const ramp = ColorRamp.parse(['#FF0000FF', '#0000FF00']);
  H.eq(ramp.evaluate(0), { x: 1, y: 0, z: 0, w: 1 });
  H.eq(ramp.evaluate(1), { x: 0, y: 0, z: 1, w: 0 });
  const mid = ramp.evaluate(0.5);
  H.near(mid.x, 0.5, 1e-3);
  H.near(mid.w, 0.5, 1e-3);
  H.eq(ColorRamp.parseHex('#112233').w, 1);            // no alpha = opaque
  H.throws(() => ColorRamp.parseHex('#12'), 'short hex is a format error');
});

H.test('Particles_SpawnUpdateAndExpire_WithinCapacity', () => {
  const cfg = Config();
  const ps = new ParticleSystem(400, new G.SeededRandom(1));
  const sparks = cfg.emitters.explosion_sparks;        // 20 particles, up to 550 ms

  H.eq(ps.spawn(sparks, { x: 0, y: 0 }), 20);
  H.eq(ps.spawn(sparks, { x: 0, y: 0 }, 0.5), 10);     // reduce-effects scale
  H.eq(ps.count, 30);
  ps.update(0.1);
  H.eq(ps.count, 30);
  ps.update(1);                                        // past every lifetime
  H.eq(ps.count, 0);

  for (let i = 0; i < 30; i++) ps.spawn(sparks, { x: 0, y: 0 });   // 600 requested
  H.eq(ps.count, 400);                                             // capped; the rest is dropped
  H.eq(ps.spawn(sparks, { x: 0, y: 0 }), 0);
});

H.test('WorstCase_ShipHitFitsTheParticleBudget', () => {
  const cfg = Config();
  const count = (id) => cfg.emitters[id].count;
  const hit = cfg.getResponse('ShipHit', false);
  const total = hit.emitters.reduce((sum, id) => sum + count(id), 0)
    + 12 * hit.perEnemy.emitters.reduce((sum, id) => sum + count(id), 0);   // 12 enemies on screen
  H.eq(total <= 400, true, `ShipHit would spawn ${total}`);
});

H.test('ScreenShake_DecaysAndStronger_Wins', () => {
  const shake = new ScreenShake(new G.SeededRandom(1));
  shake.trigger(6, 250);
  shake.update(0.01);
  H.eq(shake.isActive, true);
  shake.trigger(2, 120);                               // weaker: ignored
  shake.update(0.3);
  H.eq(shake.isActive, false);
  H.eq(shake.offset, { x: 0, y: 0 });
});

H.test('EffectText_FillsEventProperties', () => {
  H.eq(EffectText.fill('+{Points}', GameEvents.EnemyDestroyed(1, G.EnemyType.BigRock, 0, 0, 15)), '+15');
  H.eq(EffectText.fill('-{Penalty}', GameEvents.EnemyMissed(1, G.EnemyType.SmallRock, 0, 0, 20)), '-20');
  H.eq(EffectText.fill('LEVEL {NewLevel}', GameEvents.LevelReached(3)), 'LEVEL 3');
  H.eq(EffectText.fill('{Nope}', GameEvents.LevelReached(3)), '{Nope}');
});
})();
