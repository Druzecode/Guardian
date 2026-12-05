(function () {
'use strict';
// Usage: node web/tests/run.js   (exits 1 if any test fails)
// The same files are loaded by index.html with classic <script> tags, in the same order.
const path = require('path');

const core = [
  'mathutil.js',
  'GameConfig.js',
  'EnemyCatalog.js',
  'OriginalCollision.js',
  'PlayerProgress.js',
  'Entities.js',
  'GameEvents.js',
  'GameSimulation.js',
  'HighScores.js',
  'Storage.js',
  'EffectsConfig.js',
  'ParticleSystem.js',
  'ScreenShake.js',
];
const tests = [
  'fakes.js',
  'MathUtilTests.js',
  'GameConfigTests.js',
  'EnemyCatalogTests.js',
  'OriginalCollisionTests.js',
  'PlayerProgressTests.js',
  'HighScoreTableTests.js',
  'StorageTests.js',
  'SimulationKit.js',
  'ShipMovementTests.js',
  'ShotAndCollisionTests.js',
  'SpawnAndMovementTests.js',
  'EventsAndInvulnerabilityTests.js',
  'GameFlowTests.js',
  'InputTests.js',
  'EffectsLoaderTests.js',
  'EffectsTests.js',
  'ParticleSystemTests.js',
  'ScreensTests.js',
  'LayoutTests.js',
  'TouchTests.js',
  'NameInputTests.js',
];

require(path.join(__dirname, 'harness.js'));                       // attaches G.harness
for (const f of core) require(path.join(__dirname, '..', 'core', f));
for (const f of ['Input.js']) require(path.join(__dirname, '..', 'platform', f));
for (const f of ['render.js', 'ui.js', 'screens/ScreenStack.js', 'screens/TitleScreen.js', 'screens/NameEntryScreen.js',
  'screens/HighScoresScreen.js', 'screens/HowToPlayScreen.js', 'screens/AboutScreen.js', 'screens/ToggleRows.js', 'screens/PauseScreen.js',
  'screens/GameOverScreen.js', 'screens/SettingsScreen.js', 'screens/ControlsOverlayScreen.js', 'layout.js', 'touch.js',
  'nameInput.js']) require(path.join(__dirname, '..', 'src', f));
for (const f of tests) require(path.join(__dirname, f));

const { failed } = globalThis.Guardian.harness.run();
process.exitCode = failed === 0 ? 0 : 1;
})();
