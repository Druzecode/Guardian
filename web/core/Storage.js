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

// settings.json in the .NET build holds one field, LastPilot (PilotSettings.cs). Read and write failures are ignored.
class Settings {
  constructor(store, lastPilot = '') {
    this.store = store;
    this.lastPilot = lastPilot;
  }

  static load(store) {
    const raw = store.readJson(G.KEYS.settings, null);
    const lastPilot = raw && typeof raw === 'object' && typeof raw.lastPilot === 'string'
      ? G.PilotName.clean(raw.lastPilot)
      : '';
    return new Settings(store, lastPilot);
  }

  // Keeps the name for this session even when storage is unavailable. Returns true when it was persisted.
  setLastPilot(name) {
    this.lastPilot = name;
    return this.save();
  }

  save() {
    return this.store.writeJson(G.KEYS.settings, { lastPilot: this.lastPilot });
  }
}

G.Settings = Settings;
})();
