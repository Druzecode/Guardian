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
    /// <summary>
    /// Loads <paramref name="path"/>. If it does not exist, uses an empty table, or - when
    /// <paramref name="legacyScoresXmlPath"/> exists - imports it once (see <see cref="ScoresXmlImporter"/>) and saves the JSON.
    /// A corrupt or short file yields an empty table rather than throwing.
    /// </summary>
    public static JsonHighScoreTable Load(string path, string? legacyScoresXmlPath = null) => throw new NotImplementedException();

    public IReadOnlyList<HighScoreEntry> Entries => throw new NotImplementedException();
    public int PlaceFor(int score) => throw new NotImplementedException();
    public int Add(string name, int score) => throw new NotImplementedException();
    public void Save() => throw new NotImplementedException();
}

/// <summary>One-time import of the original <c>scores.xml</c> (one tag per line, tab-indented, 5 &lt;info&gt; blocks).</summary>
public static class ScoresXmlImporter
{
    /// <summary>
    /// Parses the legacy file. Tolerates fewer than 5 entries (pads with empty), empty names
    /// (<c>&lt;name&gt;&lt;/name&gt;</c> becomes "" rather than the original's "/name"), and CRLF or LF endings.
    /// Returns an empty table's worth of entries if the file is missing or unparseable.
    /// </summary>
    public static IReadOnlyList<HighScoreEntry> Import(string path) => throw new NotImplementedException();
}
