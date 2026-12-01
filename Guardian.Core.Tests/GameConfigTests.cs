namespace Guardian.Core.Tests;

public class GameConfigTests
{
    [Theory]
    [InlineData(-50, 1)]
    [InlineData(0, 1)]
    [InlineData(GameConfig.PointsPerLevel - 1, 1)]
    [InlineData(GameConfig.PointsPerLevel, 2)]        // exact multiples count as the higher level (the original bug fix)
    [InlineData(2 * GameConfig.PointsPerLevel - 1, 2)]
    [InlineData(2 * GameConfig.PointsPerLevel, 3)]
    [InlineData(11 * GameConfig.PointsPerLevel, 12)]  // level 12 is reached at 11 steps
    [InlineData(100000, 12)]
    public void LevelForScore_IsScoreOverPointsPerLevelPlusOne_CappedAt12(int score, int expected) =>
        Assert.Equal(expected, GameConfig.LevelForScore(score));

    [Theory]
    [InlineData(1, 3000)]
    [InlineData(2, 2750)]
    [InlineData(11, 500)]
    [InlineData(12, 500)]
    public void SpawnInterval_StepsDownAndFloorsAt500(int level, int expected) =>
        Assert.Equal(expected, GameConfig.SpawnIntervalMs(level));

    [Fact]
    public void SpawnIntervals_AreExactMultiplesOfTheTimerTick()
    {
        for (int level = 1; level <= GameConfig.MaxLevel; level++)
        {
            int ms = GameConfig.SpawnIntervalMs(level);
            Assert.Equal(ms, GameConfig.EffectiveTimerMs(ms));
        }
    }

    [Theory]
    [InlineData(3, false)]
    [InlineData(4, true)]
    [InlineData(8, true)]
    [InlineData(12, true)]
    [InlineData(5, false)]
    public void ExtraLife_OnlyEveryFourthLevel(int level, bool expected) =>
        Assert.Equal(expected, GameConfig.GrantsExtraLife(level));

    // --- Timer rounding rule (pinned): periods round UP to whole 15.625 ms ticks -----------------

    [Fact]
    public void TimerTick_IsTheWindowsDefault() => Assert.Equal(15.625, GameConfig.TimerTickMs);

    [Theory]
    [InlineData(1, 15.625)]
    [InlineData(10, 15.625)]    // MOVE_SHOTS
    [InlineData(15, 15.625)]
    [InlineData(16, 31.25)]     // just over one tick rounds up
    [InlineData(20, 31.25)]     // MOVE_ROCK L1-2
    [InlineData(25, 31.25)]
    [InlineData(30, 31.25)]
    [InlineData(35, 46.875)]    // MOVE_LEFT/RIGHT; MOVE_ROCK L9-11
    [InlineData(40, 46.875)]
    [InlineData(300, 312.5)]    // WAIT_FIRE
    [InlineData(400, 406.25)]   // SHOOT
    [InlineData(250, 250)]      // exact multiple (16 ticks) is unchanged
    [InlineData(3000, 3000)]
    public void EffectiveTimerMs_RoundsUpToWholeTicks(int requested, double expected) =>
        Assert.Equal(expected, GameConfig.EffectiveTimerMs(requested), 6);

    [Fact]
    public void ShotAndShipSpeeds_UseEffectiveTicks()
    {
        Assert.Equal(20, GameConfig.ShotPxPerTick);
        Assert.Equal(15, GameConfig.ShipStepPx);
        Assert.Equal(1280.0, GameConfig.ShotSpeedPxPerSec, 6);   // 20 px / 15.625 ms
        Assert.Equal(320.0, GameConfig.ShipSpeedPxPerSec, 6);    // 15 px / 46.875 ms
    }

    [Theory]
    // level, small/big px/s, comet px/s (original px per tick over the effective period)
    [InlineData(1, 32.0, 64.0)]
    [InlineData(2, 32.0, 64.0)]
    [InlineData(3, 64.0, 96.0)]
    [InlineData(5, 64.0, 96.0)]
    [InlineData(6, 96.0, 128.0)]
    [InlineData(8, 96.0, 128.0)]
    [InlineData(9, 256.0 / 3, 320.0 / 3)]
    [InlineData(11, 256.0 / 3, 320.0 / 3)]
    [InlineData(12, 320.0 / 3, 128.0)]
    public void EnemySpeed_MatchesEffectiveOriginal(int level, double rock, double comet)
    {
        Assert.Equal(rock, GameConfig.EnemySpeedPxPerSec(EnemyCatalog.SmallRock, level), 6);
        Assert.Equal(rock, GameConfig.EnemySpeedPxPerSec(EnemyCatalog.BigRock, level), 6);
        Assert.Equal(comet, GameConfig.EnemySpeedPxPerSec(EnemyCatalog.Comet, level), 6);
        Assert.Equal(comet, GameConfig.EnemySpeedPxPerSec(EnemyCatalog.Alien, level), 6);
    }

