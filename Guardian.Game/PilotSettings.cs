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
    private static readonly string FilePath = Path.Combine(AppContext.BaseDirectory, "settings.json");

    public string LastPilot { get; private set; } = "";

    public static PilotSettings Load()
    {
        var settings = new PilotSettings();
        try
        {
            if (File.Exists(FilePath))
                settings.LastPilot = PilotName.Clean(JsonSerializer.Deserialize<Saved>(File.ReadAllText(FilePath))?.LastPilot);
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
            File.WriteAllText(FilePath, JsonSerializer.Serialize(new Saved(name)));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // Keep the name for this session only.
        }
    }

    private sealed record Saved(string? LastPilot);
}
