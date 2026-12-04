(function () {
'use strict';
// Port of Guardian.Core.Tests/EffectsLoaderTests.cs, with its ColorRampTests and EffectTextTests (same C# file).
// Test names kept from the C# suite. Changes are listed in the report.
const G = (globalThis.Guardian ??= {});
const H = G.harness;
const { EffectsConfig, ColorRamp, EffectText, GameEvents, EmitterDef } = G;

// The real effects.json: the copy under web/assets (node, read with fs) or the generated G.EffectsData (browser).
G.realEffectsConfig = function realEffectsConfig() {
  if (G.EffectsData !== undefined) return EffectsConfig.fromData(G.EffectsData);
  const fs = require('fs');
  const path = require('path');
  const text = fs.readFileSync(path.join(__dirname, '..', 'assets', 'data', 'effects.json'), 'utf8');
  return EffectsConfig.parse(text);
};
const Real = G.realEffectsConfig;

// --- EffectsLoaderTests --------------------------------------------------------------------------

H.test('Real_File_HasSchemaVersion1_AndReduceEffectsDefaults', () => {
  const cfg = Real();
  H.eq(cfg.schemaVersion, 1);
  H.eq([cfg.reduceEffects.particleScale, cfg.reduceEffects.shake, cfg.reduceEffects.screenFlash], [0.5, false, false]);
});

H.test('Real_File_DefinesTheEmittersAndClassicFramesTheSpecNames', () => {
  const cfg = Real();
  H.eq(Object.hasOwn(cfg.emitters, 'explosion_core'), true);
  H.eq(Object.hasOwn(cfg.emitters, 'ship_sparks'), true);
  H.eq(Object.hasOwn(cfg.emitters, 'wipe_ring'), true);
  H.eq(cfg.classicFrames.explosion_enemy.frameMs, [50, 30, 50]);
  H.eq(cfg.classicFrames.explosion_ship.frameMs, [50, 50, 50, 80]);
  H.eq(cfg.classicFrames.explosion_ship.size, [74, 74]);
});

H.test('Real_File_TextureAcceptsAStringOrAList', () => {
  const cfg = Real();
  H.eq(cfg.emitters.explosion_core.texture, ['fx_glow']);
  H.eq(cfg.emitters.rock_debris.texture, ['fx_debris_a', 'fx_debris_b', 'fx_debris_c']);
});

H.test('Real_File_EmitterFieldsAreParsed', () => {
  const sparks = Real().emitters.explosion_sparks;
  H.eq(sparks.blend, 'additive');
  H.eq(sparks.isAdditive, true);
  H.eq(sparks.anchor, 'enemyCenter');
  H.eq(sparks.count, 20);
  H.eq(sparks.lifetimeMs, [250, 550]);
  H.eq(sparks.speed, [80, 260]);
  H.eq(sparks.alignToVelocity, true);
  H.eq(sparks.colorRamp.length, 4);
});

H.test('Real_File_SoundsAndClassicAudioAreParsed', () => {
  const cfg = Real();
  const music = cfg.sounds.music_guardian;
  H.eq(music.isMusic, true);
  H.eq([music.loop, music.duckOnPause, music.startOn, music.stopOn], [true, 0.3, 'NewGame', 'GameOver']);
  H.eq(cfg.sounds.sfx_shot.maxVoices, 3);
  H.eq(cfg.sounds.sfx_hit.maxVoices, 4);
  H.eq(cfg.classicAudio.singleVoice, true);
  H.eq(cfg.classicAudio.volumeScale, 1);
});

H.test('Real_File_EventResponsesAreParsed', () => {
  const cfg = Real();

  const destroyed = cfg.getResponse('EnemyDestroyed', false);
  H.eq(Object.keys(destroyed.emittersByType).length, 4);
  for (const t of ['SmallRock', 'BigRock', 'Comet', 'Alien']) H.eq(Object.hasOwn(destroyed.emittersByType, t), true);
  H.eq(destroyed.hud.find((h) => h.id === 'floating_score').text, '+{Points}');

  const shipHit = cfg.getResponse('ShipHit', false);
  H.eq(shipHit.perEnemy.staggerMs, 40);
  H.eq(shipHit.perEnemy.order, 'distanceToShip');
  H.eq(shipHit.shake.amplitudePx, 6);

  H.eq(cfg.getResponse('ShipHit', true).frames, 'explosion_ship');
  H.eq(cfg.getResponse('GameOver', false).music, 'stop');
});

H.test('Real_File_ShipRespawnedBlinkIsParsed', () => {
  const cfg = Real();
  const blink = cfg.getResponse('ShipRespawned', false).shipEffect;
  H.eq(blink.id, 'invulnerable_blink');
  H.eq([blink.durationMs, blink.hz], [1500, 8]);
  H.eq(blink.alpha, [0.4, 1]);
  H.eq(cfg.getResponse('ShipRespawned', true).shipEffect, null);   // classic has no blink
});

H.test('Real_File_LevelUpSoundIsSkippedWhenAnExtraLifeArrivesTheSameTick', () => {
  const sound = Real().getResponse('LevelReached', false).sound;
  H.eq(sound.id, 'sfx_level_up');
  H.eq(sound.skipIfSameTick, ['ExtraLife']);
});

H.test('ShipEffect_AndSkipRule_ParseFromInlineJson_WithDefaults', () => {
  const json = `{
    "events": {
      "ShipRespawned": { "modern": { "shipEffect": { "id": "invulnerable_blink", "durationMs": 900 } } },
      "ShotFired": { "modern": { "sound": { "id": "sfx_shot", "skipIfSameTick": ["ShipHit", "GameOver"] } } }
    }
  }`;
  const cfg = EffectsConfig.parse(json);
  const blink = cfg.getResponse('ShipRespawned', false).shipEffect;
  H.eq([blink.durationMs, blink.hz], [900, 8]);             // Hz defaults to 8
  H.eq(blink.alpha, [0.4, 1]);                              // alpha defaults to [0.4, 1]
  H.eq(cfg.getResponse('ShotFired', false).sound.skipIfSameTick, ['ShipHit', 'GameOver']);
});

H.test('GetResponse_ForAnUnknownEvent_IsNull', () => {
  H.eq(Real().getResponse('NoSuchEvent', false), null);
});

H.test('Parse_AcceptsCommentsAndTrailingCommas', () => {
  const json = `{
    // a comment
    "schemaVersion": 2,
    /* a block
       comment */
    "emitters": { "dot": { "texture": "fx_spark", "count": 3, }, },
  }`;
  const cfg = EffectsConfig.parse(json);
  H.eq(cfg.schemaVersion, 2);
  H.eq(cfg.emitters.dot.count, 3);
});

H.test('Parse_LeavesCommentMarkersInsideStringsAlone', () => {
  // The stripper must not treat "//" inside a value as a comment, or a trailing comma inside a string as syntax.
  const cfg = EffectsConfig.parse('{"emitters":{"x":{"texture":"a//b,}"}}}');
  H.eq(cfg.emitters.x.texture, ['a//b,}']);
});

H.test('Parse_UnknownFields_AreIgnored', () => {
  const cfg = EffectsConfig.parse('{"schemaVersion":1,"futureField":{"x":1},"emitters":{}}');
  H.eq(cfg.schemaVersion, 1);
  H.eq(Object.keys(cfg.emitters).length, 0);
});

H.test('Parse_MissingFieldsTakeTheDocumentedDefaults', () => {
  const cfg = EffectsConfig.parse('{"emitters":{"dot":{"texture":"fx_spark"}}}');
  const e = cfg.emitters.dot;
  H.eq([e.count, e.blend, e.anchor, e.gravity], [1, 'alpha', 'enemyCenter', 0]);
  H.eq(e.lifetimeMs, [100, 100]);
  H.eq(e.isAdditive, false);
});

H.test('Parse_MalformedJson_Throws', () => {
  H.throws(() => EffectsConfig.parse('{ not json'));
});

// Replaces Load_MissingFile_Throws: the C# test covered File.ReadAllText's exception. The port's equivalent is
// that the loader rejects a missing or non-object document instead of building an empty model.
H.test('FromData_WithoutAnObject_Throws', () => {
  H.throws(() => EffectsConfig.fromData(undefined));
  H.throws(() => EffectsConfig.fromData(null));
});

H.test('Emitter_RampIsParsedOnceFromTheStrings', () => {
  const e = Real().emitters.muzzle_flash;
  const first = e.ramp.evaluate(0);
  H.eq(e.ramp === e.ramp, true);      // cached, not re-parsed
  H.eq(first.w, 1);                   // "#FFF4E0FF" starts opaque
});

// --- ColorRampTests ------------------------------------------------------------------------------

H.test('ParseHex_SixDigits_AreOpaque', () => {
  const c = ColorRamp.parseHex('#FF8000');
  H.eq(c.w, 1);
  H.near(c.x, 1, 1e-4);
  H.near(c.y, 128 / 255, 1e-4);
  H.near(c.z, 0, 1e-4);
});

H.test('ParseHex_EightDigits_CarryAlpha_AndWorkWithoutTheHash', () => {
  const c = ColorRamp.parseHex('3CFF6E80');
  H.near(c.w, 128 / 255, 1e-4);
  H.near(c.x, 60 / 255, 1e-4);
});

H.theory('ParseHex_BadInput_Throws', [['#FFF'], ['#FFFFFFF'], ['#GG0000']], (bad) => {
  H.throws(() => ColorRamp.parseHex(bad));
});

H.test('Constructor_WithNoStops_Throws', () => {
  H.throws(() => new ColorRamp([]));
});

H.test('SingleStop_IsConstantEverywhere', () => {
  const ramp = new ColorRamp([{ x: 0.2, y: 0.4, z: 0.6, w: 0.8 }]);
  H.eq(ramp.evaluate(0.3), { x: 0.2, y: 0.4, z: 0.6, w: 0.8 });
  H.eq(ramp.evaluate(1), { x: 0.2, y: 0.4, z: 0.6, w: 0.8 });
});

H.test('TwoStops_InterpolateLinearly', () => {
  const ramp = ColorRamp.parse(['#000000FF', '#FFFFFFFF']);
  H.near(ramp.evaluate(0).x, 0, 1e-4);
  H.near(ramp.evaluate(0.5).x, 0.5, 1e-4);
  H.near(ramp.evaluate(1).x, 1, 1e-4);
});

H.test('ThreeStops_AreSpreadEvenly', () => {
  const ramp = ColorRamp.parse(['#000000FF', '#FF0000FF', '#00FF00FF']);
  H.near(ramp.evaluate(0.5).x, 1, 1e-4);     // the middle stop sits exactly at t = 0.5
  H.near(ramp.evaluate(0.25).x, 0.5, 1e-4);  // halfway between stops 1 and 2
  H.near(ramp.evaluate(0.75).y, 0.5, 1e-4);  // halfway between stops 2 and 3
});

H.test('Evaluate_ClampsOutsideZeroToOne', () => {
  const ramp = ColorRamp.parse(['#000000FF', '#FFFFFFFF']);
  H.near(ramp.evaluate(-5).x, 0, 1e-4);
  H.near(ramp.evaluate(7).x, 1, 1e-4);
});

H.test('Alpha_IsInterpolatedStraightNotPremultiplied', () => {
  const ramp = ColorRamp.parse(['#FFFFFF00', '#FFFFFFFF']);
  const mid = ramp.evaluate(0.5);
  H.near(mid.w, 0.5, 1e-4);
  H.near(mid.x, 1, 1e-4);                    // colour is not darkened by the alpha
});

// --- EffectTextTests -----------------------------------------------------------------------------

H.test('Fill_ReplacesAPlaceholder_FromTheEventProperty', () => {
  const e = GameEvents.EnemyDestroyed(1, G.EnemyType.SmallRock, 0, 0, 10);
  H.eq(EffectText.fill('+{Points}', e), '+10');
});

H.test('Fill_ReplacesSeveralPlaceholders', () => {
  const e = GameEvents.LevelReached(4);
  H.eq(EffectText.fill('LEVEL {NewLevel} ({NewLevel})', e), 'LEVEL 4 (4)');
});

H.test('Fill_LeavesUnknownPlaceholdersAlone', () => {
  const e = GameEvents.LevelReached(4);
  H.eq(EffectText.fill('{Nope} {NewLevel}', e), '{Nope} 4');
});

H.test('Fill_WithNoPlaceholders_ReturnsTheTemplateUnchanged', () => {
  H.eq(EffectText.fill('+1 LIFE', GameEvents.LevelReached(4)), '+1 LIFE');
});

H.test('Fill_UsesTheEventsOwnValues_ForNegativePenalties', () => {
  const e = GameEvents.EnemyMissed(7, G.EnemyType.Comet, 100, 435, 60);
  H.eq(EffectText.fill('-{Penalty}', e), '-60');
});
})();
