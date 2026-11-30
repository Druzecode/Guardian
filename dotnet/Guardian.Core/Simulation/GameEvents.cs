namespace Guardian.Core;

/// <summary>
/// Something that happened during one <see cref="GameSimulation.Update"/> call. The renderer, effects and audio
/// consume these; the simulation never calls back into them. Positions are world coordinates of the enemy's top-left.
/// </summary>
public abstract record GameEvent;

/// <summary>A shot fired (play the shot sound, muzzle flash).</summary>
public sealed record ShotFired(int ShotId, int X, int Y) : GameEvent;

/// <summary>A shot destroyed an enemy; <paramref name="Points"/> were awarded. Always raised, including for a big rock, which ALSO raises <see cref="RockSplit"/> right after it.</summary>
public sealed record EnemyDestroyed(int EnemyId, EnemyType Type, int X, int Y, int Points) : GameEvent;

/// <summary>A big rock was hit and replaced by two halves.</summary>
public sealed record RockSplit(int EnemyId, int X, int Y, int LeftHalfId, int RightHalfId) : GameEvent;

/// <summary>An enemy reached the miss line; <paramref name="Penalty"/> (positive number) was deducted.</summary>
public sealed record EnemyMissed(int EnemyId, EnemyType Type, int X, int Y, int Penalty) : GameEvent;

/// <summary>An enemy left the side of the field and was removed (no penalty; deliberate change from the original).</summary>
public sealed record EnemyLeftField(int EnemyId) : GameEvent;

/// <summary>One enemy removed by a field clear (type and top-left position at that moment).</summary>
public readonly record struct ClearedEnemy(int EnemyId, EnemyType Type, int X, int Y);

/// <summary>
/// Raised immediately BEFORE <see cref="ShipHit"/> when a life is lost: every enemy on the field is removed
/// (Guardian.cpp:599), including the one that hit the ship. Lets effects play the mass clear without caching the previous frame.
/// </summary>
public sealed record FieldCleared(IReadOnlyList<ClearedEnemy> Enemies) : GameEvent;

/// <summary>The ship was destroyed by a collision or by the third miss. <paramref name="ByMisses"/> distinguishes the two. All enemies are cleared.</summary>
public sealed record ShipHit(bool ByMisses, int LivesRemaining) : GameEvent;

/// <summary>The ship finished its respawn delay and is back (invulnerable).</summary>
public sealed record ShipRespawned : GameEvent;

/// <summary>The level rose (high-water mark). Enemy spawn interval changes with it.</summary>
public sealed record LevelReached(int NewLevel) : GameEvent;

/// <summary>An extra life was granted on reaching a level.</summary>
public sealed record ExtraLife(int Level, int Lives) : GameEvent;

/// <summary>The rock step / timer sped up (every third level).</summary>
public sealed record RockSpeedUp(int Level) : GameEvent;

/// <summary>Lives reached zero. The simulation stops advancing until <see cref="GameSimulation.NewGame"/>.</summary>
public sealed record GameOver(int FinalScore, int Level, int Accuracy) : GameEvent;
