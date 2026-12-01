namespace Guardian.Core;

/// <summary>
/// Original gameplay constants. Source references are to the C++ files in the repo root.
///
/// The original is TICK-BASED: every object moves a fixed number of pixels each time a Win32 timer
/// fires (e.g. a shot moves 20 px per MOVE_SHOTS tick). Timer periods are requested in ms, but
/// Windows only fires timers on its system tick (~15.625 ms by default), so the *effective* period is
/// the request rounded up to whole ticks. The port reproduces that effective speed:
/// px per tick is kept exactly as in the original, and the period is <see cref="EffectiveTimerMs"/>.
/// Values expressed in px/s are DERIVED from those two numbers, not original constants.
/// </summary>
public static class GameConfig
{
    // --- Timer model ----------------------------------------------------------
    /// <summary>
    /// Windows' default timer resolution (1000/64 ms). The one tunable for "effective" speeds.
    /// (The OS tick can change via timeBeginPeriod, so this is a modelling assumption, not an original constant.)
    /// </summary>
    public const double TimerTickMs = 15.625;

    /// <summary>
    /// Effective period of a Win32 timer requested at <paramref name="requestedMs"/>:
    /// rounded UP to a whole number of <see cref="TimerTickMs"/> ticks (SetTimer behaviour).
    /// </summary>
    public static double EffectiveTimerMs(int requestedMs) =>
        Math.Ceiling(requestedMs / TimerTickMs) * TimerTickMs;

    // --- Playfield ------------------------------------------------------------
    // The original's y thresholds are relative to the runtime client height cy. The outer window is
    // 790x570 (Guardian.cpp:104-105) but with caption, menu and frame the client area is 774x511 on
    // Windows 10/11 at 96 DPI (measured with AdjustWindowRectEx: 16 px wide, 59 px tall non-client).
    // The status bar is a child overlaying the bottom of the client area, so it does not reduce cy.
    // The port uses a 790x570 canvas: world y 0..PlayfieldHeight is drawn at canvas y + PlayfieldTopOffset,
    // leaving the top 60 px for the HUD. The fall distance therefore equals the original's.

    /// <summary>Logical canvas size (letterboxed to the window).</summary>
    public const int ScreenWidth = 790;
    public const int ScreenHeight = 570;

    /// <summary>
    /// World width (cx). DELIBERATE choice: the measured original client width was 774, but the port uses the full
    /// 790 canvas width. Effect: ship limits (right edge 701 instead of ~685), spawn ranges and cargo x differ slightly.
    /// </summary>
    public const int PlayfieldWidth = 790;

    /// <summary>
    /// World height (cy). DELIBERATE choice: the measured original client height was 511; the port uses 510 so the
    /// canvas splits into a round 60 px HUD band plus 510 px field. Every cy-relative anchor is 1 px higher than the
    /// original's (e.g. ship top 356 vs 357); this is immaterial to play and is not to be "corrected".
    /// </summary>
    public const int PlayfieldHeight = 510;

    /// <summary>Canvas y of world y = 0 (HUD band above).</summary>
    public const int PlayfieldTopOffset = ScreenHeight - PlayfieldHeight;

    // cy-relative anchors, evaluated at PlayfieldHeight. World y.
    /// <summary>Ship top, cy-154: Player.cpp:36.</summary>
    public const int ShipTopY = PlayfieldHeight - 154;
    /// <summary>Ship collision band is (cy-154, cy-80): Rocks.cpp:247.</summary>
    public const int ShipBandBottomY = PlayfieldHeight - 80;
    /// <summary>Shot spawn y, cy-175: Shot.cpp:19.</summary>
    public const int ShotStartY = PlayfieldHeight - 175;
    /// <summary>Rocks whose bottom is at or below cy-155 cannot be shot: Rock.cpp:163.</summary>
    public const int ShotLowerLimitY = PlayfieldHeight - 155;
    /// <summary>A rock whose bottom reaches cy-30 is missed: Rock.cpp:93.</summary>
    public const int MissLineY = PlayfieldHeight - 30;
    /// <summary>Cargo ship top, cy-70: Guardian.cpp:235.</summary>
    public const int CargoTopY = PlayfieldHeight - 70;

