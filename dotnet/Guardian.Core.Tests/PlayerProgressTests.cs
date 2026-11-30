namespace Guardian.Core.Tests;

public class PlayerProgressTests
{
    [Fact]
    public void StartsAtLevel1WithThreeLives()
    {
        var p = new PlayerProgress();
        Assert.Equal((0, 1, 3, 0), (p.Score, p.Level, p.Lives, p.Misses));
    }

    [Fact]
    public void Level_IsAHighWaterMark_NoSecondLevelUpAfterScoreDropsAndRecovers()
    {
        var p = new PlayerProgress();
        var up = p.AddScore(1000);                       // level 3: speed-up, no extra life
        Assert.Equal(new LevelUp(3, ExtraLife: false, RockSpeedUp: true), up);

        Assert.Null(p.AddScore(-600));                   // score 400: level stays 3
        Assert.Equal(3, p.Level);
        Assert.Null(p.AddScore(600));                    // back to 1000: no second level-up
        Assert.Equal(3, p.Level);
        Assert.Equal(3, p.Lives);
    }

    [Fact]
    public void ExtraLife_AtLevels4_8_12_OnlyOnce()
    {
        var p = new PlayerProgress();
        p.AddScore(1500);                                // level 4
        Assert.Equal(4, p.Lives);
        p.AddScore(-500); p.AddScore(500);               // drop and recover: nothing
        Assert.Equal(4, p.Lives);
        p.AddScore(2000);                                // 3500 -> level 8
        Assert.Equal(5, p.Lives);
        p.AddScore(2000);                                // 5500 -> level 12
        Assert.Equal((12, 6), (p.Level, p.Lives));
        Assert.Null(p.AddScore(10000));                  // cap
    }

    [Fact]
    public void ThirdMiss_CostsALife_AndResetsTheCounter()
    {
        var p = new PlayerProgress();
        Assert.False(p.RegisterMiss(10));
        Assert.False(p.RegisterMiss(15));
        Assert.True(p.RegisterMiss(30));
        Assert.Equal((2, 0), (p.Lives, p.Misses));
        Assert.Equal(-(10 + 15 + 30) * 2, p.Score);      // each miss costs 2x points; score may go negative
    }

    [Fact]
    public void LosingALife_ResetsMissesFromBeforeTheHit()
    {
        var p = new PlayerProgress();
        p.RegisterMiss(10); p.RegisterMiss(10);
        p.LoseLife();                                    // ship hit
        Assert.Equal(0, p.Misses);
        Assert.False(p.RegisterMiss(10));                // needs 3 more
    }

    [Fact]
    public void GameOver_WhenLivesReachZero()
    {
        var p = new PlayerProgress();
        p.LoseLife(); p.LoseLife();
        Assert.False(p.IsGameOver);
        p.LoseLife();
        Assert.True(p.IsGameOver);
    }
}
