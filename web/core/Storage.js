(function () {
'use strict';
// Browser persistence: versioned localStorage keys, JSON, and an in-memory fallback when storage is blocked,
// missing (Node), throws (Safari private mode, quota) or is revoked mid-session.
const G = (globalThis.Guardian ??= {});

// Bump the version (v2) only with a migration; old keys are then simply ignored.
G.KEYS = Object.freeze({
  scores: 'guardian.v1.scores',
  settings: 'guardian.v1.settings',
});

const PROBE_KEY = 'guardian.v1.__probe__';

class KeyValueStore {
  // backend: a Web Storage-like object (getItem / setItem / removeItem), or null for memory only.
  // Injected so tests can pass a fake; the browser passes localStorage (see createBrowserStore).
  constructor(backend) {
    this.backend = null;
    this.memory = new Map();
    if (backend) {
      try {
        backend.setItem(PROBE_KEY, '1');
        backend.removeItem(PROBE_KEY);
        this.backend = backend;
      } catch { /* blocked, private mode or no room: memory only */ }
    }
  }

  get persistent() {
    return this.backend !== null;
  }

  // Raw string, or null when the key is absent. A read failure drops to memory for the rest of the session.
  readRaw(key) {
    if (this.backend) {
      try {
        return this.backend.getItem(key);
      } catch {
        this.backend = null;
      }
    }
    return this.memory.has(key) ? this.memory.get(key) : null;
  }

  // Keeps the value in memory either way. Returns true only when it reached persistent storage.
  writeRaw(key, value) {
    this.memory.set(key, value);
    if (!this.backend) return false;
    try {
      this.backend.setItem(key, value);
      return true;
    } catch {
      this.backend = null;   // quota or revoked: stay in memory from now on
      return false;
    }
  }

  // Fallback when the key is absent or the JSON is corrupt.
  readJson(key, fallback) {
    const raw = this.readRaw(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  writeJson(key, value) {
    return this.writeRaw(key, JSON.stringify(value));
  }
}

// localStorage can be missing (Node), or merely present but throwing on access (blocked storage, file:// in some browsers).
// Node 22+ warns when the global is read without --localstorage-file, so only look once a window exists.
function browserLocalStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

G.KeyValueStore = KeyValueStore;
G.createBrowserStore = () => new KeyValueStore(browserLocalStorage());

// settings.json in the .NET build holds one field, LastPilot (PilotSettings.cs). The web build adds reduceEffects:
// true/false once the player has chosen, null while unset (the caller then falls back to prefers-reduced-motion).
// It is only written once set, so an unset file keeps the .NET shape. Read and write failures are ignored.
// Touch support (docs/web/touch-design.md §7) adds three booleans, also written only once they are true:
//   touchSwap (BUTTON SIDE: SWAPPED = FIRE on the left), muted (SOUND off), touchTutorialSeen (first-run overlay shown).
const FLAGS = Object.freeze(['touchSwap', 'muted', 'touchTutorialSeen']);

class Settings {
  constructor(store, lastPilot = '', reduceEffects = null, flags = {}) {
    this.store = store;
    this.lastPilot = lastPilot;
    this.reduceEffects = reduceEffects;
    for (const f of FLAGS) this[f] = flags[f] === true;
  }

  static load(store) {
    const raw = store.readJson(G.KEYS.settings, null);
    const obj = raw && typeof raw === 'object' ? raw : {};
    const lastPilot = typeof obj.lastPilot === 'string' ? G.PilotName.clean(obj.lastPilot) : '';
    const reduceEffects = typeof obj.reduceEffects === 'boolean' ? obj.reduceEffects : null;
    const flags = Object.fromEntries(FLAGS.map((f) => [f, obj[f] === true]));
    return new Settings(store, lastPilot, reduceEffects, flags);
  }

  // touchSwap / muted / touchTutorialSeen. Returns true when it was persisted.
  setFlag(name, value) {
    if (!FLAGS.includes(name)) return false;
    this[name] = value === true;
    return this.save();
  }

  // Keeps the name for this session even when storage is unavailable. Returns true when it was persisted.
  setLastPilot(name) {
    this.lastPilot = name;
    return this.save();
  }

  // true/false, or null to go back to "unset" (follow the system setting). Returns true when it was persisted.
  setReduceEffects(value) {
    this.reduceEffects = typeof value === 'boolean' ? value : null;
    return this.save();
  }

  save() {
    const data = { lastPilot: this.lastPilot };
    if (this.reduceEffects !== null) data.reduceEffects = this.reduceEffects;
    for (const f of FLAGS) if (this[f]) data[f] = true;
    return this.store.writeJson(G.KEYS.settings, data);
  }
}

G.Settings = Settings;
})();
