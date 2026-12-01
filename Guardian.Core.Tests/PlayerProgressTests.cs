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
        var ups = p.AddScore(1000);                      // level 3: speed-up, no extra life
        Assert.Equal([new LevelUp(2, false, false), new LevelUp(3, false, true)], ups);

        Assert.Empty(p.AddScore(-600));                  // score 400: level stays 3
        Assert.Equal(3, p.Level);
        Assert.Empty(p.AddScore(600));                   // back to 1000: no second level-up
        Assert.Equal((3, 3), (p.Level, p.Lives));
    }

    [Fact]
    public void MultiLevelJump_AppliesEveryCrossedLevelsEffects()
    {
        var p = new PlayerProgress();
        p.AddScore(1500);                                // level 4 (+1 life)
        Assert.Equal((4, 4), (p.Level, p.Lives));

        var ups = p.AddScore(2000);                      // 3500: crosses 5, 6, 7, 8
        Assert.Equal([5, 6, 7, 8], ups.Select(u => u.NewLevel));
        Assert.Equal([6], ups.Where(u => u.RockSpeedUp).Select(u => u.NewLevel));   // speed-up at 6
        Assert.Equal([8], ups.Where(u => u.ExtraLife).Select(u => u.NewLevel));      // life at 8
        Assert.Equal((8, 5), (p.Level, p.Lives));

        ups = p.AddScore(2000);                          // 5500: crosses 9, 10, 11, 12
        Assert.Equal([9, 12], ups.Where(u => u.RockSpeedUp).Select(u => u.NewLevel));
        Assert.Equal([12], ups.Where(u => u.ExtraLife).Select(u => u.NewLevel));
        Assert.Equal((12, 6), (p.Level, p.Lives));
        Assert.Empty(p.AddScore(10000));                 // cap
    }

    [Fact]
    public void ExtraLife_OnlyOnceAtEachExtraLifeLevel()
    {
        var p = new PlayerProgress();
        p.AddScore(1500);
        p.AddScore(-500); p.AddScore(500);               // drop and recover: nothing
        Assert.Equal(4, p.Lives);
    }

    [Fact]
    public void Misses_CostLifeOnlyWhenTheTickIsResolved()
    {
        var p = new PlayerProgress();
        p.RegisterMiss(10); p.RegisterMiss(15);
        Assert.False(p.ResolveTick(shipHit: false));     // 2 misses
        p.RegisterMiss(30);
        Assert.True(p.ResolveTick(shipHit: false));      // 3rd
        Assert.Equal((2, 0), (p.Lives, p.Misses));
        Assert.Equal(-(10 + 15 + 30) * 2, p.Score);      // 2x points each; score may go negative
    }

    [Fact]
    public void TwoMissesInOneTick_FromTwoPriorMisses_CostOneLifeAndResetToZero()
    {
        var p = new PlayerProgress();
        p.RegisterMiss(10); p.RegisterMiss(10);
        p.ResolveTick(false);
        p.RegisterMiss(10); p.RegisterMiss(10);          // countLost = 4 in the same tick (original)
        Assert.True(p.ResolveTick(false));
        Assert.Equal((2, 0), (p.Lives, p.Misses));       // one life, counter back to 0 (not 1)
    }

    [Fact]
    public void MissPlusShipHitInTheSameTick_CostOneLife()
    {
        var p = new PlayerProgress();
        p.RegisterMiss(10); p.RegisterMiss(10); p.RegisterMiss(10);
        Assert.True(p.ResolveTick(shipHit: true));
        Assert.Equal((2, 0), (p.Lives, p.Misses));
    }

    [Fact]
    public void ShipHit_ResetsMissesFromBeforeTheHit()
    {
        var p = new PlayerProgress();
        p.RegisterMiss(10); p.RegisterMiss(10);
        Assert.True(p.ResolveTick(shipHit: true));
        Assert.Equal(0, p.Misses);
        p.RegisterMiss(10);
        Assert.False(p.ResolveTick(false));              // needs 3 more
    }

    [Fact]
    public void GameOver_WhenLivesReachZero()
    {
        var p = new PlayerProgress();
        p.ResolveTick(true); p.ResolveTick(true);
        Assert.False(p.IsGameOver);
        p.ResolveTick(true);
        Assert.True(p.IsGameOver);
    }
}
