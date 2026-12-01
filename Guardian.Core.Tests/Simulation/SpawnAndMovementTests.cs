using Guardian.Core;
using static Guardian.Core.Tests.Simulation.SimKit;

namespace Guardian.Core.Tests.Simulation;

/// <summary>Spawn timing, spawn type and position, and per-type movement. Spec: gameplay-reference.md §2, §4; port-design.md.</summary>
public class SpawnAndMovementTests
{
    // --- Spawning -------------------------------------------------------------------------------

    [Fact]
    public void NewGame_SpawnsOneRockImmediately()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(BigRollValue, 130));

        var rock = Assert.Single(sim.Enemies);
        Assert.Equal(EnemyType.BigRock, rock.Definition.Type);
        Assert.Equal((130, 0), (rock.X, rock.Y));
    }

    [Fact]
    public void Spawn_ArrivesEveryThreeSecondsAtLevelOne()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100, SmallRollValue, 200));

        Advance(sim, 2999);
        Assert.Single(sim.Enemies);

        Advance(sim, 1);                        // 3000 ms exactly
        Assert.Equal(2, sim.Enemies.Count);
        Assert.Equal(200, sim.Enemies[1].X);
    }

    [Fact]
    public void Spawn_XRangeUsesTheOriginalMargins()
    {
        var random = new ScriptedRandom(BigRollValue, 300);
        _ = new GameSimulation(new GameOptions(), random);

        // Rock.cpp:33-53: randnum(20, cx - (width + 20)); big rock width 95 gives 675.
        Assert.Equal((1, 100), random.Requests[0]);
        Assert.Equal((20, 675), random.Requests[1]);
    }

    [Fact]
    public void Spawn_LevelTwoCanRollAComet_AndIntervalDropsTo2750()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100, CometRollValue, 200));
        sim.Progress.AddScore(GameConfig.PointsPerLevel);   // level 2

        Advance(sim, 2749);
        Assert.Single(sim.Enemies);

        Advance(sim, 1);                        // 2750 ms
        Assert.Equal(2, sim.Enemies.Count);
        Assert.Equal(EnemyType.Comet, sim.Enemies[1].Definition.Type);
        Assert.Equal(200, sim.Enemies[1].X);
    }

    [Fact]
    public void Spawn_AlienAppearsFromLevelFourAtFixedTopLeft_WithoutAPositionRoll()
    {
        var random = new ScriptedRandom(SmallRollValue, 100, AlienRollValue);
        var sim = new GameSimulation(new GameOptions(), random);
        sim.Progress.AddScore(3 * GameConfig.PointsPerLevel);   // level 4: interval 2250 ms

        Advance(sim, 2249);
        Assert.Single(sim.Enemies);
        Advance(sim, 1);

        var alien = sim.Enemies[1];
        Assert.Equal(EnemyType.Alien, alien.Definition.Type);
        Assert.Equal((0, 10), (alien.X, alien.Y));    // Rock.cpp:23-24
        Assert.Equal(3, random.Requests.Count);       // constructor: roll + x; alien spawn: roll only
    }

    // --- Movement -------------------------------------------------------------------------------

    [Fact]
    public void SmallRock_FallsOnePixelPerRockTickAtLevelOne()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));

        Advance(sim, 312.5);                    // ten 31.25 ms ticks

        Assert.Equal((100, 10), (sim.Enemies[0].X, sim.Enemies[0].Y));
    }

    [Fact]
    public void Comet_FallsTwoPixelsPerTickAtLevelTwo()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100, CometRollValue, 200));
        sim.Progress.AddScore(GameConfig.PointsPerLevel);
        Advance(sim, 3000);                     // the comet spawns at the end of this update
        var comet = sim.Enemies.Single(e => e.Definition.Type == EnemyType.Comet);
        Assert.Equal(0, comet.Y);

        Advance(sim, 312.5);

        Assert.Equal(20, comet.Y);              // step = 1 + 1 comet bonus, ten ticks
    }

    [Fact]
    public void RockStep_IncreasesToTwoPixelsAtLevelThree()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));
        sim.Progress.AddScore(2 * GameConfig.PointsPerLevel);   // level 3: 2 px per 31.25 ms

        Advance(sim, 312.5);

        Assert.Equal(20, sim.Enemies[0].Y);
    }

    [Fact]
    public void Alien_MovesLeftToRightAtItsStep_AndNeverDescends()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100, AlienRollValue));
        sim.Progress.AddScore(3 * GameConfig.PointsPerLevel);   // level 4: alien step = 2 + 1 = 3 px per tick
        Advance(sim, 2250);
        var alien = sim.Enemies.Single(e => e.Definition.Type == EnemyType.Alien);

        Advance(sim, 312.5);                    // ten ticks

        Assert.Equal((30, 10), (alien.X, alien.Y));
    }

    [Fact]
    public void Alien_LeavingTheRightEdge_IsRemovedWithoutAPenalty()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100, AlienRollValue));
        sim.Progress.AddScore(3 * GameConfig.PointsPerLevel);
        Advance(sim, 2250);
        var alien = sim.Enemies.Single(e => e.Definition.Type == EnemyType.Alien);

        var events = StepUntil(sim, ev => ev.OfType<EnemyLeftField>().Any(), 15000);

        Assert.Contains(events.OfType<EnemyLeftField>(), e => e.EnemyId == alien.Id);
        Assert.DoesNotContain(sim.Enemies, e => e.Id == alien.Id);
        Assert.DoesNotContain(events.OfType<EnemyMissed>(), e => e.EnemyId == alien.Id);   // an alien is never a miss
    }

    [Fact]
    public void SplitHalves_DriftDiagonally_LeftDownLeftRightDownRight()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(BigRollValue, 300));
        Advance(sim, 1, FireHeld);              // shot at x 389 lands inside the big rock near the top
        StepUntil(sim, ev => ev.OfType<RockSplit>().Any(), 3000);
        var left = sim.Enemies.Single(e => e.Split == SplitSide.Left);
        var right = sim.Enemies.Single(e => e.Split == SplitSide.Right);
        var (lx, ly, rx, ry) = (left.X, left.Y, right.X, right.Y);

        Advance(sim, 312.5);                    // about ten move ticks

        int dy = left.Y - ly;
        Assert.InRange(dy, 9, 11);              // +-1 tick for the accumulator phase
        Assert.Equal((lx - dy, ly + dy), (left.X, left.Y));
        Assert.Equal((rx + dy, ry + dy), (right.X, right.Y));
    }

    private static readonly InputState FireHeld = new(false, false, true);
}
