using Guardian.Core;

namespace Guardian.Core.Tests.Simulation;

/// <summary>JsonHighScoreTable and the one-time scores.xml import. Spec: port-design.md "Deliberately changed"; HighScores.cpp.</summary>
public class HighScoreTableTests
{
    /// <summary>The repo's scores.xml: CRLF, tab-indented, one tag per line, five entries.</summary>
    private const string ScoresXml =
        "<scorelist>\r\n" +
        "\t<info>\r\n\t\t<name>Drew</name>\r\n\t\t<score>4640</score>\r\n\t</info>\r\n" +
        "\t<info>\r\n\t\t<name>Drew</name>\r\n\t\t<score>565</score>\r\n\t</info>\r\n" +
        "\t<info>\r\n\t\t<name>Drew</name>\r\n\t\t<score>225</score>\r\n\t</info>\r\n" +
        "\t<info>\r\n\t\t<name>Drew</name>\r\n\t\t<score>225</score>\r\n\t</info>\r\n" +
        "\t<info>\r\n\t\t<name>Drew</name>\r\n\t\t<score>115</score>\r\n\t</info>\r\n" +
        "</scorelist>\r\n";

    private static readonly HighScoreEntry Empty = new("", 0);

    [Fact]
    public void Size_IsFive()
    {
        Assert.Equal(5, IHighScoreTable.Size);
    }

    [Fact]
    public void Load_MissingFiles_GivesFiveEmptyRows()
    {
        using var dir = new TempDir();

        var table = JsonHighScoreTable.Load(dir.File("scores.json"), dir.File("scores.xml"));

        Assert.Equal(Enumerable.Repeat(Empty, 5), table.Entries);
    }

    [Fact]
    public void Load_ImportsScoresXmlOnce_AndWritesTheJson()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"), ScoresXml);

        var table = JsonHighScoreTable.Load(dir.File("scores.json"), dir.File("scores.xml"));

