using Guardian.Core;
using static Guardian.Core.Tests.Simulation.SimKit;

namespace Guardian.Core.Tests.Simulation;

/// <summary>Ship hits, lives, respawn, pause, new game and game over. Spec: port-design.md "Deliberately changed"; gameplay-reference.md §7-§8.</summary>
public class GameFlowTests
{
    private static readonly InputState FireHeld = new(false, false, true);

    [Fact]
    public void ShipHit_ClearsEnemies_KeepsShots_AndRespawnsInvulnerable()
    {
        // A small rock at x 400 overlaps the ship (356..430) but not the shot column (389..397).
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 400));
        Advance(sim, 9600);                     // the rock is at y 307, about to enter the ship's band
        Advance(sim, 1, FireHeld);              // a shot is in flight when the ship is hit

        var events = StepUntil(sim, ev => ev.OfType<ShipHit>().Any(), 3000);

        var hit = events.OfType<ShipHit>().Single();
        Assert.Equal((false, 2), (hit.ByMisses, hit.LivesRemaining));   // a collision, not misses; 3 lives -> 2
        Assert.Empty(sim.Enemies);              // Guardian.cpp:599: all enemies cleared
        Assert.NotEmpty(sim.Shots);             // the player's shots are kept
        Assert.False(sim.Ship.IsAlive);

        var respawn = Advance(sim, 1200);
        Assert.Contains(respawn, e => e is ShipRespawned);
        Assert.True(sim.Ship.IsAlive);
        Assert.True(sim.Ship.IsInvulnerable);
        Assert.Equal(0, sim.Ship.Move);         // ship re-centres (Guardian.cpp:597)

        Advance(sim, 1500);
        Assert.False(sim.Ship.IsInvulnerable);
    }

    [Fact]
    public void ThirdMiss_LosesALife_ByMisses_AfterTwoMissesKeepLives()
    {
        // Three small rocks at x 100, 200 and 300 (none overlaps the ship): misses at about 13.6, 16.6 and 19.6 s.
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(
            SmallRollValue, 100, SmallRollValue, 200, SmallRollValue, 300));

        StepUntil(sim, ev => ev.OfType<EnemyMissed>().Any(), 20000, stepMs: 50);
        StepUntil(sim, ev => ev.OfType<EnemyMissed>().Any(), 20000, stepMs: 50);
        Assert.Equal((2, 3), (sim.Progress.Misses, sim.Progress.Lives));

        var events = StepUntil(sim, ev => ev.OfType<ShipHit>().Any(), 20000, stepMs: 50);

        var hit = events.OfType<ShipHit>().Single();
        Assert.Equal((true, 2), (hit.ByMisses, hit.LivesRemaining));
        Assert.Equal(0, sim.Progress.Misses);   // the counter resets on any life loss
    }

    [Fact]
    public void Pause_FreezesShotsShipEnemiesAndTimers()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 300));
        Advance(sim, 1000);
        Advance(sim, 1, FireHeld);
        int shotY = sim.Shots.Single().Y;
        int rockY = sim.Enemies[0].Y;

        sim.TogglePause();
        Assert.True(sim.IsPaused);
        var events = Advance(sim, 5000, new InputState(true, false, true));

        Assert.Empty(events);
        Assert.Equal((shotY, rockY, 0, 1), (sim.Shots.Single().Y, sim.Enemies[0].Y, sim.Ship.Move, sim.ShotsFired));

        sim.TogglePause();
        Advance(sim, 312.5);
        Assert.True(sim.Enemies[0].Y > rockY);
    }

    [Fact]
    public void NewGame_ResetsScoreLivesAccuracyAndField()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 380));
        Advance(sim, 1, FireHeld);
        StepUntil(sim, ev => ev.OfType<EnemyDestroyed>().Any(), 3000);
        Assert.Equal(100, sim.Accuracy);

        sim.NewGame();

        Assert.Equal((0, 1, 3), (sim.Progress.Score, sim.Progress.Level, sim.Progress.Lives));
        Assert.Equal((0, 0, 0), (sim.ShotsFired, sim.Hits, sim.Accuracy));
        Assert.Single(sim.Enemies);             // one rock spawned at once
        Assert.Empty(sim.Shots);
        Assert.False(sim.IsPaused);
        Assert.False(sim.IsGameOver);
    }

    [Fact]
    public void GameOver_FollowsTheLastShipHit_AndNothingAdvancesAfterwards()
    {
        // Every spawn is a small rock on the ship, so each one costs a life.
        var sim = new GameSimulation(new GameOptions(), ScriptedRandom.Cycling(SmallRollValue, 400));

        var events = StepUntil(sim, ev => ev.OfType<GameOver>().Any(), 150_000, stepMs: 50);

        int hitAt = events.FindLastIndex(e => e is ShipHit);
        int overAt = events.FindIndex(e => e is GameOver);
        Assert.True(hitAt >= 0 && hitAt < overAt, "ShipHit must come before GameOver in the same update");
        Assert.Equal(0, events.OfType<ShipHit>().Last().LivesRemaining);
        Assert.True(sim.IsGameOver);
        Assert.True(sim.Progress.IsGameOver);

        var before = sim.Enemies.Select(e => (e.Id, e.X, e.Y)).ToList();
        var after = Advance(sim, 5000, FireHeld);

        Assert.Empty(after);
        Assert.Equal(before, sim.Enemies.Select(e => (e.Id, e.X, e.Y)).ToList());
    }

    [Fact]
    public void EndRun_EndsTheGameWithTheScoreSoFar_AsAGameOver()
    {
        // Issue #21: QUIT TO MENU ends the run as if the last life was lost.
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));
        sim.Progress.AddScore(GameConfig.PointsPerLevel + 30);
        Advance(sim, 1000);

        var events = sim.EndRun();

        var over = Assert.Single(events.OfType<GameOver>());
        Assert.Single(events);
        Assert.Equal(GameConfig.PointsPerLevel + 30, over.FinalScore);
        Assert.Equal(2, over.Level);
        Assert.Equal(sim.Accuracy, over.Accuracy);
        Assert.True(sim.IsGameOver);
        Assert.Empty(Advance(sim, 5000, FireHeld));   // nothing advances afterwards
    }

    [Fact]
    public void EndRun_WorksWhilePaused_AndOnlyOnce()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));
        sim.TogglePause();
        Assert.Single(sim.EndRun().OfType<GameOver>());
        Assert.Empty(sim.EndRun());                   // already over: no second GameOver
    }

    [Fact]
    public void LevelUp_ShortensTheSpawnInterval_ForTheNextSpawn()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100, SmallRollValue, 200));
        sim.Progress.AddScore(GameConfig.PointsPerLevel);   // level 2: spawn interval 2750 instead of 3000

        Advance(sim, 2750);

        Assert.Equal(2, sim.Enemies.Count);
    }
}
