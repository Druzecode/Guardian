using System.Text.Json;

namespace Guardian.Game;

/// <summary>Pilot-name rules: letters, digits and spaces, at most <see cref="MaxLength"/> characters.</summary>
public static class PilotName
{
    public const int MaxLength = 12;

    public static bool IsAllowed(char c) => char.IsAsciiLetterOrDigit(c) || c == ' ';

    public static string Clean(string? raw) =>
        new string((raw ?? "").Where(IsAllowed).Take(MaxLength).ToArray()).Trim();
}

/// <summary>Remembers the last pilot name in <c>settings.json</c> next to the exe. Read and write failures are ignored: the name is only a convenience.</summary>
public sealed class PilotSettings
{
    private readonly string _path;

    private PilotSettings(string path) => _path = path;

    public string LastPilot { get; private set; } = "";

    public static PilotSettings Load(string path)
    {
        var settings = new PilotSettings(path);
        try
        {
            if (File.Exists(path))
                settings.LastPilot = PilotName.Clean(JsonSerializer.Deserialize<Saved>(File.ReadAllText(path))?.LastPilot);
        }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException)
        {
            settings.LastPilot = "";
        }
        return settings;
    }

    public void SetLastPilot(string name)
    {
        LastPilot = name;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
            File.WriteAllText(_path, JsonSerializer.Serialize(new Saved(name)));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // Keep the name for this session only.
        }
    }

    private sealed record Saved(string? LastPilot);
}
