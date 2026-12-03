(function () {
'use strict';
// Test doubles for Web Storage. Inject these into KeyValueStore instead of localStorage.
const G = (globalThis.Guardian ??= {});

// A Map-backed fake. Set fake.failReads / fake.failWrites to true to make getItem / setItem throw,
// the way blocked storage or a full quota does. failWrites also breaks the availability probe.
function createFakeStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  const fake = {
    data,
    failReads: false,
    failWrites: false,
    getItem(key) {
      if (fake.failReads) throw new Error('SecurityError: storage blocked');
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      if (fake.failWrites) throw new Error('QuotaExceededError');
      data.set(key, String(value));
    },
    removeItem(key) {
      if (fake.failWrites) throw new Error('QuotaExceededError');
      data.delete(key);
    },
  };
  return fake;
}

G.fakes = Object.freeze({ createFakeStorage });
})();
