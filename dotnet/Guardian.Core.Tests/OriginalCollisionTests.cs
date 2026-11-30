namespace Guardian.Core.Tests;

public class OriginalCollisionTests
{
    private static readonly EnemyDefinition Small = EnemyCatalog.SmallRock;

    [Fact]
    public void Shot_HitsWhenEitherEdgeIsStrictlyInsideRockX_AndTopYIsWithinWindow()
    {
        // rock x 100..150, y 100..145
        Assert.True(OriginalCollision.ShotHitsRock(120, 100, 100, 100, 50, 45));
        Assert.True(OriginalCollision.ShotHitsRock(93, 100, 100, 100, 50, 45));    // right edge (101) inside
        Assert.False(OriginalCollision.ShotHitsRock(92, 100, 100, 100, 50, 45));   // right edge 100 not strictly inside
        Assert.False(OriginalCollision.ShotHitsRock(150, 100, 100, 100, 50, 45));  // left edge 150 not strictly inside
    }

    [Fact]
    public void Shot_VerticalWindowIsY1Minus20ToY2Inclusive()
    {
        Assert.True(OriginalCollision.ShotHitsRock(120, 80, 100, 100, 50, 45));    // y1-20
        Assert.False(OriginalCollision.ShotHitsRock(120, 79, 100, 100, 50, 45));
        Assert.True(OriginalCollision.ShotHitsRock(120, 145, 100, 100, 50, 45));   // y2
        Assert.False(OriginalCollision.ShotHitsRock(120, 146, 100, 100, 50, 45));
    }

    [Fact]
    public void Shot_CannotHitRocksWhoseBottomIsAtOrBelowCyMinus155()
    {
        // y2 = y1 + 45; limit is y2 < 355
        Assert.True(OriginalCollision.ShotHitsRock(120, 300, 100, 309, 50, 45));   // y2 = 354
        Assert.False(OriginalCollision.ShotHitsRock(120, 300, 100, 310, 50, 45));  // y2 = 355
    }

    [Fact]
    public void SplitHalf_UsesHitHeight40()
    {
        // y1 = 315: big/small y2 = 360 (not shootable) but a half's y2 = 355 is also not; y1 = 314 -> half 354 ok, small 359 no.
        var half = EnemyCatalog.SplitHalf;
        Assert.True(OriginalCollision.ShotHitsRock(120, 300, 100, 314, half.Width, half.HitHeight));
        Assert.False(OriginalCollision.ShotHitsRock(120, 300, 100, 314, Small.Width, Small.HitHeight));
    }

    [Fact]
    public void RockHitsShip_RequiresShipBandAndStrictXOverlap()
    {
        int shipLeft = 356;   // 74 wide: x 356..430
        // band: y2 > 356 and y1 < 430
        Assert.True(OriginalCollision.RockHitsShip(380, 320, 50, 45, shipLeft));      // y2 = 365
        Assert.False(OriginalCollision.RockHitsShip(380, 311, 50, 45, shipLeft));     // y2 = 356, not >
        Assert.False(OriginalCollision.RockHitsShip(380, 430, 50, 45, shipLeft));     // y1 = 430, not <
        Assert.False(OriginalCollision.RockHitsShip(306, 380, 50, 45, shipLeft));     // x2 = 356, not >
        Assert.False(OriginalCollision.RockHitsShip(430, 380, 50, 45, shipLeft));     // x1 = 430, not <
        Assert.True(OriginalCollision.RockHitsShip(429, 380, 50, 45, shipLeft));
    }

    [Fact]
    public void Aliens_NeverEnterTheShipBandOrMissLine()
    {
        var a = EnemyCatalog.Alien;
        Assert.False(OriginalCollision.RockHitsShip(356, GameConfig.AlienSpawnY, a.Width, a.HitHeight, 356));
        Assert.False(OriginalCollision.IsMissed(GameConfig.AlienSpawnY, a.HitHeight));
    }

    [Fact]
    public void Miss_WhenBottomReachesCyMinus30()
    {
        Assert.False(OriginalCollision.IsMissed(434, 45));   // y2 = 479
        Assert.True(OriginalCollision.IsMissed(435, 45));    // y2 = 480
    }
}
