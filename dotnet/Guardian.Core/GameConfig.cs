namespace Guardian.Core;

/// <summary>
/// Original gameplay constants. Source references are to the C++ files in the repo root.
/// All speeds are expressed in px/second so the port can run on a delta-time loop.
/// Note: the original used Win32 timers, which fire no finer than ~15.6 ms, so real-world
/// speeds were somewhat slower than the nominal values derived here.
/// </summary>
public static class GameConfig
{
    // --- Screen ---------------------------------------------------------------
    // Guardian.cpp:104-105 (outer window size; the original client area was smaller).
    public const int ScreenWidth = 790;
    public const int ScreenHeight = 570;

    // --- Lives / misses -------------------------------------------------------
    /// <summary>Player.cpp:19</summary>
    public const int StartingLives = 3;

    /// <summary>Misses (rocks reaching the bottom) that cost a life: Guardian.cpp:593 (countLost >= 3).</summary>
    public const int MissesPerLife = 3;

    /// <summary>A missed rock costs 2x its points: Rocks.cpp:72.</summary>
    public const int MissPenaltyMultiplier = 2;

    // --- Levels ---------------------------------------------------------------
    /// <summary>Player.cpp:73 (Score / 500 + 1).</summary>
    public const int PointsPerLevel = 500;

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

    // --- Falling speed --------------------------------------------------------
    /// <summary>Initial MOVE_ROCK timer interval: Guardian.cpp:215 (rockSpeed = 20).</summary>
    public const int InitialMoveIntervalMs = 20;

    /// <summary>Interval grows by this each speed-up level (Guardian.cpp:268), while the px step grows by 1 (Player.cpp:83).</summary>
    public const int MoveIntervalStepMs = 5;

    /// <summary>Initial px moved per MOVE_ROCK tick: Rocks.cpp:17 (speed = 1).</summary>
    public const int InitialMovePx = 1;

    // --- Shots ----------------------------------------------------------------
    /// <summary>Shot sprite 8x30: design-discovery.md (shot bitmap).</summary>
    public const int ShotWidth = 8;
    public const int ShotHeight = 30;

    /// <summary>20 px per MOVE_SHOTS tick (Shot.cpp:38) every 10 ms (Guardian.cpp:219) = 2000 px/s.</summary>
    public const float ShotSpeedPxPerSec = 20f / 0.010f;

    /// <summary>Auto-repeat while Space is held: Guardian.cpp:312. (WAIT_FIRE, 300 ms, Guardian.cpp:313, is the key-repeat guard.)</summary>
    public const int ShotRepeatIntervalMs = 400;

    // --- Player ship ----------------------------------------------------------
    /// <summary>Ship sprite is 75x75 (Rock::HitShip uses shipx + 74, Rock.cpp:177).</summary>
    public const int ShipWidth = 75;
    public const int ShipHeight = 75;

    /// <summary>SHIP_MOVE 15 px (Globals.h:8) every 35 ms (Guardian.cpp:288) = ~428.6 px/s.</summary>
    public const float ShipSpeedPxPerSec = 15f / 0.035f;

    // --- Derived rules --------------------------------------------------------

    /// <summary>Level for a score: Player.cpp:73-75. Negative or sub-500 scores are level 1.</summary>
    public static int LevelForScore(int score)
    {
        if (score < PointsPerLevel) return 1;
        return Math.Min(score / PointsPerLevel + 1, MaxLevel);
    }

    /// <summary>True when reaching this level grants an extra life (Player.cpp:84).</summary>
    public static bool GrantsExtraLife(int level) => level % ExtraLifeEveryLevels == 0;

    /// <summary>Enemy spawn interval at a level: 3000 ms, -250 per level, floor 500 (Guardian.cpp:262-263).</summary>
    public static int SpawnIntervalMs(int level)
    {
        int steps = Math.Max(level, 1) - 1;
        return Math.Max(MinSpawnIntervalMs, InitialSpawnIntervalMs - steps * SpawnIntervalStepMs);
    }

    /// <summary>Number of speed-ups applied by this level (one per level divisible by 3).</summary>
    private static int SpeedUps(int level) => Math.Max(level, 1) / SpeedUpEveryLevels;

    /// <summary>Base px moved per move tick at a level (Rocks.cpp:17, Player.cpp:83).</summary>
    public static int MovePxAtLevel(int level) => InitialMovePx + SpeedUps(level);

    /// <summary>Move tick interval at a level (Guardian.cpp:215, 268).</summary>
    public static int MoveIntervalMsAtLevel(int level) => InitialMoveIntervalMs + SpeedUps(level) * MoveIntervalStepMs;

    /// <summary>
    /// Speed in px/s for an enemy at a level. Original: (GameRocks.speed + rspeed) px per tick
    /// (Rock.cpp:102,112), ticks every MoveIntervalMsAtLevel. Falls vertically, or sideways for
    /// <see cref="EnemyBehavior.MovesHorizontally"/> enemies.
    /// </summary>
    public static float EnemySpeedPxPerSec(EnemyDefinition def, int level) =>
        (MovePxAtLevel(level) + def.SpeedBonusPx) * 1000f / MoveIntervalMsAtLevel(level);
}