        Assert.Equal(new[] { 4640, 565, 225, 225, 115 }, table.Entries.Select(e => e.Score));
        Assert.All(table.Entries, e => Assert.Equal("Drew", e.Name));
        Assert.True(File.Exists(dir.File("scores.json")));
    }

    [Fact]
    public void Load_ExistingJson_WinsOverScoresXml()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"), ScoresXml);
        File.WriteAllText(dir.File("scores.json"), "[{\"Name\":\"Ann\",\"Score\":9000}]");

        var table = JsonHighScoreTable.Load(dir.File("scores.json"), dir.File("scores.xml"));

        Assert.Equal(new HighScoreEntry("Ann", 9000), table.Entries[0]);
        Assert.DoesNotContain(table.Entries, e => e.Name == "Drew");
    }

    [Fact]
    public void Load_CorruptJson_IsAnEmptyTable_NotAnException()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.json"), "{ this is not json");

        var table = JsonHighScoreTable.Load(dir.File("scores.json"));

        Assert.Equal(Enumerable.Repeat(Empty, 5), table.Entries);
    }

    [Fact]
    public void Load_ShortJson_PadsToFiveRows()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.json"), "[{\"Name\":\"Ann\",\"Score\":9000}]");

        var table = JsonHighScoreTable.Load(dir.File("scores.json"));

        Assert.Equal(5, table.Entries.Count);
        Assert.Equal(new HighScoreEntry("Ann", 9000), table.Entries[0]);
        Assert.Equal(Enumerable.Repeat(Empty, 4), table.Entries.Skip(1));
    }

    [Fact]
    public void PlaceFor_TiesGoBelowExistingEntries()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"), ScoresXml);
        var table = JsonHighScoreTable.Load(dir.File("scores.json"), dir.File("scores.xml"));

        Assert.Equal(2, table.PlaceFor(566));
        Assert.Equal(5, table.PlaceFor(225));   // ties with places 3 and 4, so it goes below them
        Assert.Equal(5, table.PlaceFor(116));
        Assert.Equal(0, table.PlaceFor(115));
        Assert.Equal(0, table.PlaceFor(-10));
    }

    [Fact]
    public void Add_InsertsBestFirst_AndDropsTheFifth()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"), ScoresXml);
        var table = JsonHighScoreTable.Load(dir.File("scores.json"), dir.File("scores.xml"));

        int place = table.Add("Ann", 1000);

        Assert.Equal(2, place);                 // second only to 4640
        Assert.Equal(new[] { 4640, 1000, 565, 225, 225 }, table.Entries.Select(e => e.Score));
        Assert.Equal("Ann", table.Entries[1].Name);
        Assert.DoesNotContain(table.Entries, e => e.Score == 115);
    }

    [Fact]
    public void Add_BelowTheTable_ReturnsZeroAndChangesNothing()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"), ScoresXml);
        var table = JsonHighScoreTable.Load(dir.File("scores.json"), dir.File("scores.xml"));
        var before = table.Entries.ToList();

        Assert.Equal(0, table.Add("Ann", 50));

        Assert.Equal(before, table.Entries);
    }

    [Fact]
    public void Save_ThenLoad_RoundTripsNamesWithAnyCharacters()
    {
        using var dir = new TempDir();
        var path = dir.File("scores.json");
        var table = JsonHighScoreTable.Load(path);
        const string odd = "O'Neil <3 \"quoted\"\tTab";
        table.Add(odd, 999);

        table.Save();
        var reloaded = JsonHighScoreTable.Load(path);

        Assert.Equal(new HighScoreEntry(odd, 999), reloaded.Entries[0]);
    }

    // --- ScoresXmlImporter ---------------------------------------------------------------------

    [Fact]
    public void Import_ReadsTheOriginalFormat()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"), ScoresXml);

        var rows = ScoresXmlImporter.Import(dir.File("scores.xml"));

        Assert.Equal(new[] { 4640, 565, 225, 225, 115 }, rows.Select(r => r.Score));
    }

    [Fact]
    public void Import_EmptyName_BecomesEmptyString_NotSlashName()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"),
            "<scorelist>\n\t<info>\n\t\t<name></name>\n\t\t<score>50</score>\n\t</info>\n</scorelist>\n");

        var rows = ScoresXmlImporter.Import(dir.File("scores.xml"));

        Assert.Equal(new HighScoreEntry("", 50), rows[0]);   // the original would read "/name" (HighScores.cpp:287-292)
    }

    [Fact]
    public void Import_AcceptsLfEndings()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"), ScoresXml.Replace("\r\n", "\n"));

        var rows = ScoresXmlImporter.Import(dir.File("scores.xml"));

        Assert.Equal(new[] { 4640, 565, 225, 225, 115 }, rows.Select(r => r.Score));
    }

    [Fact]
    public void Import_ShortFile_PadsWithEmptyRows()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("scores.xml"),
            "<scorelist>\n\t<info>\n\t\t<name>Ann</name>\n\t\t<score>70</score>\n\t</info>\n</scorelist>\n");

        var rows = ScoresXmlImporter.Import(dir.File("scores.xml"));

        Assert.Equal(5, rows.Count);
        Assert.Equal(new HighScoreEntry("Ann", 70), rows[0]);
        Assert.Equal(Enumerable.Repeat(Empty, 4), rows.Skip(1));
    }

    [Fact]
    public void Import_MissingOrUnparseableFile_GivesFiveEmptyRows()
    {
        using var dir = new TempDir();
        File.WriteAllText(dir.File("garbage.xml"), "not a score list at all");

        Assert.Equal(Enumerable.Repeat(Empty, 5), ScoresXmlImporter.Import(dir.File("missing.xml")));
        Assert.Equal(Enumerable.Repeat(Empty, 5), ScoresXmlImporter.Import(dir.File("garbage.xml")));
    }
}