    // --- Lives / misses -------------------------------------------------------
    /// <summary>Player.cpp:19</summary>
    public const int StartingLives = 3;

    /// <summary>Misses (rocks reaching the bottom) that cost a life: Guardian.cpp:593 (countLost >= 3). Reset on life loss: Guardian.cpp:598.</summary>
    public const int MissesPerLife = 3;

    /// <summary>A missed rock costs 2x its points: Rocks.cpp:72.</summary>
    public const int MissPenaltyMultiplier = 2;

    // --- Levels ---------------------------------------------------------------
    /// <summary>
    /// Points per level: 250 (deliberately changed; the original is 500, Player.cpp:73 "Score / 500 + 1").
    /// Level L is reached at score (L - 1) * PointsPerLevel.
    /// </summary>
    public const int PointsPerLevel = 250;

    /// <summary>Player.cpp:74-75.</summary>
    public const int MaxLevel = 12;

    /// <summary>Every Nth level grants an extra life: Player.cpp:84-85.</summary>
    public const int ExtraLifeEveryLevels = 4;

    /// <summary>Every Nth level rocks move faster: Player.cpp:82-83, Guardian.cpp:265-269.</summary>
    public const int SpeedUpEveryLevels = 3;

    // --- Enemy spawning -------------------------------------------------------
    /// <summary>Guardian.cpp:216 (newSpeed = 3000).</summary>
    public const int InitialSpawnIntervalMs = 3000;

    /// <summary>Reduction per level: Guardian.cpp:263.</summary>
    public const int SpawnIntervalStepMs = 250;

    /// <summary>
    /// Floor: the original only reduces while (newSpeed - 250) > 300 (Guardian.cpp:262),
    /// which bottoms out at 500 ms.
    /// </summary>
    public const int MinSpawnIntervalMs = 500;

    /// <summary>Spawn x is randnum(20, cx - (width + 20)): Rock.cpp:33, :43, :53.</summary>
    public const int SpawnMarginX = 20;

    /// <summary>Alien spawns at fixed x=0, y=10: Rock.cpp:23-24.</summary>
    public const int AlienSpawnX = 0;
    public const int AlienSpawnY = 10;

    /// <summary>Inclusive range for a spawned rock's x1 given its width (Rock.cpp:33).</summary>
    public static (int Min, int Max) SpawnXRange(int width, int cx = PlayfieldWidth) =>
        (SpawnMarginX, cx - (width + SpawnMarginX));

    // --- Rock motion (tick-based) ---------------------------------------------
    /// <summary>Initial MOVE_ROCK timer request: Guardian.cpp:215 (rockSpeed = 20).</summary>
    public const int InitialMoveIntervalMs = 20;

    /// <summary>Request grows by this each speed-up level (Guardian.cpp:268).</summary>
    public const int MoveIntervalStepMs = 5;

    /// <summary>Initial px per MOVE_ROCK tick: Rocks.cpp:17 (speed = 1); +1 per speed-up (Player.cpp:83).</summary>
    public const int InitialMovePx = 1;

    /// <summary>Split halves drift this far in x from the big rock's x1: Rock.cpp:70, :72.</summary>
    public const int SplitHalfOffsetX = 20;

    /// <summary>Split halves' logic height is y1+40 though drawn 45 tall: Rock.cpp:78.</summary>
    public const int SplitHalfHitHeight = 40;

    // --- Shots (tick-based) ---------------------------------------------------
    /// <summary>MOVE_SHOTS timer request: Guardian.cpp:219.</summary>
    public const int ShotTimerMs = 10;

    /// <summary>px per MOVE_SHOTS tick: Shot.cpp:38.</summary>
    public const int ShotPxPerTick = 20;

    /// <summary>Shot is blitted 8x29: Shot.cpp:48. (The bitmap is 8x30; the 30-px band at Shot.cpp:44-45 is only the erase rect.)</summary>
    public const int ShotWidth = 8;
    public const int ShotHeight = 29;

    /// <summary>Shot x = cx/2 + move - 6: Guardian.cpp:636.</summary>
    public const int ShotOffsetX = -6;

