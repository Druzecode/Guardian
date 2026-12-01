# Guardian .NET port: simulation design

API skeleton: `Guardian.Core/Simulation/` (`GameSimulation`, `Ship`/`Enemy`/`Shot`, `GameEvent` records, `IRandomSource`, `IHighScoreTable`). Rules reference: `docs/gameplay-reference.md`. Constants: `GameConfig`.

## Timing

The original has independent Win32 timers, each moving objects a fixed pixels per tick. Windows rounds periods up to its 15.625 ms tick, so the port keeps the original **px per tick** and fires each timer at `GameConfig.EffectiveTimerMs(requested)`. `GameSimulation.Update(dt, input)` keeps one accumulator per timer (ship step, shot move, rock move, spawn, fire repeat, fire cooldown) and runs every timer that is due, so results depend only on total time, not on the caller's frame rate. The renderer interpolates nothing; it draws integer positions. `Update` returns that call's `GameEvent`s.

## Field size

The canvas is 790×570. The world is 790×510, drawn 60 px down (HUD band above). This is deliberate: the original's measured client area was 774×511 (Windows 10/11, 96 DPI), so the port is 16 px wider and 1 px shorter. Anchors are the original's `cy`-relative offsets applied to 510; see `GameConfig`. Level-ups apply every level crossed by a score jump (`PlayerProgress.AddScore` returns one `LevelUp` per level).

## Order within one update, when several timers fire

Ship respawn and invulnerability countdowns run first (step 0), so a hit raised later in the update is not counted down by that update's own `dt`. Then, each timer fires as many times as due:
1. Ship step (left/right from `input`; stops at the clamp limits).
2. Fire: if `Fire` is held and the cooldown/repeat allow, spawn a shot (`ShotFired`). Multiple shots are allowed.
3. Shot move (20 px, remove at the top), then shot hit-test. Original mode keeps "one scoring shot per tick".
4. Rock move, then missed/off-side removal (each miss is counted and penalised), then ship collision, then ONE life check per rock-move tick: if the ship was hit or 3+ misses accumulated, exactly one life is lost and the miss counter resets to 0 (`PlayerProgress.ResolveTick`, `Guardian.cpp:593-598`). Two misses plus a ship hit in one tick cost one life.
5. Spawn (roll, then x).
`AddScore` level-ups are applied immediately and raise `LevelReached`/`ExtraLife`/`RockSpeedUp`; the spawn and rock-move periods change for the next firing. The original's "re-arm resets the timer phase" is dropped.

## Preserved from the original
Enemy table and roll rules; point values; miss penalty 2x; 3 misses = a life (counter resets on any life loss); level capped at 12 as a high-water mark; extra life at levels 4, 8, 12; spawn interval 3000 down to 500; rock speed steps; ship step 15 px and clamps; shot 20 px/tick, cooldown 300 ms, repeat 400 ms; split into two halves drifting diagonally; negative scores allowed; game over after the last life.

## Deliberately changed
- **Level every 250 points (original 500, `Player.cpp:73`)**, so levels come twice as fast. Level L is reached at `(L-1) * 250`; the cap of 12 and the high-water mark are unchanged.
- **Pause freezes everything**, including shots, ship movement and invulnerability (original: shots and the ship kept moving).
- **Enemies that leave the side are removed** (`EnemyLeftField`, no penalty). Aliens move left to right only, and leave on the right.
- **Ship hit does not block.** The ship is hidden for 1.2 s then respawns invulnerable for 1.5 s; the game keeps running. All enemies are cleared at the hit, as in the original (`Guardian.cpp:599`); collisions and misses are ignored while the ship is dead or invulnerable.
- **Game over stops the simulation** (`GameOver` event) until `NewGame()`; the original restarted at once. Accuracy resets with `NewGame`.
- **Hit-testing mode** (`GameOptions.Collision`, one flag): `Original` uses `OriginalCollision` (coarse, one-sided shot test, one hit per tick). `PreciseAabb` (default) uses rectangle overlap of the real hitboxes, sprite size minus `EnemyDefinition.Inset` (zero for now), allows several hits per tick, and still uses the 40 px split-half height.
- High scores: JSON, created if missing, safe on short or corrupt files, one-time `scores.xml` import.

## Ship movement (modern)

Precise mode only; `CollisionMode.Original` keeps the original 15 px / 46.875 ms steps with no acceleration.
- **Base speed:** 5 px per 15.625 ms tick (`GameConfig.PreciseShipStepPx`, `PreciseShipTimerMs`), so 320 px/s, the original's speed in finer steps.
- **Press:** a new direction moves one step (5 px) at once. The hold timer starts on the next update.
- **Acceleration:** after the direction is held for `ShipAccelDelayMs` (350), the speed multiplier ramps linearly from 1.0 to `ShipAccelMaxMultiplier` (2.0) over `ShipAccelRampMs` (450), then stays at 2.0.
- **Reset:** the multiplier and hold timer reset when the key is released, the direction changes, the ship dies or respawns. Pause freezes the hold timer.
- **Integration:** the position is a sub-pixel `double` (speed x dt per update) clamped to 11..701 for the left edge. `Ship.Move` is that value rounded, for drawing, collision and shot position.

## Edge behaviour (pinned by tests)
- **Big rock hit:** raises both `EnemyDestroyed` (15 points) and `RockSplit` from the same hit.
- **Two shots in flight:** with the original timings this cannot happen. A shot lives about 281 ms (18 ticks of 15.625 ms); the next shot comes 312.5 ms or more after the last (cooldown 312.5 ms, repeat 406.25 ms). `FireCadenceTests` documents it. "Several shots scoring in one tick" (Precise) and "one scoring shot per tick" (Original) therefore only matter if the timings change.
- **Zero-length updates:** `Update(TimeSpan.Zero, …)` returns at once, without reading `input`. A key press delivered with dt = 0 is lost. Callers must pass a real dt.
- **Respawn delay:** the 1.2 s starts at the hit update's end (see step 0 above). Invulnerability (1.5 s) starts when the ship respawns.
- **Ship position on respawn:** a hit resets `Ship.Move` to 0, the original's re-centre (`Guardian.cpp:597`).
- **Timer phase after a level-up:** the level-up does not reset the spawn or rock accumulators. The new period applies from the time already accumulated, not from the level-up.
- **Test hooks:** `GameSimulation.AddEnemyForTest` and `AddScoreForTest` are `internal`, visible to `Guardian.Core.Tests` through `InternalsVisibleTo`. They add an enemy at a position with no roll, and score through the simulation so level-up events fire.
