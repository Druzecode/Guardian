using System.Text.Json;
using System.Text.RegularExpressions;

namespace Guardian.Core;

/// <summary>One row of the high-score table.</summary>
public readonly record struct HighScoreEntry(string Name, int Score);

/// <summary>Top-5 table (original: HighScores.cpp). Always exactly <see cref="Size"/> entries, best first; missing rows are ("", 0).</summary>
public interface IHighScoreTable
{
    const int Size = 5;

    IReadOnlyList<HighScoreEntry> Entries { get; }

    /// <summary>1-based place the score would take, or 0 if it doesn't qualify. Strictly greater than the entry it replaces; ties go below (HighScores.cpp:324).</summary>
    int PlaceFor(int score);

    /// <summary>Inserts the score, dropping the 5th entry; returns the 1-based place or 0 if not high enough.</summary>
    int Add(string name, int score);

    /// <summary>Writes the table (unlike the original, creates the file if missing).</summary>
    void Save();
}

/// <summary>JSON-backed table. Names may contain any characters (the original's XML format could not).</summary>
public sealed class JsonHighScoreTable : IHighScoreTable
{
    private sealed record Row(string? Name, int Score);

    private readonly string _path;
    private readonly List<HighScoreEntry> _entries;

    private JsonHighScoreTable(string path, IEnumerable<HighScoreEntry> entries)
    {
        _path = path;
        _entries = Normalize(entries);
    }

    /// <summary>
    /// Loads <paramref name="path"/>. If it does not exist, uses an empty table, or - when
    /// <paramref name="legacyScoresXmlPath"/> exists - imports it once (see <see cref="ScoresXmlImporter"/>) and saves the JSON.
    /// A corrupt or short file yields an empty table rather than throwing.
    /// </summary>
    public static JsonHighScoreTable Load(string path, string? legacyScoresXmlPath = null)
    {
        if (File.Exists(path))
        {
            try
            {
                var rows = JsonSerializer.Deserialize<List<Row>>(File.ReadAllText(path)) ?? [];
                return new JsonHighScoreTable(path, rows.Select(r => new HighScoreEntry(r.Name ?? "", r.Score)));
            }
            catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException)
            {
                return new JsonHighScoreTable(path, []);
            }
        }

        if (legacyScoresXmlPath is not null && File.Exists(legacyScoresXmlPath))
        {
            var table = new JsonHighScoreTable(path, ScoresXmlImporter.Import(legacyScoresXmlPath));
            table.Save();
            return table;
        }
        return new JsonHighScoreTable(path, []);
    }

    public IReadOnlyList<HighScoreEntry> Entries => _entries;

    public int PlaceFor(int score)
    {
        for (int i = 0; i < _entries.Count; i++)
            if (score > _entries[i].Score) return i + 1;      // strict: ties go below
        return 0;
    }

    public int Add(string name, int score)
    {
        int place = PlaceFor(score);
        if (place == 0) return 0;
        _entries.Insert(place - 1, new HighScoreEntry(name, score));
        _entries.RemoveRange(IHighScoreTable.Size, _entries.Count - IHighScoreTable.Size);
        return place;
    }

    public void Save()
    {
        string? dir = Path.GetDirectoryName(Path.GetFullPath(_path));
        if (dir is not null) Directory.CreateDirectory(dir);
        var rows = _entries.Select(e => new Row(e.Name, e.Score));
        File.WriteAllText(_path, JsonSerializer.Serialize(rows, new JsonSerializerOptions { WriteIndented = true }));
    }

    /// <summary>Sorts best-first (stable), pads to 5 with ("", 0), truncates to 5.</summary>
    internal static List<HighScoreEntry> Normalize(IEnumerable<HighScoreEntry> entries)
    {
        var list = entries.Take(IHighScoreTable.Size).ToList();
        while (list.Count < IHighScoreTable.Size) list.Add(new HighScoreEntry("", 0));
        return list;
    }
}

/// <summary>One-time import of the original <c>scores.xml</c> (one tag per line, tab-indented, 5 &lt;info&gt; blocks).</summary>
public static partial class ScoresXmlImporter
{
    [GeneratedRegex(@"<info>\s*<name>(.*?)</name>\s*<score>\s*(-?\d+)\s*</score>\s*</info>", RegexOptions.Singleline)]
    private static partial Regex InfoBlock();

    /// <summary>
    /// Parses the legacy file. Tolerates fewer than 5 entries (pads with empty), empty names
    /// (<c>&lt;name&gt;&lt;/name&gt;</c> becomes "" rather than the original's "/name"), and CRLF or LF endings.
    /// Returns an empty table's worth of entries if the file is missing or unparseable.
    /// </summary>
    public static IReadOnlyList<HighScoreEntry> Import(string path)
    {
        var entries = new List<HighScoreEntry>();
        try
        {
            if (File.Exists(path))
            {
                foreach (Match m in InfoBlock().Matches(File.ReadAllText(path)))
                {
                    if (!int.TryParse(m.Groups[2].Value, out int score)) continue;
                    entries.Add(new HighScoreEntry(m.Groups[1].Value.Trim(), score));
                }
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            entries.Clear();
        }
        return JsonHighScoreTable.Normalize(entries);
    }
}
