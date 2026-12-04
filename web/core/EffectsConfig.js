(function () {
'use strict';
// Port of Guardian.Core/Effects/EffectsConfig.cs and ColorRamp.cs (pure logic, no canvas or audio).
// Reads the effects.json model (docs/effects-spec.md section 2). Field names are camelCase, as in the JSON.
const G = (globalThis.Guardian ??= {});

// ColorRamp.ParseHex throws FormatException in C#. Same role here.
class FormatError extends Error {}
G.FormatError = FormatError;

const vec4 = (x, y, z, w) => ({ x, y, z, w });

// Linear multi-stop colour ramp. Colours are straight (non-premultiplied) RGBA in 0..1.
class ColorRamp {
  constructor(stops) {
    if (!stops || stops.length === 0) throw new RangeError('A ramp needs at least one stop.');
    this.stops = stops.map((s) => vec4(s.x, s.y, s.z, s.w));
  }

  static parse(hexStops) {
    return new ColorRamp([...hexStops].map((h) => ColorRamp.parseHex(h)));
  }

  // "#RRGGBB" or "#RRGGBBAA", with or without the hash.
  static parseHex(hex) {
    const h = String(hex).replace(/^#+/, '');
    if (!(h.length === 6 || h.length === 8) || !/^[0-9A-Fa-f]+$/.test(h)) {
      throw new FormatError(`Bad colour '${hex}'.`);
    }
    const byte = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
    return vec4(byte(0), byte(2), byte(4), h.length === 8 ? byte(6) : 1);
  }

  // Colour at t (0..1), stops spread evenly, linear between them.
  evaluate(t) {
    const stops = this.stops;
    if (stops.length === 1) return vec4(stops[0].x, stops[0].y, stops[0].z, stops[0].w);
    const scaled = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
    const i = Math.min(Math.trunc(scaled), stops.length - 2);
    const f = scaled - i;
    const a = stops[i];
    const b = stops[i + 1];
    return vec4(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f, a.w + (b.w - a.w) * f);
  }
}
G.ColorRamp = ColorRamp;

// A string or a list of strings, as a list. Undefined or null gives the default.
function toList(value, fallback) {
  if (value === undefined || value === null) return fallback.slice();
  if (typeof value === 'string') return [value];
  return value.slice();
}

// A particle recipe (effects-spec.md 2.1). Ranges are [min, max].
class EmitterDef {
  constructor(raw = {}) {
    this.texture = toList(raw.texture, []);
    this.blend = raw.blend ?? 'alpha';
    this.anchor = raw.anchor ?? 'enemyCenter';
    this.count = raw.count ?? 1;
    this.lifetimeMs = toList(raw.lifetimeMs, [100, 100]);
    this.speed = toList(raw.speed, [0, 0]);
    this.angleDeg = toList(raw.angleDeg, [0, 360]);
    this.gravity = raw.gravity ?? 0;
    this.scale = toList(raw.scale, [1, 1]);
    this.rotationDegPerSec = toList(raw.rotationDegPerSec, [0, 0]);
    this.alignToVelocity = raw.alignToVelocity ?? false;
    this.colorRamp = toList(raw.colorRamp, ['#FFFFFFFF', '#FFFFFF00']);
    this.cachedRamp = null;
  }

  get isAdditive() {
    return String(this.blend).toLowerCase() === 'additive';
  }

  // Parsed once, on first use (C# caches it the same way).
  get ramp() {
    if (this.cachedRamp === null) this.cachedRamp = ColorRamp.parse(this.colorRamp);
    return this.cachedRamp;
  }
}
G.EmitterDef = EmitterDef;

function soundFrom(raw) {
  const kind = raw.kind ?? 'effect';
  return Object.freeze({
    file: raw.file ?? '',
    kind,
    volume: raw.volume ?? 1,
    maxVoices: raw.maxVoices ?? 4,
    loop: raw.loop ?? false,
    duckOnPause: raw.duckOnPause ?? 1,
    startOn: raw.startOn ?? null,
    stopOn: raw.stopOn ?? null,
    isMusic: String(kind).toLowerCase() === 'music',
  });
}

function shipEffectFrom(raw) {
  return Object.freeze({
    id: raw.id ?? '',
    durationMs: raw.durationMs ?? 0,
    hz: raw.hz ?? 8,
    alpha: toList(raw.alpha, [0.4, 1]),
  });
}

// What to do when an event arrives, in one mode (modern or classic). Unknown fields are ignored.
function responseFrom(raw) {
  if (raw === undefined || raw === null) return null;
  const perEnemy = raw.perEnemy
    ? Object.freeze({
      emitters: toList(raw.perEnemy.emitters, []),
      staggerMs: raw.perEnemy.staggerMs ?? 0,
      order: raw.perEnemy.order ?? '',
    })
    : null;
  const sound = raw.sound
    ? Object.freeze({
      id: raw.sound.id ?? '',
      volume: raw.sound.volume ?? null,
      pitchJitter: raw.sound.pitchJitter ?? null,
      skipIfSameTick: raw.sound.skipIfSameTick ?? null,
    })
    : null;
  return Object.freeze({
    emitters: raw.emitters ?? null,
    emittersByType: raw.emittersByType ?? null,
    perEnemy,
    frames: raw.frames ?? null,
    flash: raw.flash ?? null,
    shake: raw.shake ?? null,
    shipEffect: raw.shipEffect ? shipEffectFrom(raw.shipEffect) : null,
    sound,
    hud: raw.hud ?? null,
    music: raw.music ?? null,
  });
}

// JSON with // and /* */ comments and trailing commas (the C# loader accepts both). Strings are left alone.
function stripJsonExtras(text) {
  let noComments = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      noComments += c;
      if (c === '\\') { noComments += text[i + 1] ?? ''; i++; } else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      noComments += c;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      noComments += '\n';
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? text.length : end + 1;
      noComments += ' ';
    } else {
      noComments += c;
    }
  }
  // Second pass: drop a comma that is followed only by whitespace and a closing bracket (outside strings).
  let out = '';
  inString = false;
  for (let i = 0; i < noComments.length; i++) {
    const c = noComments[i];
    if (inString) {
      out += c;
      if (c === '\\') { out += noComments[i + 1] ?? ''; i++; } else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') { inString = true; out += c; continue; }
    if (c === ',') {
      const next = noComments.slice(i + 1).match(/^\s*([}\]])/);
      if (next) continue;
    }
    out += c;
  }
  return out;
}

