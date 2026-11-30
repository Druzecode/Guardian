using System.Globalization;
using System.Numerics;

namespace Guardian.Core.Effects;

/// <summary>Linear multi-stop colour ramp. Colours are straight (non-premultiplied) RGBA in 0..1 (X=R, Y=G, Z=B, W=A).</summary>
public sealed class ColorRamp
{
    private readonly Vector4[] _stops;

    public ColorRamp(IReadOnlyList<Vector4> stops)
    {
        if (stops.Count == 0) throw new ArgumentException("A ramp needs at least one stop.");
        _stops = [.. stops];
    }

    public static ColorRamp Parse(IEnumerable<string> hexStops) => new([.. hexStops.Select(ParseHex)]);

    /// <summary>Parses "#RRGGBB" or "#RRGGBBAA".</summary>
    public static Vector4 ParseHex(string hex)
    {
        string h = hex.TrimStart('#');
        if (h.Length is not (6 or 8)) throw new FormatException($"Bad colour '{hex}'.");
        float Byte(int i) => int.Parse(h.AsSpan(i, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture) / 255f;
        return new Vector4(Byte(0), Byte(2), Byte(4), h.Length == 8 ? Byte(6) : 1f);
    }

    /// <summary>Colour at <paramref name="t"/> (0..1), stops spread evenly, linear between them.</summary>
    public Vector4 Evaluate(float t)
    {
        if (_stops.Length == 1) return _stops[0];
        t = Math.Clamp(t, 0f, 1f) * (_stops.Length - 1);
        int i = Math.Min((int)t, _stops.Length - 2);
        return Vector4.Lerp(_stops[i], _stops[i + 1], t - i);
    }
}
