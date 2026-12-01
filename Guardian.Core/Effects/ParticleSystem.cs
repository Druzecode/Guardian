using System.Numerics;

namespace Guardian.Core.Effects;

/// <summary>One live particle. Positions are canvas-logical pixels (the caller decides the origin).</summary>
public struct Particle
{
    public Vector2 Position, Velocity;
    public float Age, Life;           // seconds
    public float Rotation, RotationSpeed;   // radians, radians/s
    public EmitterDef Def;
    public int TextureIndex;

    public readonly float T => Life <= 0 ? 1f : Math.Clamp(Age / Life, 0f, 1f);
    public readonly float Scale => Def.Scale[0] + (Def.Scale[1] - Def.Scale[0]) * T;
    public readonly Vector4 Color => Def.Ramp.Evaluate(T);
    public readonly float Angle => Def.AlignToVelocity ? MathF.Atan2(Velocity.Y, Velocity.X) : Rotation;
    public readonly string TextureName => Def.Texture[TextureIndex];
}

/// <summary>
/// Pooled burst-particle simulation (no rendering). Bursts only; fixed capacity so the budget (spec: 400) holds;
/// particles that don't fit are dropped.
/// </summary>
public sealed class ParticleSystem(int capacity, Random rng)
{
    private readonly Particle[] _items = new Particle[capacity];

    public int Capacity => _items.Length;
    public int Count { get; private set; }
    public ref readonly Particle this[int i] => ref _items[i];

    /// <summary>Spawns <c>ceil(Count * countScale)</c> particles of <paramref name="def"/> at <paramref name="origin"/>. Returns how many were created.</summary>
    public int Spawn(EmitterDef def, Vector2 origin, float countScale = 1f)
    {
        int n = Math.Max(0, (int)MathF.Ceiling(def.Count * countScale));
        int made = 0;
        for (; made < n && Count < _items.Length; made++)
        {
            float speed = Range(def.Speed);
            float angle = Range(def.AngleDeg) * MathF.PI / 180f;
            _items[Count++] = new Particle
            {
                Position = origin,
                Velocity = new Vector2(MathF.Cos(angle), MathF.Sin(angle)) * speed,
                Life = Range(def.LifetimeMs) / 1000f,
                Rotation = rng.NextSingle() * MathF.Tau,
                RotationSpeed = Range(def.RotationDegPerSec) * MathF.PI / 180f,
                Def = def,
                TextureIndex = def.Texture.Length > 1 ? rng.Next(def.Texture.Length) : 0,
            };
        }
        return made;
    }

    public void Update(float dtSeconds)
    {
        for (int i = 0; i < Count; i++)
        {
            ref var p = ref _items[i];
            p.Age += dtSeconds;
            if (p.Age >= p.Life)
            {
                _items[i] = _items[--Count];     // swap-remove
                i--;
                continue;
            }
            p.Velocity.Y += p.Def.Gravity * dtSeconds;
            p.Position += p.Velocity * dtSeconds;
            p.Rotation += p.RotationSpeed * dtSeconds;
        }
    }

    public void Clear() => Count = 0;

    private float Range(float[] r) => r.Length < 2 || r[0] == r[1] ? r[0] : r[0] + rng.NextSingle() * (r[1] - r[0]);
}

/// <summary>Screen shake with linear decay; the strongest active request wins.</summary>
public sealed class ScreenShake(Random rng)
{
    private float _amplitude, _duration, _remaining;

    public Vector2 Offset { get; private set; }
    public bool IsActive => _remaining > 0;

    public void Trigger(float amplitudePx, float durationMs)
    {
        if (durationMs <= 0 || amplitudePx <= 0) return;
        if (_remaining > 0 && CurrentAmplitude >= amplitudePx) return;
        _amplitude = amplitudePx;
        _duration = durationMs / 1000f;
        _remaining = _duration;
    }

    private float CurrentAmplitude => _duration <= 0 ? 0 : _amplitude * (_remaining / _duration);

    public void Update(float dtSeconds)
    {
        if (_remaining <= 0) { Offset = Vector2.Zero; return; }
        _remaining = Math.Max(0, _remaining - dtSeconds);
        float a = CurrentAmplitude;
        Offset = new Vector2((rng.NextSingle() * 2 - 1) * a, (rng.NextSingle() * 2 - 1) * a);
    }

    public void Clear() { _remaining = 0; Offset = Vector2.Zero; }
}

/// <summary>Fills <c>{Name}</c> placeholders in effect text from an event record's property of that name.</summary>
public static class EffectText
{
    public static string Fill(string template, object source)
    {
        var type = source.GetType();
        return System.Text.RegularExpressions.Regex.Replace(template, @"\{(\w+)\}", m =>
            type.GetProperty(m.Groups[1].Value)?.GetValue(source)?.ToString() ?? m.Value);
    }
}
