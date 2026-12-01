namespace Guardian.Core;

/// <summary>
/// Replaces the original's "identify enemy by bitmap dimensions" magic numbers
/// (Rock.cpp:100, Rocks.cpp:66-70).
/// </summary>
public enum EnemyType
{
    SmallRock,
    BigRock,
    Comet,
    Alien,
}

[Flags]
public enum EnemyBehavior
{
    None = 0,

    /// <summary>Replaced by two small rocks drifting diagonally when shot (Rocks::SplitRock).</summary>
    SplitsWhenHit = 1,

    /// <summary>Moves sideways along the top of the screen and never descends (Rock.cpp:110-119, width 98).</summary>
    MovesHorizontally = 2,
}
