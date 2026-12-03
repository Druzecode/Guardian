(function () {
'use strict';
// Port of ScreenShake in Guardian.Core/Effects/ParticleSystem.cs: linear decay, and the strongest active request wins.
// rng: nextFloat() in [0, 1), as in ParticleSystem.js.
const G = (globalThis.Guardian ??= {});

class ScreenShake {
  constructor(rng) {
    this.rng = rng;
    this.amplitude = 0;
    this.duration = 0;
    this.remaining = 0;
    this.offset = { x: 0, y: 0 };
  }

  get isActive() {
    return this.remaining > 0;
  }

  get currentAmplitude() {
    return this.duration <= 0 ? 0 : this.amplitude * (this.remaining / this.duration);
  }

  trigger(amplitudePx, durationMs) {
    if (durationMs <= 0 || amplitudePx <= 0) return;
    if (this.remaining > 0 && this.currentAmplitude >= amplitudePx) return;   // weaker: ignored
    this.amplitude = amplitudePx;
    this.duration = durationMs / 1000;
    this.remaining = this.duration;
  }

  update(dtSeconds) {
    if (this.remaining <= 0) {
      this.offset = { x: 0, y: 0 };
      return;
    }
    this.remaining = Math.max(0, this.remaining - dtSeconds);
    const a = this.currentAmplitude;
    this.offset = {
      x: (this.rng.nextFloat() * 2 - 1) * a,
      y: (this.rng.nextFloat() * 2 - 1) * a,
    };
  }

  clear() {
    this.remaining = 0;
    this.offset = { x: 0, y: 0 };
  }
}
G.ScreenShake = ScreenShake;
})();
