namespace Guardian.Core;

/// <summary>Which side of a split big rock an enemy is (they drift diagonally, Rock.cpp:121-142).</summary>
public enum SplitSide { None, Left, Right }

/// <summary>Insets (px, shrinking inward) applied to a sprite rectangle to get its precise hitbox. All zero = full rectangle.</summary>
public readonly record struct HitInset(int Left, int Top, int Right, int Bottom);

/// <summary>Player ship. World coordinates (see <see cref="GameConfig.PlayfieldHeight"/>); integer pixels, as in the original.</summary>
public sealed class Ship
{
    /// <summary>Offset from centre (original <c>move</c>). Original mode: a multiple of <see cref="GameConfig.ShipStepPx"/>. Precise mode: the sub-pixel position rounded.</summary>
    public int Move { get; internal set; }

    /// <summary>Left edge: <see cref="GameConfig.ShipLeft"/>.</summary>
    public int Left => GameConfig.ShipLeft(Move);

    public int Top => GameConfig.ShipTopY;

    /// <summary>False while destroyed and waiting to respawn (not drawn, not collidable).</summary>
    public bool IsAlive { get; internal set; } = true;

    /// <summary>Seconds until respawn while not alive.</summary>
    public double RespawnRemaining { get; internal set; }

    /// <summary>Seconds of invulnerability left after a respawn. Collisions are ignored while &gt; 0; renderer blinks the ship.</summary>
    public double InvulnerableRemaining { get; internal set; }

    public bool IsInvulnerable => InvulnerableRemaining > 0;
}

/// <summary>A falling rock, comet, split half or alien.</summary>
public sealed class Enemy
{
    public int Id { get; init; }

    /// <summary>Static data; split halves use <see cref="EnemyCatalog.SplitHalf"/>.</summary>
    public required EnemyDefinition Definition { get; init; }

    public SplitSide Split { get; init; }

    /// <summary>Top-left, world coordinates.</summary>
    public int X { get; internal set; }
    public int Y { get; internal set; }

    public int Width => Definition.Width;
    public int HitHeight => Definition.HitHeight;
}

/// <summary>A player shot. Top-left position; drawn 8x29 (<see cref="GameConfig.ShotHeight"/>).</summary>
public sealed class Shot
{
    public int Id { get; init; }
    public int X { get; internal set; }
    public int Y { get; internal set; }
}
