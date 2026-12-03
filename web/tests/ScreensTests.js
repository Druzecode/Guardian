(function () {
'use strict';
// Tests for the screen stack and menu screens (web/src/screens, web/src/ui.js). Non-drawing logic is asserted
// directly; drawing is checked through a recording fake canvas (the text that was drawn, and in what order).
const G = (globalThis.Guardian ??= {});
const H = G.harness;

// --- fakes -------------------------------------------------------------------------------------------------------

// A canvas double that records calls. measureText is 8 px per character, so widths are predictable.
function fakeCtx() {
  const calls = [];
  const rec = (name) => (...args) => { calls.push([name, ...args]); };
  const ctx = {
    calls,
    font: '', fillStyle: '', strokeStyle: '', textAlign: '', textBaseline: '', lineWidth: 1,
    globalAlpha: 1, shadowColor: '', shadowBlur: 0,
    fillRect: rec('fillRect'),
    fillText: (s, x, y) => { calls.push(['fillText', String(s), x, y, ctx.fillStyle]); },
    measureText: (s) => ({ width: String(s).length * 8 }),
    beginPath: rec('beginPath'), rect: rec('rect'), fill: rec('fill'), stroke: rec('stroke'), closePath: rec('closePath'),
    moveTo: rec('moveTo'), lineTo: rec('lineTo'),
    drawImage: rec('drawImage'), save: rec('save'), restore: rec('restore'),
  };
  return ctx;
}
const drawnText = (ctx) => ctx.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
const drawnColor = (ctx, s) => {
  const hit = ctx.calls.find((c) => c[0] === 'fillText' && c[1] === s);
  return hit ? hit[4] : null;
};

const NO_ACTIONS = Object.freeze({
  left: false, right: false, fire: false, up: false, down: false, confirm: false, back: false,
  pause: false, toggleArt: false, backspace: false, anyKey: false, typed: '',
});
const acts = (over = {}) => ({ ...NO_ACTIONS, ...over });

// The app object the stack is built with. Callbacks record into arrays (no `this` counters, see the stack's context).
function makeApp(over = {}) {
  const fake = G.fakes.createFakeStorage();
  const store = new G.KeyValueStore(fake);
  const log = { started: [], quits: [], opened: [], versions: [] };
  const app = {
    scores: G.HighScoreTable.load(store),
    settings: G.Settings.load(store),
    backdrop: null,
    version: '9.9.9',
    log,
    fake,
    startGame: (pilot) => { log.started.push(pilot); },
    quit: () => { log.quits.push(true); },
    openUrl: (url) => { log.opened.push(url); },
    ...over,
  };
  return app;
}

function stackWith(app, ...screens) {
  const stack = new G.ScreenStack(app);
  for (const s of screens) stack.push(s);
  return stack;
}

const S = () => G.Screens;

// A screen double for stack tests: records update, draw and hooks.
function probe(name, { overlay = false } = {}) {
  const events = [];
  return {
    name, events,
    get isOverlay() { return overlay; },
    enter() { events.push('enter'); },
    exit() { events.push('exit'); },
    update(dt) { events.push(`update:${dt}`); },
    draw(ctx, ui) { events.push('draw'); ui.text(name, 0, 0, 'f', '#fff'); },
  };
}

// --- ScreenStack ---------------------------------------------------------------------------------------------------

H.test('Stack_PushPopReplace_TrackTheTop', () => {
  const stack = new G.ScreenStack({});
  const a = probe('a'), b = probe('b'), c = probe('c');
  stack.push(a);
  stack.push(b);
  H.eq([stack.size, stack.top], [2, b]);
  H.eq(stack.pop(), b);
  H.eq(stack.screens, [a]);
  stack.replace(c);                                  // pops a, pushes c
  H.eq([stack.size, stack.top], [1, c]);
  H.eq(stack.screens, [c]);
});

H.test('Stack_ReturnToTitle_KeepsOnlyTheBottom', () => {
  const title = probe('title');
  const stack = stackWith({}, title, probe('x'), probe('y', { overlay: true }));
  stack.returnToTitle();
  H.eq(stack.screens, [title]);
});

H.test('Stack_Clear_EmptiesEverything', () => {
  const stack = stackWith({}, probe('a'), probe('b'));
  stack.clear();
  H.eq([stack.size, stack.top], [0, null]);
});

H.test('Stack_UpdatesOnlyTheTop', () => {
  const below = probe('below'), top = probe('top');
  const stack = stackWith({}, below, top);
  stack.update(16, acts());
  H.eq(below.events, ['enter']);                     // pushed (enter ran); it never updated
  H.eq(top.events, ['enter', 'update:16']);
});

H.test('Stack_EnterAndExitHooksRunOnPushAndPop', () => {
  const a = probe('a');
  const stack = stackWith({}, a);
  stack.pop();
  H.eq(a.events, ['enter', 'exit']);
});

H.test('Stack_DrawsOverlaysOverTheScreenBeneath', () => {
  const game = probe('game'), pause = probe('pause', { overlay: true });
  const stack = stackWith({}, game, pause);
  const ctx = fakeCtx();
  stack.draw(ctx, new G.Ui(ctx));
  H.eq(drawnText(ctx), ['game', 'pause']);
});

H.test('Stack_DrawsOnlyTheTopWhenItIsNotAnOverlay', () => {
  const title = probe('title'), menu = probe('menu');
  const stack = stackWith({}, title, menu);
  const ctx = fakeCtx();
  stack.draw(ctx, new G.Ui(ctx));
  H.eq(drawnText(ctx), ['menu']);
});

H.test('Stack_DrawsTwoOverlaysAboveTheLowestNonOverlay', () => {
  const game = probe('game'), pause = probe('pause', { overlay: true }), more = probe('more', { overlay: true });
  const stack = stackWith({}, game, pause, more);
  const ctx = fakeCtx();
  stack.draw(ctx, new G.Ui(ctx));
  H.eq(drawnText(ctx), ['game', 'pause', 'more']);
});

H.test('Stack_ScreensNavigateThroughAppNav', () => {
  const app = makeApp();
  const title = new (S().TitleScreen)(app);
  const stack = stackWith(app, title);
  stack.update(0, acts({ confirm: true }));          // NEW GAME
  H.eq(stack.top instanceof S().NameEntryScreen, true);
  H.eq(stack.size, 2);
});

H.test('Stack_TapRunsTheRegionUnderThePoint', () => {
  const app = makeApp();
  const stack = stackWith(app, new (S().TitleScreen)(app));
  // Row 1 (HIGH SCORES) is centred on y = 306: a tap inside its 34 px band opens it.
  H.eq(stack.tap(395, 306), true);
  H.eq(stack.top instanceof S().HighScoresScreen, true);
});

H.test('Stack_TapOutsideRegionsReturnsFalse', () => {
  const app = makeApp();
  const stack = stackWith(app, new (S().TitleScreen)(app));
  H.eq(stack.tap(10, 10), false);
  H.eq(stack.size, 1);
});

H.test('Stack_TapOnAScreenWithoutRegionsReturnsFalse', () => {
  const stack = stackWith({}, probe('plain'));
  H.eq(stack.tap(100, 100), false);
});

// --- Ui helpers ----------------------------------------------------------------------------------------------------

H.theory('Ui_Thousands_InsertsSeparators', [
  [0, '0'],
  [999, '999'],
  [1000, '1,000'],
  [1234567, '1,234,567'],
], (n, expected) => H.eq(G.Ui.thousands(n), expected));

H.test('Ui_NudgeOffset_DecaysToZero', () => {
  H.eq(G.Ui.nudgeOffset(0.1), 3);
  H.near(G.Ui.nudgeOffset(0.05), 1.5, 1e-9);
  H.eq(G.Ui.nudgeOffset(0), 0);
});

H.test('Ui_Clip_TrimsToWidth', () => {
  const ctx = fakeCtx();
  const ui = new G.Ui(ctx);
  H.eq(ui.clip('f', 'ABCDEFGH', 40), 'ABCDE');   // 8 px per character: five fit in 40 px
  H.eq(ui.clip('f', 'AB', 100), 'AB');
});

H.test('Ui_MenuRow_DrawsTheSelectedLabelInInkAndTheRestDim', () => {
  const ctx = fakeCtx();
  const ui = new G.Ui(ctx);
  const { ink, dim } = ui.colors;
  ui.menuRow('ONE', 395, 262, 320, true);
  ui.menuRow('TWO', 395, 306, 320, false);
  H.eq(drawnColor(ctx, 'ONE'), ink);
  H.eq(drawnColor(ctx, 'TWO'), dim);
});

H.test('Ui_Sprite_WithoutATexture_DrawsNothing', () => {
  const ctx = fakeCtx();
  H.eq(new G.Ui(ctx).sprite('ship', 0, 0, 74, 74), false);
  H.eq(ctx.calls.some((c) => c[0] === 'drawImage'), false);
});

// --- TitleScreen ---------------------------------------------------------------------------------------------------

H.test('Title_DownAndUpWrapAround', () => {
  const app = makeApp();
  const title = new (S().TitleScreen)(app);
  const stack = stackWith(app, title);
  stack.update(0, acts({ up: true }));
  H.eq(title.selected, 4);                           // wraps to QUIT
  stack.update(0, acts({ down: true }));
  H.eq(title.selected, 0);                           // and back to NEW GAME
});

H.test('Title_BackMovesToQuit_ThenBackAgainQuits', () => {
  const app = makeApp();
  const title = new (S().TitleScreen)(app);
  const stack = stackWith(app, title);
  stack.update(0, acts({ back: true }));
  H.eq([title.selected, app.log.quits.length], [4, 0]);
  stack.update(0, acts({ back: true }));
  H.eq(app.log.quits.length, 1);
});

H.test('Title_ConfirmOnQuitCallsQuit', () => {
  const app = makeApp();
  const title = new (S().TitleScreen)(app);
  title.selected = 4;
  stackWith(app, title).update(0, acts({ confirm: true }));
  H.eq(app.log.quits.length, 1);
});

H.theory('Title_ConfirmOpensTheMatchingScreen', [
  [1, 'HighScoresScreen'],
  [2, 'HowToPlayScreen'],
  [3, 'AboutScreen'],
], (index, screenName) => {
  const app = makeApp();
  const title = new (S().TitleScreen)(app);
  title.selected = index;
  const stack = stackWith(app, title);
  stack.update(0, acts({ confirm: true }));
  H.eq(stack.top.constructor.name, screenName);
});

H.test('Title_TapSelectsAndActivatesARow', () => {
  const app = makeApp();
  const title = new (S().TitleScreen)(app);
  const stack = stackWith(app, title);
  H.eq(stack.tap(395, 262 + 44 * 2), true);          // HOW TO PLAY
  H.eq(stack.top.constructor.name, 'HowToPlayScreen');
});

H.test('Title_DrawsEveryItemAndTheLastPilot', () => {
  const app = makeApp();
  app.settings.lastPilot = 'Ann';
  const ctx = fakeCtx();
  new (S().TitleScreen)(app).draw(ctx, new G.Ui(ctx));
  const text = drawnText(ctx);
  for (const label of ['NEW GAME', 'HIGH SCORES', 'HOW TO PLAY', 'ABOUT', 'QUIT']) H.eq(text.includes(label), true, label);
  H.eq(text.includes('Ann'), true);
  H.eq(text.includes('PILOT '), true);
});

// --- NameEntryScreen -----------------------------------------------------------------------------------------------

const nameScreen = (app) => new (S().NameEntryScreen)(app);

H.test('NameEntry_PrefillIsReplacedByTyping', () => {
  const app = makeApp();
  app.settings.lastPilot = 'Ann';
  const screen = nameScreen(app);
  H.eq([screen.name, screen.selectAll], ['Ann', true]);
  stackWith(app, screen).update(0, acts({ typed: 'B' }));
  H.eq(screen.name, 'B');
});

H.test('NameEntry_TypedCharactersAppend_AndDisallowedAreIgnored', () => {
  const app = makeApp();
  const screen = nameScreen(app);
  stackWith(app, screen).update(0, acts({ typed: 'a-b!c 1' }));
  H.eq(screen.name, 'abc 1');
});

H.test('NameEntry_StopsAtTwelveCharacters', () => {
  const app = makeApp();
  const screen = nameScreen(app);
  stackWith(app, screen).update(0, acts({ typed: 'abcdefghijklmnopq' }));
  H.eq(screen.name, 'abcdefghijkl');
  H.eq(screen.name.length, G.PilotName.maxLength);
});

H.test('NameEntry_BackspaceDeletesOneCharacter', () => {
  const app = makeApp();
  const screen = nameScreen(app);
  const stack = stackWith(app, screen);
  stack.update(0, acts({ typed: 'Ann' }));
  stack.update(0, acts({ backspace: true }));
  H.eq(screen.name, 'An');
});

H.test('NameEntry_BackspaceOnAPrefillClearsIt', () => {
  const app = makeApp();
  app.settings.lastPilot = 'Ann';
  const screen = nameScreen(app);
  stackWith(app, screen).update(0, acts({ backspace: true }));
  H.eq(screen.name, '');
});

H.theory('NameEntry_EmptyOrSpacesEnterFlashesAndDoesNotStart', [[''], ['   ']], (typed) => {
  const app = makeApp();
  const screen = nameScreen(app);
  const stack = stackWith(app, screen);
  stack.update(0, acts({ typed }));
  stack.update(0, acts({ confirm: true }));
  H.eq([app.log.started, screen.flash > 0], [[], true]);
  H.eq(stack.top, screen);
});

H.test('NameEntry_EnterStartsTheGameWithTheTrimmedNameAndSavesIt', () => {
  const app = makeApp();
  const screen = nameScreen(app);
  stackWith(app, screen).update(0, acts({ typed: '  Ann  ', confirm: true }));
  H.eq(app.log.started, ['Ann']);
  H.eq(app.settings.lastPilot, 'Ann');
  H.eq(JSON.parse(app.fake.data.get(G.KEYS.settings)), { lastPilot: 'Ann' });
});

H.test('NameEntry_EscapePopsWithoutStarting', () => {
  const app = makeApp();
  const stack = stackWith(app, new (S().TitleScreen)(app), nameScreen(app));
  stack.update(0, acts({ back: true }));
  H.eq([stack.size, app.log.started], [1, []]);
});

H.test('NameEntry_DrawsTheCounter', () => {
  const app = makeApp();
  const screen = nameScreen(app);
  stackWith(app, screen).update(0, acts({ typed: 'Ann' }));
  const ctx = fakeCtx();
  screen.draw(ctx, new G.Ui(ctx));
  H.eq(drawnText(ctx).includes('3 / 12'), true);
});

// --- HighScoresScreen ----------------------------------------------------------------------------------------------

H.test('HighScores_AnyKeyReturns', () => {
  const app = makeApp();
  const stack = stackWith(app, new (S().TitleScreen)(app), new (S().HighScoresScreen)(app));
  stack.update(0, acts({ anyKey: true }));
  H.eq(stack.size, 1);
});

H.test('HighScores_NoKeyKeepsItOpen', () => {
  const app = makeApp();
  const stack = stackWith(app, new (S().HighScoresScreen)(app));
  stack.update(0.5, acts());
  H.eq(stack.size, 1);
});

H.test('HighScores_ShowsDashRowsWhenEmpty', () => {
  const app = makeApp();
  const ctx = fakeCtx();
  new (S().HighScoresScreen)(app).draw(ctx, new G.Ui(ctx));
  H.eq(drawnText(ctx).filter((t) => t === '---').length, G.HighScoreTable.SIZE);
});

H.test('HighScores_ShowsTheEntriesAndTheNewTagForTheFreshRow', () => {
  const app = makeApp();
  app.scores.add('Ann', 1500);
  const ctx = fakeCtx();
  new (S().HighScoresScreen)(app, 1).draw(ctx, new G.Ui(ctx));
  const text = drawnText(ctx);
  H.eq(text.includes('Ann'), true);
  H.eq(text.includes('1,500'), true);
  H.eq(text.includes('NEW'), true);
});

// --- HowToPlayScreen -----------------------------------------------------------------------------------------------

H.test('HowToPlay_AnyKeyReturns', () => {
  const app = makeApp();
  const stack = stackWith(app, new (S().TitleScreen)(app), new (S().HowToPlayScreen)(app));
  stack.update(0, acts({ anyKey: true }));
  H.eq(stack.size, 1);
});

H.test('HowToPlay_DrawsEveryEnemyAndTheRules', () => {
  const app = makeApp();
  const ctx = fakeCtx();
  new (S().HowToPlayScreen)(app).draw(ctx, new G.Ui(ctx));
  const text = drawnText(ctx);
  for (const name of ['SMALL ROCK', 'BIG ROCK', 'COMET', 'ALIEN']) H.eq(text.includes(name), true, name);
  H.eq(text.includes(`Level up every ${G.GameConfig.pointsPerLevel} points (max ${G.GameConfig.maxLevel}). Every ${G.GameConfig.extraLifeEveryLevels}th level gives an extra life.`), true);
});

// --- AboutScreen ---------------------------------------------------------------------------------------------------

H.test('About_EnterOpensTheRepoAndStaysOpen', () => {
  const app = makeApp();
  const stack = stackWith(app, new (S().TitleScreen)(app), new (S().AboutScreen)(app));
  stack.update(0, acts({ confirm: true, anyKey: true }));
  H.eq(app.log.opened, ['https://github.com/Druzecode/Guardian']);
  H.eq(stack.size, 2);
});

H.test('About_OtherKeyReturns', () => {
  const app = makeApp();
  const stack = stackWith(app, new (S().TitleScreen)(app), new (S().AboutScreen)(app));
  stack.update(0, acts({ anyKey: true }));
  H.eq([stack.size, app.log.opened], [1, []]);
});

H.test('About_DrawsTheFallbackDiscWhenTheAvatarIsMissing', () => {
  const app = makeApp();
  const ctx = fakeCtx();
  new (S().AboutScreen)(app).draw(ctx, new G.Ui(ctx, {}));
  H.eq(drawnText(ctx).includes('D'), true);
});

H.test('About_DrawsTheVersionFromTheApp', () => {
  const app = makeApp();
  const ctx = fakeCtx();
  new (S().AboutScreen)(app).draw(ctx, new G.Ui(ctx));
  H.eq(drawnText(ctx).includes('VERSION 9.9.9'), true);
});

// --- PauseScreen ---------------------------------------------------------------------------------------------------

// Stack for the pause tests: title, a stand-in game screen, and the pause overlay on top.
function pauseSetup(callbacks) {
  const app = makeApp();
  const game = probe('game');
  const pause = new (S().PauseScreen)(app, callbacks);
  const stack = stackWith(app, probe('title'), game, pause);
  return { app, stack, pause, game };
}

H.test('Pause_IsAnOverlay', () => {
  H.eq(new (S().PauseScreen)(makeApp()).isOverlay, true);
});

H.test('Pause_PauseKeyResumesPopsAndCallsOnResume', () => {
  let resumed = 0;
  const { stack } = pauseSetup({ onResume: () => { resumed++; } });
  stack.update(0, acts({ pause: true }));
  H.eq([stack.size, resumed], [2, 1]);
});

H.test('Pause_ConfirmOnResumeResumes', () => {
  let resumed = 0;
  const { stack } = pauseSetup({ onResume: () => { resumed++; } });
  stack.update(0, acts({ confirm: true }));
  H.eq([stack.size, resumed], [2, 1]);
});

H.test('Pause_DownThenConfirmQuitsToTitleWithoutResuming', () => {
  let quit = 0, resumed = 0;
  const { stack } = pauseSetup({ onResume: () => { resumed++; }, onQuit: () => { quit++; } });
  stack.update(0, acts({ down: true }));
  stack.update(0, acts({ confirm: true }));
  H.eq([stack.size, quit, resumed], [1, 1, 0]);
});

H.test('Pause_TapOnTheQuitRowQuits', () => {
  let quit = 0;
  const { stack } = pauseSetup({ onQuit: () => { quit++; } });
  H.eq(stack.tap(395, 332), true);
  H.eq([stack.size, quit], [1, 1]);
});

H.test('Pause_DrawsOverTheGameWithoutReplacingIt', () => {
  const { stack } = pauseSetup({});
  const ctx = fakeCtx();
  stack.draw(ctx, new G.Ui(ctx));
  const text = drawnText(ctx);
  H.eq(text.includes('game'), true);
  H.eq(text.includes('PAUSED'), true);
});

// --- GameOverScreen ------------------------------------------------------------------------------------------------

const result = (score, over = {}) => ({ pilot: 'Ann', score, level: 2, accuracy: 50, hits: 5, shots: 10, ...over });

H.test('GameOver_RecordsAQualifyingScoreAndSavesIt', () => {
  const app = makeApp();
  const screen = new (S().GameOverScreen)(app, result(1200));
  H.eq(screen.rank, 1);
  H.eq([app.scores.entries[0].name, app.scores.entries[0].score], ['Ann', 1200]);
  H.eq(app.fake.data.has(G.KEYS.scores), true);
});

H.test('GameOver_BelowTheTable_RecordsNothing', () => {
  const app = makeApp();
  for (const score of [500, 400, 300, 200, 100]) app.scores.add('Old', score);
  const before = app.scores.entries;
  const screen = new (S().GameOverScreen)(app, result(50));
  H.eq([screen.rank, app.scores.entries], [0, before]);
});

H.test('GameOver_AnyKeySkipsTheCountUp', () => {
  const app = makeApp();
  const screen = new (S().GameOverScreen)(app, result(1000));
  stackWith(app, screen).update(0.1, acts({ anyKey: true }));
  H.near(screen.time, 0.7, 1e-9);
});

H.test('GameOver_CountUpShowsTheScoreProgressively', () => {
  const app = makeApp();
  const screen = new (S().GameOverScreen)(app, result(1000));
  const ctx = fakeCtx();
  screen.draw(ctx, new G.Ui(ctx));
  H.eq(drawnText(ctx).includes('0'), true);
  const done = fakeCtx();
  screen.time = 0.7;
  screen.draw(done, new G.Ui(done));
  // The count-up is drawn one character at a time (Ui.spaced), so join the drawn text to read the number.
  H.eq(drawnText(done).join('').includes('1,000'), true);
});

H.test('GameOver_QualifyingScoreShowsTheTableAfterAKey', () => {
  const app = makeApp();
  const screen = new (S().GameOverScreen)(app, result(1000));
  const stack = stackWith(app, probe('game'), screen);
  stack.update(0.8, acts());                        // count-up done, no key yet
  H.eq(stack.size, 2);
  stack.update(0, acts({ anyKey: true }));
  H.eq([stack.size, stack.top.constructor.name, stack.top.freshPlace], [3, 'HighScoresScreen', 1]);
});

H.test('GameOver_ButtonsWrapWithLeftAndRight', () => {
  const app = makeApp();
  const screen = new (S().GameOverScreen)(app, result(10));
  const stack = stackWith(app, screen);
  stack.update(1, acts());
  stack.update(0, acts({ left: true }));
  H.eq(screen.button, 2);
  stack.update(0, acts({ right: true }));
  H.eq(screen.button, 0);
});

H.test('GameOver_PlayAgainStartsTheSamePilot', () => {
  const app = makeApp();
  const screen = new (S().GameOverScreen)(app, result(10));
  stackWith(app, screen).update(1, acts({ confirm: true }));
  H.eq(app.log.started, ['Ann']);
});

H.test('GameOver_MenuButtonReturnsToTitle', () => {
  const app = makeApp();
  const screen = new (S().GameOverScreen)(app, result(10));
  const stack = stackWith(app, probe('title'), probe('game'), screen);
  screen.button = 2;
  stack.update(1, acts({ confirm: true }));
  H.eq(stack.size, 1);
});

H.test('GameOver_EscapeReturnsToTitle', () => {
  const app = makeApp();
  const stack = stackWith(app, probe('title'), probe('game'), new (S().GameOverScreen)(app, result(10)));
  stack.update(1, acts({ back: true }));
  H.eq(stack.size, 1);
});

H.test('GameOver_KeysDuringTheCountUpDoNotActOnButtons', () => {
  const app = makeApp();
  const screen = new (S().GameOverScreen)(app, result(10));
  stackWith(app, screen).update(0.1, acts({ confirm: true, anyKey: true }));
  H.eq(app.log.started, []);
});

// --- Every screen draws (smoke) -----------------------------------------------------------------------------------

H.test('AllScreens_DrawWithoutErrorsInEveryState', () => {
  const app = makeApp();
  app.scores.add('Ann', 900);
  const screens = [
    new (S().TitleScreen)(app),
    new (S().HighScoresScreen)(app, 1),
    new (S().HowToPlayScreen)(app),
    new (S().AboutScreen)(app),
    new (S().NameEntryScreen)(app),
    new (S().PauseScreen)(app),
    new (S().GameOverScreen)(app, result(900)),
  ];
  for (const screen of screens) {
    for (const t of [0, 0.5, 3.5]) {
      const ctx = fakeCtx();
      screen.time = t;
      screen.draw(ctx, new G.Ui(ctx));
      H.eq(ctx.calls.length > 0, true, `${screen.constructor.name} at ${t}`);
    }
  }
});
})();
