(function () {
'use strict';
// Port of Guardian.Game/Effects/EffectsDirector.cs (modern mode): turns sim events into particles, flashes, screen
// shake, HUD reactions (score pop, life flash/pop, pip pulse), floating scores and the level banner, entirely from
// effects.json (G.EffectsData via G.EffectsConfig). Sound is not here: platform/Audio.js plays the audio responses.
// Classic mode (frame animations, no shake) is not ported: the classic textures are not shipped in the web build.
//
// main.js and render.js use only: reset, preUpdate, handle, update, drawWorld, drawHud, shakeOffset, shipAlpha,
// scorePop, pipPulse, lifeTint, lifePopScale, reduceEffects. All positions here are WORLD coordinates
// (render.js translates by playfieldTopOffset and the shake for drawWorld).
const G = (globalThis.Guardian ??= {});
const C = G.GameConfig;

const FLOAT_SECONDS = 0.6;          // floating score: rises 24 px and fades over 600 ms
const BANNER_MS = { in: 200, holdEnd: 1100, end: 1400 };   // fade in 200, hold to 1100, fade out to 1400

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const hexColor = (hex) => G.ColorRamp.parseHex(hex);        // {x,y,z,w} in 0..1

class EffectsDirector {
  // config: G.EffectsConfig. rng: an IRandomSource with nextFloat (default: a new G.SeededRandom).
  constructor(config, rng = new G.SeededRandom()) {
    this.cfg = config;
    this.enabled = !!config;
    this.reduceEffects = false;     // "Reduce effects": fewer particles, no shake, no screen flashes
    this.particles = new G.ParticleSystem(400, rng);   // spec budget
    this.shake = new G.ScreenShake(rng);
    this.reset();
  }

  // EffectsDirector.OnNewGame: clears everything.
  reset() {
    this.particles.clear();
    this.shake.clear();
    this.flashes = [];
    this.floats = [];
    this.scheduled = [];
    this.cleared = [];
    this.shipLeft = C.shipLeft(0);
    this.scorePopT = this.lifeLostT = this.lifeGainT = this.pipPulseT = 0;
    this.shipEffect = null;
    this.shipEffectAge = 0;
    this.banner = '';
    this.bannerLine2 = '';
    this.bannerColor2 = '#FFFFFF';
    this.bannerAge = Infinity;
    this.lifeLostMs = 300; this.lifeGainMs = 200; this.pipPulseMs = 150;
    this.tickKinds = new Set();
  }

  // Call BEFORE sim.update: remembers where the ship was (the sim re-centres it on a hit).
  preUpdate(sim) {
    if (sim.ship.isAlive) this.shipLeft = sim.ship.left;
  }

  // --- values the renderer reads ------------------------------------------------------------------------------------

  get shakeOffset() { return this.shake.offset; }
  get scorePop() { return clamp01(this.scorePopT / 0.12); }           // 1 just after a gain, decays over 120 ms
  get pipPulse() { return clamp01(this.pipPulseT / 0.15); }
  get lifeTint() { return clamp01(this.lifeLostT / 0.3); }            // 0..1 towards #FF3B30 on the lives icons
  get lifePopScale() { return 1 + 0.25 * clamp01(this.lifeGainT / 0.2); }

  get shipAlpha() {
    const se = this.shipEffect;
    if (!se) return 1;
    const high = Math.trunc(this.shipEffectAge * se.hz * 2) % 2 === 1;
    return se.alpha[high ? 1 : 0];
  }

  // --- update -------------------------------------------------------------------------------------------------------

  update(dt, paused) {
    if (paused) return;
    if (this.shipEffect) {
      this.shipEffectAge += dt;
      if (this.shipEffectAge * 1000 >= this.shipEffect.durationMs) this.shipEffect = null;
    }
    this.particles.update(dt);
    this.shake.update(dt);
    this.scorePopT = Math.max(0, this.scorePopT - dt);
    this.lifeLostT = Math.max(0, this.lifeLostT - dt);
    this.lifeGainT = Math.max(0, this.lifeGainT - dt);
    this.pipPulseT = Math.max(0, this.pipPulseT - dt);
    this.bannerAge += dt;

    for (const f of this.flashes) f.age += dt;
    this.flashes = this.flashes.filter((f) => f.age < f.duration);
    for (const f of this.floats) f.age += dt;
    this.floats = this.floats.filter((f) => f.age < FLOAT_SECONDS);

    for (let i = 0; i < this.scheduled.length; i++) {
      const s = this.scheduled[i];
      s.delay -= dt;
      if (s.delay > 0) continue;
      for (const id of s.emitters) this.emit(id, s.origin);
      this.scheduled.splice(i--, 1);
    }
  }

  // --- events -------------------------------------------------------------------------------------------------------

  handle(events, _sim) {
    if (!this.enabled || events.length === 0) return;
    this.tickKinds = new Set(events.map((e) => e.kind));
    for (const e of events) {
      if (e.kind === 'FieldCleared') this.cleared = [...e.enemies];
      const r = this.cfg.getResponse(e.kind, false);
      if (r) this.apply(r, e);
    }
  }

  apply(r, e) {
    for (const id of r.emitters ?? []) this.emit(id, null, e);
    const type = enemyTypeOf(e);
    if (r.emittersByType && type && r.emittersByType[type]) for (const id of r.emittersByType[type]) this.emit(id, null, e);

    // A free miss (invulnerable: penalty 0) keeps its small explosion and sound, but no shake, flash or pip pulse.
    const freeMiss = e.kind === 'EnemyMissed' && e.penalty === 0;
    const reduce = this.cfg.reduceEffects;

    if (r.perEnemy && e.kind === 'ShipHit') this.scheduleWipe(r.perEnemy);
    if (r.flash && !freeMiss && !(this.reduceEffects && !reduce.screenFlash)) this.addFlash(r.flash, e);
    if (r.shake && !freeMiss && !(this.reduceEffects && !reduce.shake)) this.shake.trigger(r.shake.amplitudePx, r.shake.durationMs);
    for (const h of r.hud ?? []) if (!(freeMiss && h.id === 'pip_fill')) this.applyHud(h, e);
    if (r.shipEffect && r.shipEffect.id === 'invulnerable_blink') { this.shipEffect = r.shipEffect; this.shipEffectAge = 0; }
  }

  // ShipHit: the cleared enemies burst one after another, nearest to the ship first.
  scheduleWipe(pe) {
    const ship = this.shipCenter();
    const centres = this.cleared.map((c) => centerOf(c.type, c.x, c.y));
    if (pe.order === 'distanceToShip') centres.sort((a, b) => dist2(a, ship) - dist2(b, ship));
    centres.forEach((origin, i) => this.scheduled.push({ delay: (i * pe.staggerMs) / 1000, emitters: pe.emitters, origin }));
    this.cleared = [];
  }

  emit(id, origin, e = null) {
    const def = this.cfg.emitters[id];
    if (!def) return;
    const o = origin ?? (e ? this.anchorFor(def.anchor, e) : null);
    if (!o) return;
    this.particles.spawn(def, o, this.reduceEffects ? this.cfg.reduceEffects.particleScale : 1);
  }

  // Flash: a second, additive, colour-tinted draw of a sprite that fades out (render.js draws it).
  addFlash(f, e) {
    const color = hexColor(f.color ?? '#FFFFFF');
    const base = { color, alpha: f.alpha ?? 1, age: 0, duration: (f.durationMs ?? 0) / 1000 };
    if (base.duration <= 0) return;
    switch (f.target) {
      case 'ship':
        this.flashes.push({ ...base, sprite: 'ship', sw: C.shipWidth, sh: C.shipHeight, x: this.shipLeft, y: C.shipTopY, w: C.shipWidth, h: C.shipHeight });
        break;
      case 'enemy':
        if (e.kind === 'RockSplit') {
          const d = G.EnemyCatalog.BigRock;
          this.flashes.push({ ...base, sprite: 'enemy_rock_big', sw: d.width, sh: d.height, x: e.x, y: e.y, w: d.width, h: d.height });
        }
        break;
      case 'cargoRim':   // top 12 rows of the cargo ship (CargoLayout, modern: full field width)
        this.flashes.push({ ...base, sprite: 'cargo_ship', sw: C.playfieldWidth, sh: 12, x: 0, y: C.cargoTopY, w: C.playfieldWidth, h: 12 });
        break;
    }
  }

  applyHud(h, e) {
    switch (h.id) {
      case 'floating_score': {
        if (!h.text || (e.kind === 'EnemyMissed' && e.penalty === 0)) break;   // no "-0" for free misses
        const pos = h.anchor === 'missLine' && e.kind === 'EnemyMissed'
          ? { x: centerOf(e.type, e.x, e.y).x, y: C.missLineY - 12 }
          : this.anchorFor('enemyCenter', e) ?? { x: 0, y: 0 };
        this.floats.push({ text: G.EffectText.fill(h.text, e), x: pos.x, y: pos.y, color: h.color ?? '#FFFFFF', age: 0 });
        break;
      }
      case 'score_pop': this.scorePopT = 0.12; break;
      case 'life_lost': this.lifeLostT = (h.flashMs > 0 ? h.flashMs : 300) / 1000; break;
      case 'life_gain': this.lifeGainT = (h.popMs > 0 ? h.popMs : 200) / 1000; break;
      case 'pip_fill': this.pipPulseT = (h.pulseMs > 0 ? h.pulseMs : 150) / 1000; break;
      case 'level_banner':
        if (h.text) { this.banner = G.EffectText.fill(h.text, e); this.bannerLine2 = ''; this.bannerAge = 0; }
        break;
      case 'level_banner_line2':
        if (!h.text) break;
        this.bannerLine2 = h.text;
        this.bannerColor2 = h.color ?? '#FFFFFF';
        if (this.bannerAge > BANNER_MS.end / 1000) { this.banner = ''; this.bannerAge = 0; }
        break;
      // pips are drawn from sim.progress.misses; level_bar_reset, pips_reset and screen_transition belong to the
      // HUD and screens code.
    }
  }

  // --- anchors ------------------------------------------------------------------------------------------------------

  shipCenter() {
    return { x: this.shipLeft + C.shipWidth / 2, y: C.shipTopY + C.shipHeight / 2 };
  }

  anchorFor(anchor, e) {
    switch (anchor) {
      case 'enemyCenter':
        if (e.kind === 'EnemyDestroyed' || e.kind === 'EnemyMissed') return centerOf(e.type, e.x, e.y);
        if (e.kind === 'RockSplit') return centerOf(G.EnemyType.BigRock, e.x, e.y);
        return null;
      case 'shipCenter': return this.shipCenter();
      case 'shotMuzzle': return e.kind === 'ShotFired' ? { x: e.x + C.shotWidth / 2, y: e.y } : null;
      default: return null;
    }
  }

  // --- drawing (called by render.js) --------------------------------------------------------------------------------

  // World space: alpha particles, then the additive layer (additive particles and flashes), as in DrawWorld.
  drawWorld(r, _sim) {
    const ps = this.particles;
    for (let pass = 0; pass < 2; pass++) {
      const additive = pass === 1;
      for (let i = 0; i < ps.count; i++) {
        const p = ps.get(i);
        if (p.def.isAdditive !== additive) continue;
        r.particle(p, additive);
      }
    }
    for (const f of this.flashes) {
      r.tintedSprite(f.sprite, f.sw, f.sh, f.x, f.y, f.w, f.h, f.color, f.color.w * f.alpha * (1 - f.age / f.duration), true);
    }
  }

  // HUD space: floating scores (Orbitron 14, rise 24 px over 600 ms) and the level banner (DrawHud).
  drawHud(r) {
    for (const f of this.floats) {
      const t = f.age / FLOAT_SECONDS;
      r.floatingText(f.text, f.x, f.y + C.playfieldTopOffset - 24 * t, f.color, 1 - t);
    }
    const a = this.bannerAge * 1000;
    if (a < BANNER_MS.end && (this.banner || this.bannerLine2)) {
      const alpha = a < BANNER_MS.in ? a / BANNER_MS.in : a < BANNER_MS.holdEnd ? 1 : 1 - (a - BANNER_MS.holdEnd) / (BANNER_MS.end - BANNER_MS.holdEnd);
      const scale = a < BANNER_MS.in ? 0.8 + 0.2 * (a / BANNER_MS.in) : 1;
      r.banner(this.banner, this.bannerLine2, this.bannerColor2, alpha, scale);
    }
  }
}

function centerOf(type, x, y) {
  const d = G.EnemyCatalog.get(type);
  return { x: x + d.width / 2, y: y + d.height / 2 };
}

function dist2(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function enemyTypeOf(e) {
  if (e.kind === 'EnemyDestroyed' || e.kind === 'EnemyMissed') return e.type;
  if (e.kind === 'RockSplit') return G.EnemyType.BigRock;
  return null;
}

G.EffectsDirector = EffectsDirector;
})();
