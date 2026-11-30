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
        Assert.Equal((w, h, points, unlock), (d.Width, d.Height, d.Points, d.UnlockLevel));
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
    [InlineData(2, 25, EnemyType.SmallRock)] // alien still locked
    [InlineData(4, 25, EnemyType.Alien)]
    [InlineData(4, 100, EnemyType.Alien)]
    [InlineData(4, 17, EnemyType.Comet)]
    [InlineData(4, 4, EnemyType.BigRock)]
    [InlineData(4, 3, EnemyType.SmallRock)]
    public void Pick_FollowsOriginalRollRules(int level, int roll, EnemyType expected) =>
        Assert.Equal(expected, EnemyCatalog.Pick(level, roll).Type);
}
