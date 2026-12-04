(function () {
'use strict';
// Port of Guardian.Core/Effects/ParticleSystem.cs (the pooled simulation only; no rendering).
// Random values come from an injected source with nextFloat() in [0, 1) and next(min, max) inclusive, such as
// G.SeededRandom. C# Random.NextSingle() maps to nextFloat(); C# Random.Next(n) maps to next(0, n - 1).
const G = (globalThis.Guardian ??= {});

// One live particle. Positions are canvas-logical pixels (the caller decides the origin). Seconds for time.
class Particle {
  constructor(fields) {
    Object.assign(this, fields);
  }

  // Normalised age, 0..1.
  get t() {
    return this.life <= 0 ? 1 : Math.min(Math.max(this.age / this.life, 0), 1);
  }

  get scale() {
    return this.def.scale[0] + (this.def.scale[1] - this.def.scale[0]) * this.t;
  }

  get color() {
    return this.def.ramp.evaluate(this.t);
  }

  get angle() {
    return this.def.alignToVelocity ? Math.atan2(this.velocity.y, this.velocity.x) : this.rotation;
  }

  get textureName() {
    return this.def.texture[this.textureIndex];
  }
}

// Burst-particle pool with fixed capacity. Particles that do not fit are dropped (the spec budget is 400).
class ParticleSystem {
  constructor(capacity, rng) {
    this.capacity = capacity;
    this.rng = rng;
    this.items = new Array(capacity);
    this.count = 0;
  }

  // The i-th live particle (0 <= i < count).
  get(i) {
    return this.items[i];
  }

  // Spawns ceil(count * countScale) particles at origin ({x, y}). Returns how many were created.
  spawn(def, origin, countScale = 1) {
    const n = Math.max(0, Math.ceil(def.count * countScale));
    let made = 0;
    for (; made < n && this.count < this.capacity; made++) {
      const speed = this.range(def.speed);
      const angle = (this.range(def.angleDeg) * Math.PI) / 180;
      this.items[this.count++] = new Particle({
        position: { x: origin.x, y: origin.y },
        velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
        age: 0,
        life: this.range(def.lifetimeMs) / 1000,
        rotation: this.rng.nextFloat() * 2 * Math.PI,
        rotationSpeed: (this.range(def.rotationDegPerSec) * Math.PI) / 180,
        def,
        textureIndex: def.texture.length > 1 ? this.rng.next(0, def.texture.length - 1) : 0,
      });
    }
    return made;
  }

  update(dtSeconds) {
    for (let i = 0; i < this.count; i++) {
      const p = this.items[i];
      p.age += dtSeconds;
      if (p.age >= p.life) {
        this.items[i] = this.items[--this.count];   // swap-remove
        i--;
        continue;
      }
      p.velocity.y += p.def.gravity * dtSeconds;
      p.position.x += p.velocity.x * dtSeconds;
      p.position.y += p.velocity.y * dtSeconds;
      p.rotation += p.rotationSpeed * dtSeconds;
    }
  }

  clear() {
    this.count = 0;
  }

  range(r) {
    return r.length < 2 || r[0] === r[1] ? r[0] : r[0] + this.rng.nextFloat() * (r[1] - r[0]);
  }
}
G.ParticleSystem = ParticleSystem;
G.Particle = Particle;
})();
