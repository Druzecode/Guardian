(function () {
'use strict';
// Effects hooks: the seam where P3 plugs in the port of Guardian.Game/Effects/EffectsDirector.cs (particles, shake,
// flashes, floating scores, level banner, HUD pops). main.js and render.js only use the members below, so P3 can
// replace this class without touching them. Sound is NOT here: platform/Audio.js handles the audio responses.
//
// P2 implements only the invulnerability blink (effects.json ShipRespawned.modern.shipEffect), so a respawned ship
// is visibly invulnerable. Everything else is a neutral value.
const G = (globalThis.Guardian ??= {});

class BasicEffects {
  constructor(data) {
    this.data = data ?? { events: {} };
    this.reset();
  }

  // Called when a new game starts (EffectsDirector.OnNewGame).
  reset() {
    this.shipEffect = null;
    this.shipEffectAge = 0;
  }

  // Called before each sim.update (EffectsDirector.PreUpdate: remembers the ship position before a hit re-centres it).
  preUpdate(_sim) {}

  // Called with each sim.update's events (EffectsDirector.Handle).
  handle(events, _sim) {
    for (const e of events) {
      const se = this.data.events?.[e.kind]?.modern?.shipEffect;
      if (se && se.id === 'invulnerable_blink') { this.shipEffect = se; this.shipEffectAge = 0; }
    }
  }

  // Per frame, in seconds. Paused: everything freezes (EffectsDirector.Update).
  update(dt, paused) {
    if (paused || !this.shipEffect) return;
    this.shipEffectAge += dt;
    if (this.shipEffectAge * 1000 >= this.shipEffect.durationMs) this.shipEffect = null;
  }

  // --- read by render.js ---
  get shakeOffset() { return { x: 0, y: 0 }; }
  get scorePop() { return 0; }    // 0..1, score text pop
  get pipPulse() { return 0; }    // 0..1, newest breach pip pulse

  // EffectsDirector.ShipAlpha: blinks between alpha[0] and alpha[1] at hz while the ship effect runs.
  get shipAlpha() {
    const se = this.shipEffect;
    if (!se) return 1;
    const high = Math.trunc(this.shipEffectAge * se.hz * 2) % 2 === 1;
    return se.alpha[high ? 1 : 0];
  }

  // World-space drawing (inside the playfield translation) and HUD-space drawing. No-ops until P3.
  drawWorld(_renderer, _sim) {}
  drawHud(_renderer) {}
}

G.BasicEffects = BasicEffects;
})();
