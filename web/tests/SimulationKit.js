(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/Simulation/SimulationKit.cs: ScriptedRandom and SimKit (TempDir is not needed: the
// high-score tests use a fake storage instead). Exposed as G.SimKit for the simulation test files.
const H = G.harness;

// Deterministic IRandomSource for tests. Values are consumed in call order. Spawns call next(1,100) for the type
// roll, then a position range (none for aliens), so a script is a flat list of [roll, x, roll, x, ...]. Once a
// finite script runs out, every call returns minInclusive (roll 1 = small rock, x = 20: harmless, far from the
// ship). ScriptedRandom.cycling repeats a pattern forever. Every value is range-checked, so a misaligned script
// fails loudly.
class ScriptedRandom {
  constructor(...values) {
    this._values = values;
    this._cycle = null;
    this._cycleIndex = 0;
    this.requests = [];   // every [min, max] the simulation asked for, in order
  }

  // Repeats `pattern` indefinitely, e.g. cycling(1, 380) = a small rock on the ship every spawn.
  static cycling(...pattern) {
    const r = new ScriptedRandom();
    r._cycle = pattern;
    return r;
  }

  next(minInclusive, maxInclusive) {
    this.requests.push([minInclusive, maxInclusive]);
    let value;
    if (this._cycle) {
      value = this._cycle[this._cycleIndex];
      this._cycleIndex = (this._cycleIndex + 1) % this._cycle.length;
    } else if (this._values.length > 0) {
      value = this._values.shift();
    } else {
      value = minInclusive;
    }
    if (value < minInclusive || value > maxInclusive) {
      throw new Error(`Scripted value ${value} is outside the requested range [${minInclusive}, ${maxInclusive}]; the script is misaligned.`);
    }
    return value;
  }
}

const none = G.InputState.none;

// Advances by `ms` in ONE update call and returns a copy of its events.
function advance(sim, ms, input = none) {
  return [...sim.update(ms, input)];
}

// Advances in stepMs chunks until a single update call produces events matching `predicate`. Returns that call's
// events. Throws if maxMs passes first.
function stepUntil(sim, predicate, maxMs, input = none, stepMs = 10) {
  let elapsed = 0;
  while (elapsed < maxMs) {
    const events = advance(sim, stepMs, input);
    elapsed += stepMs;
    if (predicate(events)) return events;
  }
  throw new Error(`Condition not reached within ${maxMs} ms of simulated time.`);
}

// events.OfType<T>() for the JS events: filter by kind.
const ofKind = (events, kind) => events.filter((e) => e.kind === kind);
const has = (events, kind) => events.some((e) => e.kind === kind);

// Assert.Single: exactly one item (optionally matching), returned.
function single(items, predicate = () => true, msg = '') {
  const matches = items.filter(predicate);
  H.eq(matches.length, 1, msg || 'expected exactly one item');
  return matches[0];
}

// Assert.InRange (inclusive) and Assert.True.
function inRange(actual, low, high, msg = '') {
  if (!(actual >= low && actual <= high)) throw new Error(`${msg ? msg + ': ' : ''}expected ${actual} in [${low}, ${high}]`);
}
function ok(condition, msg = 'expected true') {
  if (!condition) throw new Error(msg);
}

G.SimKit = Object.freeze({
  ScriptedRandom,
  advance,
  stepUntil,
  ofKind,
  has,
  single,
  inRange,
  ok,
  SmallRollValue: 1,    // a small rock (type roll 1)
  BigRollValue: 2,      // a big rock at level 1 (even)
  CometRollValue: 17,   // a comet at level 2+ (multiple of 17)
  AlienRollValue: 25,   // an alien at level 4+ (multiple of 25)
});
})();
