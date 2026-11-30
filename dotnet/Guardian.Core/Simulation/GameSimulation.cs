namespace Guardian.Core;

/// <summary>Held-key state for one update. Edge handling (e.g. pause toggle) is the caller's job: use <see cref="GameSimulation.TogglePause"/>.</summary>
public readonly record struct InputState(bool Left, bool Right, bool Fire);

/// <summary>Source of all randomness, so tests are deterministic. Original: <c>randnum(lo, hi)</c> (RANDOM.CPP).</summary>
public interface IRandomSource
{
    /// <summary>Uniform integer in [<paramref name="minInclusive"/>, <paramref name="maxInclusive"/>].</summary>
    int Next(int minInclusive, int maxInclusive);
}

/// <summary>Which hit-test the simulation uses.</summary>
public enum CollisionMode
{
    /// <summary>Faithful original tests (<see cref="OriginalCollision"/>): coarse, one-sided shot test.</summary>
    Original,

    /// <summary>Axis-aligned rectangle overlap of real hitboxes (sprite size shrunk by <see cref="EnemyDefinition.Inset"/>).</summary>
    PreciseAabb,
}

/// <summary>Tunable behaviour of one simulation. Defaults are the "modern" settings.</summary>
public sealed record GameOptions
{
    /// <summary>Single switch between faithful and precise hit-testing. Modern default: precise.</summary>
    public CollisionMode Collision { get; init; } = CollisionMode.PreciseAabb;

    /// <summary>Seconds between the ship being hit and respawning (art spec: 1.2). The game keeps running meanwhile.</summary>
    public double RespawnDelaySeconds { get; init; } = 1.2;

    /// <summary>Seconds of invulnerability after respawn (art spec: 1.5).</summary>
    public double InvulnerabilitySeconds { get; init; } = 1.5;

    /// <summary>Requested name of the player, for the high-score table.</summary>
    public string PlayerName { get; init; } = "";
}

/// <summary>
/// The whole game, with no rendering, audio or MonoGame dependency. Positions are integer world pixels
/// (0..<see cref="GameConfig.PlayfieldWidth"/> x 0..<see cref="GameConfig.PlayfieldHeight"/>).
/// <para>
/// Timing: the original runs independent Win32 timers. The simulation keeps one accumulator per timer
/// (ship step, shot move, rock move, spawn, fire repeat, fire cooldown), each firing every
/// <see cref="GameConfig.EffectiveTimerMs"/> of its requested period, so it is deterministic for any caller dt.
/// See docs/port-design.md for the per-tick order.
/// </para>
/// </summary>
public sealed class GameSimulation
{
    /// <summary>Creates a new game (equivalent of NewGame: level 1, 3 lives, one rock spawned immediately).</summary>
    public GameSimulation(GameOptions options, IRandomSource random) => throw new NotImplementedException();

    public GameOptions Options => throw new NotImplementedException();

    // --- State (read-only views for the renderer) -----------------------------
    public Ship Ship => throw new NotImplementedException();
    public IReadOnlyList<Enemy> Enemies => throw new NotImplementedException();
    public IReadOnlyList<Shot> Shots => throw new NotImplementedException();

    /// <summary>Score, level, lives and miss counter.</summary>
    public PlayerProgress Progress => throw new NotImplementedException();

    public int ShotsFired => throw new NotImplementedException();
    public int Hits => throw new NotImplementedException();

    /// <summary>Integer percent, hits*100/shots, or 0 before the first shot (Guardian.cpp:245). Unlike the original it is always current and reset by <see cref="NewGame"/>.</summary>
    public int Accuracy => throw new NotImplementedException();

    public bool IsPaused => throw new NotImplementedException();
    public bool IsGameOver => throw new NotImplementedException();

    // --- Control --------------------------------------------------------------

    /// <summary>Toggles pause. While paused, <see cref="Update"/> advances nothing (shots, ship, timers and invulnerability all freeze) and returns no events.</summary>
    public void TogglePause() => throw new NotImplementedException();

    /// <summary>Resets everything for a new game (score 0, level 1, lives 3, accuracy counters 0, field empty plus one spawned rock). Keeps pause state false.</summary>
    public void NewGame() => throw new NotImplementedException();

    /// <summary>
    /// Advances the game by <paramref name="dt"/>, firing each internal timer as many times as its effective period fits,
    /// and returns the events raised (empty when paused or game over). The returned list is reused/replaced on the next call.
    /// </summary>
    public IReadOnlyList<GameEvent> Update(TimeSpan dt, InputState input) => throw new NotImplementedException();
}
