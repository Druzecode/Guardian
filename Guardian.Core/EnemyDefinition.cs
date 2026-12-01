namespace Guardian.Core;

/// <summary>
/// Static data for one enemy type. Values from the Rock constructor, Rock.cpp:13-61.
/// </summary>
/// <param name="Width">Sprite and hit width.</param>
/// <param name="Height">Sprite (draw) height.</param>
/// <param name="HitHeight">Height used for logic (y2 = y1 + HitHeight). Equals Height except for split halves (Rock.cpp:78).</param>
/// <param name="SpeedBonusPx">Extra px per move tick on top of the level speed (the original's <c>rspeed</c>).</param>
public sealed record EnemyDefinition(
    EnemyType Type,
    int Width,
    int Height,
    int HitHeight,
    int Points,
    int UnlockLevel,
    int SpeedBonusPx,
    EnemyBehavior Behavior,
    HitInset Inset = default)
{
    /// <summary>Precise-mode hitbox size: sprite size minus <see cref="Inset"/>. Default inset is zero (full rectangle); tune after playtesting.</summary>
    public int PreciseWidth => Width - Inset.Left - Inset.Right;
    public int PreciseHeight => HitHeight - Inset.Top - Inset.Bottom;

    public bool SplitsWhenHit => (Behavior & EnemyBehavior.SplitsWhenHit) != 0;
    public bool MovesHorizontally => (Behavior & EnemyBehavior.MovesHorizontally) != 0;
}

public static class EnemyCatalog
{
    // Rock.cpp:46-55
    public static readonly EnemyDefinition SmallRock =
        new(EnemyType.SmallRock, 50, 45, 45, 10, 1, 0, EnemyBehavior.None);

    // Rock.cpp:36-45; splits per Rocks::SplitRock (Rocks.cpp:171-209)
    public static readonly EnemyDefinition BigRock =
        new(EnemyType.BigRock, 95, 45, 45, 15, 1, 0, EnemyBehavior.SplitsWhenHit);

    // Rock.cpp:26-35 (width 40, height 90)
    public static readonly EnemyDefinition Comet =
        new(EnemyType.Comet, 40, 90, 90, 30, 2, 1, EnemyBehavior.None);

    // Rock.cpp:16-25; starts at x=0,y=10 and moves right
    public static readonly EnemyDefinition Alien =
        new(EnemyType.Alien, 98, 45, 45, 25, 4, 1, EnemyBehavior.MovesHorizontally);

    /// <summary>
    /// A half produced by splitting a big rock (Rock.cpp:63-81): the small-rock sprite, 10 points, but logic height 40 (Rock.cpp:78).
    /// Not an <see cref="EnemyType"/>: it is never rolled by <see cref="Pick"/>. Uses <see cref="EnemyType.SmallRock"/> for art.
    /// </summary>
    public static readonly EnemyDefinition SplitHalf =
        new(EnemyType.SmallRock, 50, 45, GameConfig.SplitHalfHitHeight, 10, 1, 0, EnemyBehavior.None);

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
    /// Picks the enemy for a roll, replicating Rock.cpp:15-55: alien if level >= 4 and roll % 25 == 0,
    /// else comet if level >= 2 and roll % 17 == 0, else big rock if roll is even, else small rock.
    /// Domain: the original randnum(1,100) can actually return 101 (RANDOM.CPP:16-19, ~1/32768); 101 is a small rock.
    /// </summary>
    public static EnemyDefinition Pick(int level, int roll)
    {
        if (level >= Alien.UnlockLevel && roll % 25 == 0) return Alien;
        if (level >= Comet.UnlockLevel && roll % 17 == 0) return Comet;
        if (roll % 2 == 0) return BigRock;
        return SmallRock;
    }
}
