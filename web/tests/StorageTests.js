(function () {
'use strict';
// Tests for Storage.js (KeyValueStore, Settings) and the PilotName rules. Not in the C# suite: they cover the
// browser storage layer that has no C# equivalent, plus PilotSettings.cs behaviour that had no tests.
const G = (globalThis.Guardian ??= {});
const H = G.harness;
const { KeyValueStore, Settings, KEYS, PilotName } = G;

H.test('Keys_AreVersioned', () => {
  H.eq(KEYS.scores, 'guardian.v1.scores');
  H.eq(KEYS.settings, 'guardian.v1.settings');
});

H.test('Store_UsesTheBackend_AndIsPersistent_WhenItWorks', () => {
  const fake = G.fakes.createFakeStorage();
  const store = new KeyValueStore(fake);
  H.eq(store.persistent, true);
  store.writeJson('k', { a: 1 });
  H.eq(fake.data.get('k'), '{"a":1}');
  H.eq(store.readJson('k', null), { a: 1 });
});

H.test('Store_IsMemoryOnly_WhenThereIsNoBackend', () => {
  const store = new KeyValueStore(null);
  H.eq(store.persistent, false);
  H.eq(store.writeJson('k', [1, 2]), false);
  H.eq(store.readJson('k', null), [1, 2]);
});

H.test('Store_IsMemoryOnly_WhenTheProbeThrows', () => {
  // Safari private mode and some quota-zero browsers throw on the first write.
  const fake = G.fakes.createFakeStorage();
  fake.failWrites = true;
  const store = new KeyValueStore(fake);
  H.eq(store.persistent, false);
  H.eq(fake.data.size, 0);
});

H.test('Store_FallsBackToMemory_WhenAWriteFailsLater', () => {
  const fake = G.fakes.createFakeStorage();
  const store = new KeyValueStore(fake);
  store.writeJson('k', 'first');
  fake.failWrites = true;

  H.eq(store.writeJson('k', 'second'), false);
  H.eq(store.persistent, false);
  H.eq(store.readJson('k', null), 'second');   // still available for this session
});

H.test('Store_FallsBackToMemory_WhenAReadThrows', () => {
  const fake = G.fakes.createFakeStorage({ k: '"stored"' });
  const store = new KeyValueStore(fake);
  fake.failReads = true;
  H.eq(store.readJson('k', 'fallback'), 'fallback');   // nothing in memory yet
  H.eq(store.persistent, false);
});

H.test('ReadJson_CorruptValue_ReturnsTheFallback', () => {
  const store = new KeyValueStore(G.fakes.createFakeStorage({ k: '{ not json' }));
  H.eq(store.readJson('k', 'fallback'), 'fallback');
});

H.test('ReadJson_MissingKey_ReturnsTheFallback', () => {
  const store = new KeyValueStore(G.fakes.createFakeStorage());
  H.eq(store.readJson('nope', 7), 7);
});

H.test('CreateBrowserStore_NeverThrows_EvenWithoutLocalStorage', () => {
  // In Node there is no localStorage, so this is memory-only; in a browser it may be persistent. Either is fine.
  const store = G.createBrowserStore();
  H.eq(store instanceof KeyValueStore, true);
  H.eq(typeof store.persistent, 'boolean');
});

// --- Settings (PilotSettings.cs) ---------------------------------------------------------------

H.test('Settings_DefaultsWhenMissing', () => {
  const store = new KeyValueStore(G.fakes.createFakeStorage());
  H.eq(Settings.load(store).lastPilot, '');
});

H.test('Settings_CorruptJson_IsDefaults', () => {
  const store = new KeyValueStore(G.fakes.createFakeStorage({ [KEYS.settings]: '{oops' }));
  H.eq(Settings.load(store).lastPilot, '');
});

H.test('Settings_WrongShape_IsDefaults', () => {
  const store = new KeyValueStore(G.fakes.createFakeStorage({ [KEYS.settings]: '{"lastPilot":12}' }));
  H.eq(Settings.load(store).lastPilot, '');
});

H.test('Settings_LoadCleansTheStoredName', () => {
  // PilotSettings.Load runs PilotName.Clean on what it reads.
  const store = new KeyValueStore(G.fakes.createFakeStorage({ [KEYS.settings]: '{"lastPilot":"  Ann<>!  "}' }));
  H.eq(Settings.load(store).lastPilot, 'Ann');
});

H.test('Settings_SetLastPilot_SurvivesReload', () => {
  const fake = G.fakes.createFakeStorage();
  const store = new KeyValueStore(fake);
  const settings = Settings.load(store);

  H.eq(settings.setLastPilot('Drew 2'), true);
  H.eq(Settings.load(new KeyValueStore(fake)).lastPilot, 'Drew 2');
  H.eq(JSON.parse(fake.data.get(KEYS.settings)), { lastPilot: 'Drew 2' });
});

H.test('Settings_SetLastPilot_WhenStorageFails_KeepsTheNameForThisSession', () => {
  const fake = G.fakes.createFakeStorage();
  fake.failWrites = true;
  const settings = Settings.load(new KeyValueStore(fake));

  H.eq(settings.setLastPilot('Ann'), false);
  H.eq(settings.lastPilot, 'Ann');   // ignored write failure, as in PilotSettings.SetLastPilot
});

// --- Settings.reduceEffects (web only) ---------------------------------------------------------------

H.test('Settings_ReduceEffects_IsNullWhenUnsetOrNotABoolean', () => {
  H.eq(Settings.load(new KeyValueStore(G.fakes.createFakeStorage())).reduceEffects, null);
  const bad = new KeyValueStore(G.fakes.createFakeStorage({ [KEYS.settings]: '{"lastPilot":"Ann","reduceEffects":"yes"}' }));
  H.eq(Settings.load(bad).reduceEffects, null);
});

H.test('Settings_ReduceEffects_SurvivesReload_AndKeepsThePilot', () => {
  const fake = G.fakes.createFakeStorage();
  const settings = Settings.load(new KeyValueStore(fake));
  settings.setLastPilot('Ann');
  settings.setReduceEffects(true);
  const again = Settings.load(new KeyValueStore(fake));
  H.eq([again.lastPilot, again.reduceEffects], ['Ann', true]);
  H.eq(JSON.parse(fake.data.get(KEYS.settings)), { lastPilot: 'Ann', reduceEffects: true });
});

H.test('Settings_ReduceEffects_BackToNull_IsNotWritten', () => {
  const fake = G.fakes.createFakeStorage();
  const settings = Settings.load(new KeyValueStore(fake));
  settings.setReduceEffects(false);
  settings.setReduceEffects(null);
  H.eq(JSON.parse(fake.data.get(KEYS.settings)), { lastPilot: '' });
});

// --- PilotName (PilotSettings.cs) --------------------------------------------------------------

H.test('PilotName_MaxLength_IsTwelve', () => {
  H.eq(PilotName.maxLength, 12);
});

H.test('PilotName_AllowsLettersDigitsAndSpaces_Only', () => {
  H.eq(PilotName.clean('Ann 99'), 'Ann 99');
  H.eq(PilotName.clean("O'Neil-<3>"), 'ONeil3');
  H.eq(PilotName.clean('café'), 'caf');   // non-ASCII letters are dropped, as char.IsAsciiLetterOrDigit does
});

H.test('PilotName_TruncatesToTwelveBeforeTrimming', () => {
  H.eq(PilotName.clean('abcdefghijkl mno'), 'abcdefghijkl');
  H.eq(PilotName.clean('abcdefghijk   x'), 'abcdefghijk');   // 12 chars cut inside the spaces, then trimmed
});

H.test('PilotName_TrimsAndHandlesNull', () => {
  H.eq(PilotName.clean('   Ann   '), 'Ann');
  H.eq(PilotName.clean(null), '');
  H.eq(PilotName.clean(undefined), '');
});
})();
