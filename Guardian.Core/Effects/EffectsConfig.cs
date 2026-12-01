using System.Text.Json;
using System.Text.Json.Serialization;

namespace Guardian.Core.Effects;

/// <summary>Reads a JSON string or a list of strings as a string array.</summary>
public sealed class StringOrListConverter : JsonConverter<string[]>
{
    public override string[] Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String) return [reader.GetString() ?? ""];
        return JsonSerializer.Deserialize<string[]>(ref reader, options) ?? [];
    }

    public override void Write(Utf8JsonWriter writer, string[] value, JsonSerializerOptions options) =>
        JsonSerializer.Serialize(writer, value, options);
}

public sealed class ReduceEffectsConfig
{
    public float ParticleScale { get; set; } = 0.5f;
    public bool Shake { get; set; }
    public bool ScreenFlash { get; set; }
}

/// <summary>A particle recipe (effects-spec.md 2.1). Ranges are [min, max].</summary>
public sealed class EmitterDef
{
    [JsonConverter(typeof(StringOrListConverter))]
    public string[] Texture { get; set; } = [];
    public string Blend { get; set; } = "alpha";
    public string Anchor { get; set; } = "enemyCenter";
    public int Count { get; set; } = 1;
    public float[] LifetimeMs { get; set; } = [100, 100];
    public float[] Speed { get; set; } = [0, 0];
    public float[] AngleDeg { get; set; } = [0, 360];
    public float Gravity { get; set; }
    public float[] Scale { get; set; } = [1, 1];
    public float[] RotationDegPerSec { get; set; } = [0, 0];
    public bool AlignToVelocity { get; set; }
    public string[] ColorRamp { get; set; } = ["#FFFFFFFF", "#FFFFFF00"];

    public bool IsAdditive => string.Equals(Blend, "additive", StringComparison.OrdinalIgnoreCase);

    private ColorRamp? _ramp;
    [JsonIgnore] public ColorRamp Ramp => _ramp ??= Effects.ColorRamp.Parse(ColorRamp);
}

public sealed class ClassicFramesDef
{
    public string[] Textures { get; set; } = [];
    public float[] FrameMs { get; set; } = [];
    public int[] Size { get; set; } = [48, 48];
    public string Anchor { get; set; } = "enemyCenter";
}

public sealed class SoundDef
{
    public string File { get; set; } = "";
    public string Kind { get; set; } = "effect";
    public float Volume { get; set; } = 1f;
    public int MaxVoices { get; set; } = 4;
    public bool Loop { get; set; }
    public float DuckOnPause { get; set; } = 1f;
    public string? StartOn { get; set; }
    public string? StopOn { get; set; }
    public bool IsMusic => string.Equals(Kind, "music", StringComparison.OrdinalIgnoreCase);
}

public sealed class ClassicAudioConfig
{
    public bool SingleVoice { get; set; }
    public float VolumeScale { get; set; } = 1f;
}

public sealed class PerEnemyDef
{
    public string[] Emitters { get; set; } = [];
    public float StaggerMs { get; set; }
    public string Order { get; set; } = "";
}

public sealed class FlashDef
{
    public string Target { get; set; } = "";
    public string Color { get; set; } = "#FFFFFF";
    public float Alpha { get; set; } = 1f;
    public float DurationMs { get; set; }
}

public sealed class ShakeDef
{
    public float AmplitudePx { get; set; }
    public float DurationMs { get; set; }
}

public sealed class SoundRef
{
    public string Id { get; set; } = "";
    public float? Volume { get; set; }
    public float? PitchJitter { get; set; }

    /// <summary>Don't play if any of these events was raised in the same simulation update (e.g. level-up vs extra-life).</summary>
    public string[]? SkipIfSameTick { get; set; }
}

/// <summary>Ship visual effect, e.g. <c>invulnerable_blink</c>: alternates alpha between Alpha[0] and Alpha[1] at Hz for DurationMs.</summary>
public sealed class ShipEffectDef
{
    public string Id { get; set; } = "";
    public float DurationMs { get; set; }
    public float Hz { get; set; } = 8f;
    public float[] Alpha { get; set; } = [0.4f, 1f];
}

public sealed class HudReaction
{
    public string Id { get; set; } = "";
    public string? Text { get; set; }
    public string? Color { get; set; }
    public string? Anchor { get; set; }
    public float PulseMs { get; set; }
    public float FlashMs { get; set; }
    public float PopMs { get; set; }
    public string? FlashColor { get; set; }
    public string? OnlyIf { get; set; }
    public string? To { get; set; }
    public float DelayMs { get; set; }
}

/// <summary>What to do when an event arrives, in one mode (modern or classic).</summary>
public sealed class EventResponse
{
    public string[]? Emitters { get; set; }
    public Dictionary<string, string[]>? EmittersByType { get; set; }
    public PerEnemyDef? PerEnemy { get; set; }
    public string? Frames { get; set; }
    public FlashDef? Flash { get; set; }
    public ShakeDef? Shake { get; set; }
    public ShipEffectDef? ShipEffect { get; set; }
    public SoundRef? Sound { get; set; }
    public List<HudReaction>? Hud { get; set; }
    public string? Music { get; set; }
}

public sealed class EventEntry
{
    public EventResponse? Modern { get; set; }
    public EventResponse? Classic { get; set; }
}

/// <summary>The whole <c>effects.json</c> (docs/effects-spec.md). Unknown fields are ignored so the data can grow.</summary>
public sealed class EffectsConfig
{
    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNameCaseInsensitive = true,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
    };

    public int SchemaVersion { get; set; }
    public ReduceEffectsConfig ReduceEffects { get; set; } = new();
    public Dictionary<string, EmitterDef> Emitters { get; set; } = [];
    public Dictionary<string, ClassicFramesDef> ClassicFrames { get; set; } = [];
    public Dictionary<string, SoundDef> Sounds { get; set; } = [];
    public ClassicAudioConfig ClassicAudio { get; set; } = new();
    public Dictionary<string, EventEntry> Events { get; set; } = [];

    public static EffectsConfig Parse(string json) =>
        JsonSerializer.Deserialize<EffectsConfig>(json, Options) ?? new EffectsConfig();

    public static EffectsConfig Load(string path) => Parse(File.ReadAllText(path));

    /// <summary>The response for an event (by record type name, e.g. "ShotFired") in the given mode, or null.</summary>
    public EventResponse? GetResponse(string eventName, bool classic) =>
        Events.TryGetValue(eventName, out var e) ? (classic ? e.Classic : e.Modern) : null;
}
