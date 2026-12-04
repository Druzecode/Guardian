(function () {
'use strict';
// Port of Guardian.Core/Simulation/HighScores.cs (JsonHighScoreTable) and the pilot-name rules from
// Guardian.Game/PilotSettings.cs (PilotName). The scores.xml import is dropped (user decision, proposal.md).
const G = (globalThis.Guardian ??= {});

const SIZE = 5;   // IHighScoreTable.Size

// PilotName (PilotSettings.cs): letters, digits and spaces, at most 12 characters, trimmed.
const PILOT_MAX_LENGTH = 12;
function isPilotChar(ch) {
  return /^[A-Za-z0-9 ]$/.test(ch);   // char.IsAsciiLetterOrDigit(c) || c == ' '
}
G.PilotName = Object.freeze({
  maxLength: PILOT_MAX_LENGTH,
  isAllowed: isPilotChar,
  // Where(IsAllowed).Take(MaxLength), then Trim: truncation happens before trimming, as in C#.
  clean(raw) {
    return Array.from(raw ?? '').filter(isPilotChar).slice(0, PILOT_MAX_LENGTH).join('').trim();
  },
});

// HighScores.cs Normalize: takes the first 5 entries and pads with ("", 0). It does NOT sort (the C# doc
// comment says it does; the code does not, so the port keeps the code's behaviour).
function normalize(entries) {
  const list = entries.slice(0, SIZE).map((e) => ({ name: e.name, score: e.score }));
  while (list.length < SIZE) list.push({ name: '', score: 0 });
  return list;
}

// Stored rows use the C# JSON shape { Name, Score }. Property names match case-insensitively, as System.Text.Json does.
// Any malformed row throws, and the caller turns that into an empty table (HighScores.cs catch block).
function parseRows(raw) {
  if (!Array.isArray(raw)) throw new TypeError('high scores must be a JSON array');
  return raw.map((row) => {
    if (!row || typeof row !== 'object') throw new TypeError('high score row must be an object');
    const name = row.Name ?? row.name ?? '';
    const score = row.Score ?? row.score;
    if (typeof name !== 'string') throw new TypeError('name must be a string');
    if (!Number.isInteger(score)) throw new TypeError('score must be an integer');
    return { name, score };
  });
}

class HighScoreTable {
  // store: a KeyValueStore (see Storage.js). Use HighScoreTable.load(store) rather than the constructor.
  constructor(store, entries = []) {
    this.store = store;
    this.rows = normalize(entries);
  }

  // Missing, corrupt or unreadable data gives an empty table (five ("", 0) rows), never an exception.
  static load(store) {
    let rows = [];
    try {
      const raw = store.readJson(G.KEYS.scores, null);
      if (raw !== null) rows = parseRows(raw);
    } catch {
      rows = [];
    }
    return new HighScoreTable(store, rows);
  }

  get entries() {
    return this.rows.map((r) => ({ ...r }));
  }

  // 1-based place the score would take, or 0. Strictly greater than the entry it replaces; ties go below (HighScores.cpp:324).
  placeFor(score) {
    for (let i = 0; i < this.rows.length; i++) {
      if (score > this.rows[i].score) return i + 1;
    }
    return 0;
  }

  // Inserts the score and drops the fifth entry. Returns the place, or 0 when the score does not qualify.
  add(name, score) {
    const place = this.placeFor(score);
    if (place === 0) return 0;
    this.rows.splice(place - 1, 0, { name, score });
    this.rows.splice(SIZE);
    return place;
  }

  // Returns true when the table was written to persistent storage. False means it is kept in memory for this session only.
  save() {
    const rows = this.rows.map((r) => ({ Name: r.name, Score: r.score }));
    return this.store.writeJson(G.KEYS.scores, rows);
  }
}
HighScoreTable.SIZE = SIZE;

G.HighScoreTable = HighScoreTable;
})();