class EffectsConfig {
  constructor(data) {
    this.schemaVersion = data.schemaVersion ?? 0;
    this.reduceEffects = Object.freeze({
      particleScale: data.reduceEffects?.particleScale ?? 0.5,
      shake: data.reduceEffects?.shake ?? false,
      screenFlash: data.reduceEffects?.screenFlash ?? false,
    });
    this.emitters = mapValues(data.emitters, (raw) => new EmitterDef(raw));
    this.classicFrames = mapValues(data.classicFrames, (raw) => Object.freeze({
      textures: toList(raw.textures, []),
      frameMs: toList(raw.frameMs, []),
      size: toList(raw.size, [48, 48]),
      anchor: raw.anchor ?? 'enemyCenter',
    }));
    this.sounds = mapValues(data.sounds, soundFrom);
    this.classicAudio = Object.freeze({
      singleVoice: data.classicAudio?.singleVoice ?? false,
      volumeScale: data.classicAudio?.volumeScale ?? 1,
    });
    this.events = mapValues(data.events, (raw) => Object.freeze({
      modern: responseFrom(raw.modern),
      classic: responseFrom(raw.classic),
    }));
    Object.freeze(this);
  }

  // Builds the model from an already-parsed object (the browser uses G.EffectsData this way).
  static fromData(data) {
    if (data === null || typeof data !== 'object') throw new TypeError('effects data must be an object');
    return new EffectsConfig(data);
  }

  // Parses JSON text, with the comment and trailing-comma leniency of the C# loader.
  static parse(text) {
    if (typeof text !== 'string') throw new TypeError('effects text must be a string');
    return EffectsConfig.fromData(JSON.parse(stripJsonExtras(text)));
  }

  // The response for an event (by kind, e.g. "ShotFired") in the given mode, or null.
  getResponse(eventName, classic) {
    const entry = Object.hasOwn(this.events, eventName) ? this.events[eventName] : null;
    if (!entry) return null;
    return (classic ? entry.classic : entry.modern) ?? null;
  }
}

function mapValues(obj, fn) {
  const out = {};
  for (const [k, v] of Object.entries(obj ?? {})) out[k] = fn(v);
  return out;
}

G.EffectsConfig = EffectsConfig;
G.stripJsonExtras = stripJsonExtras;

// Fills {Name} placeholders from an event's field. Placeholders are PascalCase (C# property names) and event
// fields are camelCase, so {Points} matches `points`. Unknown names, or null values, leave the placeholder as is.
G.EffectText = Object.freeze({
  fill(template, source) {
    return template.replace(/\{(\w+)\}/g, (placeholder, name) => {
      const key = [name, name.charAt(0).toLowerCase() + name.slice(1)].find((k) => source && Object.hasOwn(source, k));
      if (key === undefined || source[key] === null || source[key] === undefined) return placeholder;
      return String(source[key]);
    });
  },
});
})();
