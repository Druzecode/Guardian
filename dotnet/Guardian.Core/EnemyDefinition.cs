namespace Guardian.Core;

/// <summary>
/// Static data for one enemy type. Values from the Rock constructor, Rock.cpp:13-61.
/// </summary>
/// <param name="SpeedBonusPx">Extra px per move tick on top of the level speed (the original's <c>rspeed</c>).</param>
public sealed record EnemyDefinition(
    EnemyType Type,
    int Width,
    int Height,
    int Points,
    int UnlockLevel,
    int SpeedBonusPx,
    EnemyBehavior Behavior)
{
    public bool SplitsWhenHit => (Behavior & EnemyBehavior.SplitsWhenHit) != 0;
    public bool MovesHorizontally => (Behavior & EnemyBehavior.MovesHorizontally) != 0;
}

public static class EnemyCatalog
{
    // Rock.cpp:46-55
    public static readonly EnemyDefinition SmallRock =
        new(EnemyType.SmallRock, 50, 45, 10, 1, 0, EnemyBehavior.None);

    // Rock.cpp:36-45; splits per Rocks::SplitRock
    public static readonly EnemyDefinition BigRock =
        new(EnemyType.BigRock, 95, 45, 15, 1, 0, EnemyBehavior.SplitsWhenHit);

    // Rock.cpp:26-35 (width 40, height 90)
    public static readonly EnemyDefinition Comet =
        new(EnemyType.Comet, 40, 90, 30, 2, 1, EnemyBehavior.None);

    // Rock.cpp:16-25; starts at x=0,y=10 and moves right
    public static readonly EnemyDefinition Alien =
        new(EnemyType.Alien, 98, 45, 25, 4, 1, EnemyBehavior.MovesHorizontally);

    public static IReadOnlyList<EnemyDefinition> All { get; } = [SmallRock, BigRock, Comet, Alien];

    public static EnemyDefinition Get(EnemyType type) => type switch
    {
        EnemyType.SmallRock => SmallRock,
        EnemyType.BigRock => BigRock,
        EnemyType.Comet => Comet,
        EnemyType.Alien => Alien,
        _ => throw new ArgumentOutOfRangeException(nameof(type)),
    };

    /// <summary>
    /// Picks the enemy for a 1..100 roll, replicating Rock.cpp:15-55: alien if level >= 4 and roll % 25 == 0,
    /// else comet if level >= 2 and roll % 17 == 0, else big rock if roll is even, else small rock.
    /// </summary>
    public static EnemyDefinition Pick(int level, int roll)
    {
        if (level >= Alien.UnlockLevel && roll % 25 == 0) return Alien;
        if (level >= Comet.UnlockLevel && roll % 17 == 0) return Comet;
        if (roll % 2 == 0) return BigRock;
        return SmallRock;
    }
}