    /// <summary>
    /// SHOOT timer: while Space is held, one shot every 400 ms (Guardian.cpp:312). This is a timer, not OS key repeat.
    /// There is NO limit on concurrent shots (Shots.cpp:29-47, Guardian.cpp:316, :575); do not add one.
    /// </summary>
    public const int ShotRepeatIntervalMs = 400;

    /// <summary>WAIT_FIRE: Space keydown is ignored for 300 ms after a shot (cooldown flag `wait`): Guardian.cpp:310, :313, :567-570.</summary>
    public const int ShotCooldownMs = 300;

    // --- Player ship (tick-based) ---------------------------------------------
    /// <summary>Ship is blitted and hit-tested 74x74: Player.cpp:60, Rock.cpp:177, Rocks.cpp:247 (band cy-154..cy-80). The bitmap itself is 75x75.</summary>
    public const int ShipWidth = 74;
    public const int ShipHeight = 74;

    /// <summary>SHIP_MOVE: px per MOVE_LEFT/RIGHT tick: Globals.h:8.</summary>
    public const int ShipStepPx = 15;

    /// <summary>MOVE_LEFT / MOVE_RIGHT timer request: Guardian.cpp:288, :301.</summary>
    public const int ShipTimerMs = 35;

    // --- Ship movement, modern (Precise mode only; Original keeps the constants above) ---

    /// <summary>Precise mode: ship step per tick, 5 px. Finer than the original's 15 px so the motion is smoother.</summary>
    public const int PreciseShipStepPx = 5;

    /// <summary>Precise mode: timer request for one step. Rounds up to <see cref="TimerTickMs"/> (15.625 ms).</summary>
    public const int PreciseShipTimerMs = 15;

    /// <summary>Precise mode base speed: 5 px / 15.625 ms = 320 px/s, the same as the original's 15 px / 46.875 ms.</summary>
    public static double PreciseShipSpeedPxPerSec => PreciseShipStepPx * 1000.0 / EffectiveTimerMs(PreciseShipTimerMs);

    /// <summary>Precise mode: how long a direction must be held before the ship accelerates.</summary>
    public const int ShipAccelDelayMs = 350;

    /// <summary>Precise mode: time over which the speed multiplier ramps linearly from 1.0 to <see cref="ShipAccelMaxMultiplier"/>.</summary>
    public const int ShipAccelRampMs = 450;

    /// <summary>Precise mode: the speed multiplier while a direction is held, after the acceleration ramp.</summary>
    public const double ShipAccelMaxMultiplier = 2.0;

    /// <summary>Precise mode: left edge clamp (the original's reachable limit, Guardian.cpp:556).</summary>
    public const int ShipMinLeft = 11;

    /// <summary>Precise mode: right edge clamp (the original's reachable limit, Guardian.cpp:562).</summary>
    public const int ShipMaxLeft = 701;

    /// <summary>Precise mode: speed multiplier after holding a direction for <paramref name="holdMs"/>. 1.0 until the delay, then linear to the maximum over the ramp.</summary>
    public static double PreciseShipSpeedMultiplier(double holdMs)
    {
        double t = Math.Clamp((holdMs - ShipAccelDelayMs) / ShipAccelRampMs, 0.0, 1.0);
        return 1.0 + (ShipAccelMaxMultiplier - 1.0) * t;
    }

    /// <summary>Precise mode: clamps a sub-pixel ship offset so the left edge stays within <see cref="ShipMinLeft"/>..<see cref="ShipMaxLeft"/>.</summary>
    public static double ClampPreciseShipMove(double move) =>
        Math.Clamp(move, ShipMinLeft - ShipLeft(0), ShipMaxLeft - ShipLeft(0));

    /// <summary>Ship left edge before the move offset: cx/2 - 39: Player.cpp:34.</summary>
    public const int ShipCenterOffsetX = 39;

    public static int ShipLeft(int move, int cx = PlayfieldWidth) => cx / 2 - ShipCenterOffsetX + move;

    /// <summary>Left move allowed only if shipLeft > 15: Guardian.cpp:556.</summary>
    public static bool CanShipMoveLeft(int move, int cx = PlayfieldWidth) => ShipLeft(move, cx) > ShipStepPx;

