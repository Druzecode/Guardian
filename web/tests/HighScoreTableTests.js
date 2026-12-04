(function () {
'use strict';
// Port of Guardian.Core.Tests/Simulation/HighScoreTableTests.cs without the scores.xml import tests (dropped by user decision).
// Load/Save run against an injected fake storage. Test names kept from the C# suite where they still apply.
const G = (globalThis.Guardian ??= {});
const H = G.harness;
const { HighScoreTable, KeyValueStore, KEYS } = G;

const EMPTY = { name: '', score: 0 };

// The C# fixture's five scores (it was the scores.xml file; here it is seeded as the stored JSON).
const FIXTURE_ROWS = [
  { Name: 'Drew', Score: 4640 },
  { Name: 'Drew', Score: 565 },
  { Name: 'Drew', Score: 225 },
  { Name: 'Drew', Score: 225 },
  { Name: 'Drew', Score: 115 },
];

// A table loaded from a store that already holds the given JSON text (the C# tests wrote a file first).
function loadWith(rawJson) {
  const fake = G.fakes.createFakeStorage(rawJson === undefined ? {} : { [KEYS.scores]: rawJson });
  return { fake, table: HighScoreTable.load(new KeyValueStore(fake)) };
}

const fixtureTable = () => loadWith(JSON.stringify(FIXTURE_ROWS)).table;

H.test('Size_IsFive', () => {
  H.eq(HighScoreTable.SIZE, 5);
});

H.test('Load_MissingKey_GivesFiveEmptyRows', () => {
  const { table } = loadWith();
  H.eq(table.entries, [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
});

H.test('Load_CorruptJson_IsAnEmptyTable_NotAnException', () => {
  const { table } = loadWith('{ this is not json');
  H.eq(table.entries, [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
});

H.test('Load_WrongShape_IsAnEmptyTable_NotAnException', () => {
  // Valid JSON, wrong types: an object instead of an array, a string score, a non-string name.
  H.eq(loadWith('{"Name":"Ann","Score":9000}').table.entries[0], EMPTY);
  H.eq(loadWith('[{"Name":"Ann","Score":"9000"}]').table.entries[0], EMPTY);
  H.eq(loadWith('[{"Name":42,"Score":9000}]').table.entries[0], EMPTY);
  H.eq(loadWith('[{"Name":"Ann","Score":1.5}]').table.entries[0], EMPTY);
  H.eq(loadWith('[null]').table.entries[0], EMPTY);
});

H.test('Load_ShortJson_PadsToFiveRows', () => {
  const { table } = loadWith('[{"Name":"Ann","Score":9000}]');
  H.eq(table.entries.length, 5);
  H.eq(table.entries[0], { name: 'Ann', score: 9000 });
  H.eq(table.entries.slice(1), [EMPTY, EMPTY, EMPTY, EMPTY]);
});

H.test('Load_LowercaseKeysAndNullName_AreAccepted', () => {
  // System.Text.Json matches property names case-insensitively; a null name becomes "".
  const { table } = loadWith('[{"name":"Ann","score":70},{"Name":null,"Score":60}]');
  H.eq(table.entries.slice(0, 2), [{ name: 'Ann', score: 70 }, { name: '', score: 60 }]);
});

H.test('Load_MoreThanFiveRows_KeepsTheFirstFive', () => {
  const rows = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ Name: 'P' + n, Score: 100 - n }));
  const { table } = loadWith(JSON.stringify(rows));
  H.eq(table.entries.map((e) => e.name), ['P1', 'P2', 'P3', 'P4', 'P5']);
});

H.test('PlaceFor_TiesGoBelowExistingEntries', () => {
  const table = fixtureTable();
  H.eq(table.placeFor(566), 2);
  H.eq(table.placeFor(225), 5);   // ties with places 3 and 4, so it goes below them
  H.eq(table.placeFor(116), 5);
  H.eq(table.placeFor(115), 0);
  H.eq(table.placeFor(-10), 0);
});

H.test('Add_InsertsBestFirst_AndDropsTheFifth', () => {
  const table = fixtureTable();
  const place = table.add('Ann', 1000);

  H.eq(place, 2);                                   // second only to 4640
  H.eq(table.entries.map((e) => e.score), [4640, 1000, 565, 225, 225]);
  H.eq(table.entries[1].name, 'Ann');
  H.eq(table.entries.some((e) => e.score === 115), false);
});

H.test('Add_BelowTheTable_ReturnsZeroAndChangesNothing', () => {
  const table = fixtureTable();
  const before = table.entries;

  H.eq(table.add('Ann', 50), 0);

  H.eq(table.entries, before);
});

H.test('Save_ThenLoad_RoundTripsNamesWithAnyCharacters', () => {
  const fake = G.fakes.createFakeStorage();
  const store = new KeyValueStore(fake);
  const table = HighScoreTable.load(store);
  const odd = "O'Neil <3 \"quoted\"\tTab";
  table.add(odd, 999);

  H.eq(table.save(), true);
  const reloaded = HighScoreTable.load(store);

  H.eq(reloaded.entries[0], { name: odd, score: 999 });
});

H.test('Save_WritesToTheVersionedScoresKey', () => {
  const fake = G.fakes.createFakeStorage();
  const table = HighScoreTable.load(new KeyValueStore(fake));
  table.add('Ann', 500);
  table.save();

  H.eq(KEYS.scores, 'guardian.v1.scores');
  H.eq(JSON.parse(fake.data.get(KEYS.scores))[0], { Name: 'Ann', Score: 500 });   // C#-shaped rows
});

H.test('Save_WhenStorageFails_ReturnsFalseAndKeepsTheTableForThisSession', () => {
  const fake = G.fakes.createFakeStorage();
  const store = new KeyValueStore(fake);
  const table = HighScoreTable.load(store);
  table.add('Ann', 500);
  fake.failWrites = true;

  H.eq(table.save(), false);
  H.eq(table.entries[0], { name: 'Ann', score: 500 });
  H.eq(store.persistent, false);
});

H.test('Load_WhenStorageThrowsOnRead_IsAnEmptyTable', () => {
  const fake = G.fakes.createFakeStorage({ [KEYS.scores]: JSON.stringify(FIXTURE_ROWS) });
  fake.failReads = true;
  // The store is probed before the failing read, so it starts persistent and then drops to memory.
  const table = HighScoreTable.load(new KeyValueStore(fake));
  H.eq(table.entries, [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
});
})();
