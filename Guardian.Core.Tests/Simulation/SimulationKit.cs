using Guardian.Core;

namespace Guardian.Core.Tests.Simulation;

/// <summary>
/// Deterministic <see cref="IRandomSource"/> for tests. Values are consumed in call order.
/// Spawns call <c>Next(1,100)</c> for the type roll, then a position range (none for aliens), so a script is
/// a flat list of [roll, x, roll, x, ...]. Once a finite script runs out, every call returns <c>minInclusive</c>
/// (roll 1 = small rock, x = 20: harmless, far from the ship). <see cref="Cycling"/> repeats a pattern forever.
/// Every value is range-checked, so a misaligned script fails loudly.
/// </summary>
public sealed class ScriptedRandom : IRandomSource
{
    private readonly Queue<int> _values;
    private readonly int[]? _cycle;
    private int _cycleIndex;

    public ScriptedRandom(params int[] values) : this(values, cycle: null)
    {
    }

    private ScriptedRandom(int[] values, int[]? cycle)
    {
        _values = new Queue<int>(values);
        _cycle = cycle;
    }

    /// <summary>Repeats <paramref name="pattern"/> indefinitely, e.g. Cycling(1, 380) = a small rock on the ship every spawn.</summary>
    public static ScriptedRandom Cycling(params int[] pattern) => new(Array.Empty<int>(), pattern);

    /// <summary>Every (min, max) the simulation asked for, in order.</summary>
    public List<(int Min, int Max)> Requests { get; } = new();

    public int Next(int minInclusive, int maxInclusive)
    {
        Requests.Add((minInclusive, maxInclusive));
        int value;
        if (_cycle is not null)
        {
            value = _cycle[_cycleIndex];
            _cycleIndex = (_cycleIndex + 1) % _cycle.Length;
        }
        else if (_values.Count > 0)
        {
            value = _values.Dequeue();
        }
        else
        {
            value = minInclusive;
        }

        if (value < minInclusive || value > maxInclusive)
            throw new InvalidOperationException(
                $"Scripted value {value} is outside the requested range [{minInclusive}, {maxInclusive}]; the script is misaligned.");
        return value;
    }
}

/// <summary>Helpers for driving a <see cref="GameSimulation"/> in tests.</summary>
public static class SimKit
{
    /// <summary>Milliseconds as a TimeSpan (exact for multiples of 0.0001 ms).</summary>
    public static TimeSpan Ms(double ms) => TimeSpan.FromMilliseconds(ms);

    /// <summary>Advances by <paramref name="ms"/> in ONE Update call and returns a copy of its events.</summary>
    public static List<GameEvent> Advance(GameSimulation sim, double ms, InputState input = default) =>
        new(sim.Update(Ms(ms), input));

    /// <summary>
    /// Advances in <paramref name="stepMs"/> chunks until a single Update call produces an event matching
    /// <paramref name="predicate"/>. Returns that call's events. Throws if <paramref name="maxMs"/> passes first.
    /// </summary>
    public static List<GameEvent> StepUntil(
        GameSimulation sim,
        Func<List<GameEvent>, bool> predicate,
        double maxMs,
        InputState input = default,
        double stepMs = 10)
    {
        double elapsed = 0;
        while (elapsed < maxMs)
        {
            var events = Advance(sim, stepMs, input);
            elapsed += stepMs;
            if (predicate(events)) return events;
        }
        throw new TimeoutException($"Condition not reached within {maxMs} ms of simulated time.");
    }

    public static bool Has<T>(IEnumerable<GameEvent> events) where T : GameEvent => events.OfType<T>().Any();

    /// <summary>A small rock (type roll 1) at x, produced by the constructor or a spawn.</summary>
    public const int SmallRollValue = 1;

    /// <summary>Roll that gives a big rock at level 1 (even).</summary>
    public const int BigRollValue = 2;

    /// <summary>Roll that gives a comet at level 2+ (multiple of 17).</summary>
    public const int CometRollValue = 17;

    /// <summary>Roll that gives an alien at level 4+ (multiple of 25).</summary>
    public const int AlienRollValue = 25;
}

/// <summary>A temporary directory deleted at dispose, for file-based tests.</summary>
public sealed class TempDir : IDisposable
{
    public TempDir()
    {
        Path = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "guardian-tests-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path);
    }

    public string Path { get; }

    public string File(string name) => System.IO.Path.Combine(Path, name);

    public void Dispose()
    {
        try { Directory.Delete(Path, recursive: true); }
        catch (IOException) { /* best effort */ }
    }
}