    /// <summary>Right move allowed only if cx/2 + 39 + move &lt; cx - 15 (note: +39, so shipLeft + 78): Guardian.cpp:562.</summary>
    public static bool CanShipMoveRight(int move, int cx = PlayfieldWidth) =>
        cx / 2 + ShipCenterOffsetX + move < cx - ShipStepPx;

    /// <summary>Shot x for a given ship offset: Guardian.cpp:636.</summary>
    public static int ShotX(int move, int cx = PlayfieldWidth) => cx / 2 + move + ShotOffsetX;

    // --- Effective speeds -----------------------------------------------------
    public static double ShotTickMs => EffectiveTimerMs(ShotTimerMs);
    public static double ShipTickMs => EffectiveTimerMs(ShipTimerMs);

    public static double ShotRepeatTickMs => EffectiveTimerMs(ShotRepeatIntervalMs);
    public static double ShotCooldownTickMs => EffectiveTimerMs(ShotCooldownMs);

    /// <summary>Derived: 20 px / 15.625 ms = 1280 px/s (the nominal 2000 is not reached at the default 15.625 ms tick).</summary>
    public static double ShotSpeedPxPerSec => ShotPxPerTick * 1000.0 / ShotTickMs;

    /// <summary>Derived: 15 px / 46.875 ms = 320 px/s.</summary>
    public static double ShipSpeedPxPerSec => ShipStepPx * 1000.0 / ShipTickMs;

    // --- Derived rules --------------------------------------------------------

    /// <summary>Level for a score: Player.cpp:73-75. Negative or sub-500 scores are level 1. Stateless; see <see cref="PlayerProgress"/> for the high-water-mark behaviour.</summary>
    public static int LevelForScore(int score)
    {
        if (score < PointsPerLevel) return 1;
        return Math.Min(score / PointsPerLevel + 1, MaxLevel);
    }

    /// <summary>True when this level is an extra-life level (Player.cpp:84). Use <see cref="PlayerProgress"/> to award it once.</summary>
    public static bool GrantsExtraLife(int level) => level % ExtraLifeEveryLevels == 0;

    /// <summary>Enemy spawn interval at a level: 3000 ms, -250 per level, floor 500 (Guardian.cpp:262-263). All values are exact multiples of the timer tick, so no rounding applies.</summary>
    public static int SpawnIntervalMs(int level)
    {
        int steps = Math.Max(level, 1) - 1;
        return Math.Max(MinSpawnIntervalMs, InitialSpawnIntervalMs - steps * SpawnIntervalStepMs);
    }

    /// <summary>Number of speed-ups applied by this level (one per level divisible by 3).</summary>
    private static int SpeedUps(int level) => Math.Max(level, 1) / SpeedUpEveryLevels;

    /// <summary>Base px per move tick at a level (Rocks.cpp:17, Player.cpp:83).</summary>
    public static int MovePxAtLevel(int level) => InitialMovePx + SpeedUps(level);

    /// <summary>Requested MOVE_ROCK period at a level (Guardian.cpp:215, 268).</summary>
    public static int MoveIntervalMsAtLevel(int level) => InitialMoveIntervalMs + SpeedUps(level) * MoveIntervalStepMs;

    /// <summary>Effective MOVE_ROCK period at a level (rounded up to whole timer ticks).</summary>
    public static double MoveTickMsAtLevel(int level) => EffectiveTimerMs(MoveIntervalMsAtLevel(level));

    /// <summary>px per MOVE_ROCK tick for an enemy: (GameRocks.speed + rspeed), Rock.cpp:102, :112.</summary>
    public static int EnemyPxPerTick(EnemyDefinition def, int level) => MovePxAtLevel(level) + def.SpeedBonusPx;

    /// <summary>Derived effective speed in px/s (falls vertically, or sideways for horizontal movers).</summary>
    public static double EnemySpeedPxPerSec(EnemyDefinition def, int level) =>
        EnemyPxPerTick(def, level) * 1000.0 / MoveTickMsAtLevel(level);
}
