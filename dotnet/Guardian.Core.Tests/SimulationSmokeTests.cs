namespace Guardian.Core.Tests;

/// <summary>Minimal developer smoke tests; the behaviour suite is written independently.</summary>
public class SimulationSmokeTests
{
    private sealed class Fixed(params int[] values) : IRandomSource
    {
        private int _i;
        public int Next(int min, int max) => Math.Clamp(values[_i++ % values.Length], min, max);
    }

    private static readonly TimeSpan Tick = TimeSpan.FromMilliseconds(GameConfig.TimerTickMs);

    [Fact]
    public void NewGame_SpawnsOneRock_AndPauseFreezesEverything()
    {
        var sim = new GameSimulation(new GameOptions(), new Fixed(1, 100));
        Assert.Single(sim.Enemies);
        int y = sim.Enemies[0].Y;
        sim.TogglePause();
        for (int i = 0; i < 20; i++) Assert.Empty(sim.Update(Tick, new InputState(true, false, true)));
        Assert.Equal(y, sim.Enemies[0].Y);
        Assert.Empty(sim.Shots);
    }

    [Fact]
    public void FirePress_FiresImmediately_AndShotRises()
    {
        var sim = new GameSimulation(new GameOptions(), new Fixed(1, 100));
        var ev = sim.Update(Tick, new InputState(false, false, true));
        Assert.IsType<ShotFired>(Assert.Single(ev));
        int y = sim.Shots[0].Y;
        sim.Update(Tick, default);
        Assert.Equal(y - GameConfig.ShotPxPerTick, sim.Shots[0].Y);
    }

    [Fact]
    public void ThreeMissedRocks_CostOneLife_AndClearTheField()
    {
        // roll 1 = small rock, x clamps to range
        var sim = new GameSimulation(new GameOptions { InvulnerabilitySeconds = 0 }, new Fixed(1, 100));
        var events = new List<GameEvent>();
        for (int i = 0; i < 20000 && sim.Progress.Lives == 3; i++)
            events.AddRange(sim.Update(Tick, default));
        Assert.Equal(2, sim.Progress.Lives);
        Assert.Contains(events, e => e is ShipHit { ByMisses: true });
        int cleared = events.FindIndex(e => e is FieldCleared);
        Assert.True(cleared >= 0 && events[cleared + 1] is ShipHit);   // FieldCleared immediately precedes ShipHit
        Assert.DoesNotContain(sim.Enemies, e => e.Y > 400);
        Assert.False(sim.Ship.IsAlive);
    }

    [Fact]
    public void HighScores_JsonRoundTrip_AndLegacyXmlImport()
    {
        string dir = Path.Combine(Path.GetTempPath(), "guardian-test-" + Guid.NewGuid());
        Directory.CreateDirectory(dir);
        try
        {
            string xml = Path.Combine(dir, "scores.xml");
            File.WriteAllText(xml, "<scorelist>\r\n\t<info>\r\n\t\t<name>Ann</name>\r\n\t\t<score>900</score>\r\n\t</info>\r\n\t<info>\r\n\t\t<name></name>\r\n\t\t<score>50</score>\r\n\t</info>\r\n</scorelist>\r\n");
            string json = Path.Combine(dir, "scores.json");

            var t = JsonHighScoreTable.Load(json, xml);
            Assert.Equal(new HighScoreEntry("Ann", 900), t.Entries[0]);
            Assert.Equal(new HighScoreEntry("", 50), t.Entries[1]);
            Assert.Equal(5, t.Entries.Count);
            Assert.True(File.Exists(json));

            Assert.Equal(2, t.Add("Bob", 100));
            Assert.Equal(0, t.PlaceFor(0));
            t.Save();
            Assert.Equal(new HighScoreEntry("Bob", 100), JsonHighScoreTable.Load(json).Entries[1]);

            File.WriteAllText(json, "not json");
            Assert.Equal(5, JsonHighScoreTable.Load(json).Entries.Count);
        }
        finally { Directory.Delete(dir, true); }
    }
}
