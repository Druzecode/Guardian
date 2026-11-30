namespace Guardian.Core.Tests;

public class GameConfigTests
{
    [Theory]
    [InlineData(-50, 1)]
    [InlineData(0, 1)]
    [InlineData(499, 1)]
    [InlineData(500, 2)]   // exact multiples count as the higher level (the original bug fix)
    [InlineData(999, 2)]
    [InlineData(1000, 3)]
    [InlineData(5500, 12)]
    [InlineData(100000, 12)]
    public void LevelForScore_IsScoreOver500PlusOne_CappedAt12(int score, int expected) =>
        Assert.Equal(expected, GameConfig.LevelForScore(score));

    [Theory]
    [InlineData(1, 3000)]
    [InlineData(2, 2750)]
    [InlineData(11, 500)]
    [InlineData(12, 500)]
    public void SpawnInterval_StepsDownAndFloorsAt500(int level, int expected) =>
        Assert.Equal(expected, GameConfig.SpawnIntervalMs(level));

    [Theory]
    [InlineData(3, false)]
    [InlineData(4, true)]
    [InlineData(8, true)]
    [InlineData(12, true)]
    [InlineData(5, false)]
    public void ExtraLife_OnlyEveryFourthLevel(int level, bool expected) =>
        Assert.Equal(expected, GameConfig.GrantsExtraLife(level));

    [Fact]
    public void ShotAndShipSpeeds_ConvertToPxPerSecond()
    {
        Assert.Equal(2000f, GameConfig.ShotSpeedPxPerSec, 1);
        Assert.Equal(428.57f, GameConfig.ShipSpeedPxPerSec, 1);
    }

    [Fact]
    public void RockSpeed_IncreasesEveryThirdLevel()
    {
        // level 1-2: 1px / 20ms = 50 px/s; level 3: 2px / 25ms = 80 px/s
        Assert.Equal(50f, GameConfig.EnemySpeedPxPerSec(EnemyCatalog.SmallRock, 1), 3);
        Assert.Equal(80f, GameConfig.EnemySpeedPxPerSec(EnemyCatalog.SmallRock, 3), 3);
        Assert.Equal(100f, GameConfig.EnemySpeedPxPerSec(EnemyCatalog.Comet, 1), 3); // rspeed bonus
    }
}