    [Theory]
    [InlineData(1, 1, 2, 20, 31.25)]
    [InlineData(3, 2, 3, 25, 31.25)]
    [InlineData(6, 3, 4, 30, 31.25)]
    [InlineData(9, 4, 5, 35, 46.875)]
    [InlineData(12, 5, 6, 40, 46.875)]
    public void RockStepAndTimer_ByLevel(int level, int px, int cometPx, int requestedMs, double effectiveMs)
    {
        Assert.Equal(px, GameConfig.MovePxAtLevel(level));
        Assert.Equal(cometPx, GameConfig.EnemyPxPerTick(EnemyCatalog.Comet, level));
        Assert.Equal(requestedMs, GameConfig.MoveIntervalMsAtLevel(level));
        Assert.Equal(effectiveMs, GameConfig.MoveTickMsAtLevel(level), 6);
    }

    // --- Sizes and anchors ------------------------------------------------------------------------

    [Fact]
    public void ShipAndShotSizes_MatchTheOriginalBlits()
    {
        Assert.Equal((74, 74), (GameConfig.ShipWidth, GameConfig.ShipHeight));   // Player.cpp:60
        Assert.Equal((8, 29), (GameConfig.ShotWidth, GameConfig.ShotHeight));    // Shot.cpp:48
    }

    [Fact]
    public void Playfield_AnchorsAreOriginalCyRelativeOffsets()
    {
        Assert.Equal(510, GameConfig.PlayfieldHeight);
        Assert.Equal(60, GameConfig.PlayfieldTopOffset);
        Assert.Equal(GameConfig.ScreenHeight, GameConfig.PlayfieldTopOffset + GameConfig.PlayfieldHeight);
        Assert.Equal(356, GameConfig.ShipTopY);
        Assert.Equal(430, GameConfig.ShipBandBottomY);
        Assert.Equal(335, GameConfig.ShotStartY);
        Assert.Equal(355, GameConfig.ShotLowerLimitY);
        Assert.Equal(480, GameConfig.MissLineY);
        Assert.Equal(440, GameConfig.CargoTopY);
        // Ship band is exactly the ship height.
        Assert.Equal(GameConfig.ShipHeight, GameConfig.ShipBandBottomY - GameConfig.ShipTopY);
    }

    [Fact]
    public void ShipMovement_StopsAtTheOriginalLimits()
    {
        // Documented for cx = 790: left edge ends at 11, and at 701 on the right (Guardian.cpp:556-563).
        int move = 0;
        while (GameConfig.CanShipMoveLeft(move)) move -= GameConfig.ShipStepPx;
        Assert.Equal(11, GameConfig.ShipLeft(move));

        move = 0;
        while (GameConfig.CanShipMoveRight(move)) move += GameConfig.ShipStepPx;
        Assert.Equal(701, GameConfig.ShipLeft(move));
    }

    [Fact]
    public void ShotSpawn_IsCentredOnTheShip()
    {
        int move = 30;
        // shot centre (x + 4) == ship centre (left + 37)
        Assert.Equal(GameConfig.ShipLeft(move) + 37, GameConfig.ShotX(move) + 4);
    }

    [Fact]
    public void SpawnXRange_UsesTheOriginalMargins()
    {
        Assert.Equal((20, 720), GameConfig.SpawnXRange(50));    // cx - 70
        Assert.Equal((20, 675), GameConfig.SpawnXRange(95));    // cx - 115
        Assert.Equal((20, 730), GameConfig.SpawnXRange(40));    // cx - 60
    }

    [Fact]
    public void FireTimers_AreRoundedUpToTicks_AndRepeatOutlastsCooldown()
    {
        // The original has no concurrent-shot cap; only these two timers limit fire (a simulation test will cover multiple shots).
        Assert.Equal(312.5, GameConfig.ShotCooldownTickMs, 6);
        Assert.Equal(406.25, GameConfig.ShotRepeatTickMs, 6);
        Assert.True(GameConfig.ShotRepeatTickMs > GameConfig.ShotCooldownTickMs);
    }
}
