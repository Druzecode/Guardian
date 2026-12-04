(function () {
'use strict';
// Tiny no-dependency test harness: test / eq / near / throws / theory / run.
// Attached to G.harness so both node (run.js) and the browser (index.html) can use it.
const G = (globalThis.Guardian ??= {});
const cases = [];

class AssertionError extends Error {}
const show = (v) => { try { return JSON.stringify(v) ?? String(v); } catch { return String(v); } };
const prefix = (msg) => (msg ? `${msg}: ` : '');
const fail = (msg) => { throw new AssertionError(msg); };

// Structural equality for numbers, strings, arrays and plain objects (getters are ignored on frozen objects).
function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
}

function test(name, fn) { cases.push({ name, fn }); }
function eq(actual, expected, msg = '') {
  if (!deepEqual(actual, expected)) fail(`${prefix(msg)}expected ${show(expected)}, got ${show(actual)}`);
}
function near(actual, expected, eps = 5e-7, msg = '') {
  if (!(Math.abs(actual - expected) <= eps)) fail(`${prefix(msg)}expected ~${expected}, got ${actual} (eps ${eps})`);
}
function throws(fn, msg = '') {
  try { fn(); } catch (e) { return e; }
  return fail(`${prefix(msg)}expected an exception`);
}
// xUnit [Theory]: one test case per row, named like "name [row]".
function theory(name, rows, fn) {
  rows.forEach((row) => test(`${name} ${show(row)}`, () => fn(...row)));
}

function run(log = console.log) {
  const failures = [];
  for (const c of cases) {
    try { c.fn(); } catch (e) { failures.push({ name: c.name, message: e.message }); }
  }
  for (const f of failures) log(`FAIL ${f.name}\n     ${f.message}`);
  const passed = cases.length - failures.length;
  log(`${passed} passed, ${failures.length} failed, ${cases.length} total`);
  return { passed, failed: failures.length, total: cases.length };
}

G.harness = Object.freeze({ test, eq, near, throws, theory, run });
})();
