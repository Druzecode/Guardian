namespace Guardian.Core.Tests;

public class EnemyCatalogTests
{
    [Theory]
    [InlineData(EnemyType.SmallRock, 50, 45, 10, 1)]
    [InlineData(EnemyType.BigRock, 95, 45, 15, 1)]
    [InlineData(EnemyType.Comet, 40, 90, 30, 2)]
    [InlineData(EnemyType.Alien, 98, 45, 25, 4)]
    public void Definitions_MatchOriginalValues(EnemyType type, int w, int h, int points, int unlock)
    {
        var d = EnemyCatalog.Get(type);
        Assert.Equal((w, h, h, points, unlock), (d.Width, d.Height, d.HitHeight, d.Points, d.UnlockLevel));
    }

    [Fact]
    public void SplitHalf_IsASmallRockWithHitHeight40()
    {
        var h = EnemyCatalog.SplitHalf;
        Assert.Equal((50, 45, 40, 10), (h.Width, h.Height, h.HitHeight, h.Points));   // Rock.cpp:63-81
        Assert.DoesNotContain(h, EnemyCatalog.All);                                   // never rolled
    }

    [Fact]
    public void EveryEnemyTypeHasADefinition() =>
        Assert.Equal(Enum.GetValues<EnemyType>().Length, EnemyCatalog.All.Select(d => d.Type).Distinct().Count());

    [Fact]
    public void Behaviors_AreAssignedToTheRightEnemies()
    {
        Assert.True(EnemyCatalog.BigRock.SplitsWhenHit);
        Assert.True(EnemyCatalog.Alien.MovesHorizontally);
        Assert.False(EnemyCatalog.Comet.SplitsWhenHit || EnemyCatalog.Comet.MovesHorizontally);
    }

    [Theory]
    [InlineData(1, 50, EnemyType.BigRock)]   // alien locked at level 1; 50 is even
    [InlineData(1, 25, EnemyType.SmallRock)]
    [InlineData(1, 17, EnemyType.SmallRock)]
    [InlineData(2, 17, EnemyType.Comet)]
    [InlineData(2, 34, EnemyType.Comet)]     // comet beats big on an even roll
    [InlineData(2, 68, EnemyType.Comet)]
    [InlineData(2, 25, EnemyType.SmallRock)] // alien still locked
    [InlineData(2, 50, EnemyType.BigRock)]
    [InlineData(4, 25, EnemyType.Alien)]
    [InlineData(4, 50, EnemyType.Alien)]     // alien beats big
    [InlineData(4, 100, EnemyType.Alien)]
    [InlineData(4, 34, EnemyType.Comet)]
    [InlineData(4, 17, EnemyType.Comet)]
    [InlineData(4, 4, EnemyType.BigRock)]
    [InlineData(4, 3, EnemyType.SmallRock)]
    [InlineData(4, 101, EnemyType.SmallRock)] // randnum(1,100) can return 101 (RANDOM.CPP:16-19)
    public void Pick_FollowsOriginalRollRules(int level, int roll, EnemyType expected) =>
        Assert.Equal(expected, EnemyCatalog.Pick(level, roll).Type);

    [Theory]
    // level, small, big, comet, alien (per 100 rolls, gameplay-reference section 4.2)
    [InlineData(1, 50, 50, 0, 0)]
    [InlineData(2, 47, 48, 5, 0)]
    [InlineData(3, 47, 48, 5, 0)]
    [InlineData(4, 45, 46, 5, 4)]
    [InlineData(12, 45, 46, 5, 4)]
    public void Pick_DistributionOverRolls1To100(int level, int small, int big, int comet, int alien)
    {
        var counts = Enumerable.Range(1, 100).GroupBy(r => EnemyCatalog.Pick(level, r).Type)
            .ToDictionary(g => g.Key, g => g.Count());
        int Get(EnemyType t) => counts.GetValueOrDefault(t);
        Assert.Equal((small, big, comet, alien),
            (Get(EnemyType.SmallRock), Get(EnemyType.BigRock), Get(EnemyType.Comet), Get(EnemyType.Alien)));
    }
}
