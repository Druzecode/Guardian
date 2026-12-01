using Guardian.Core;
using static Guardian.Core.Tests.Simulation.SimKit;

namespace Guardian.Core.Tests.Simulation;

/// <summary>Shots: spawn, speed, fire timers, and hits in both collision modes. Spec: gameplay-reference.md §6; port-design.md "Deliberately changed".</summary>
public class ShotAndCollisionTests
{
    private static readonly InputState FireHeld = new(false, false, true);
    private static readonly InputState LeftHeld = new(true, false, false);

    // --- Spawn, speed, removal ------------------------------------------------------------------

    [Fact]
    public void Press_FiresImmediately_FromTheShipCentre()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));

        var events = Advance(sim, 1, FireHeld);

        var fired = Assert.Single(events.OfType<ShotFired>());
        Assert.Equal((389, 335), (fired.X, fired.Y));   // Guardian.cpp:636 (cx/2 - 6), Shot.cpp:19 (cy-175)
        Assert.Equal((389, 335), (sim.Shots.Single().X, sim.Shots.Single().Y));
    }

    [Fact]
    public void Shot_SpawnsWhereTheShipIsNow()
    {
        // Original movement (15 px steps), so the move is exactly -180. Precise movement is covered by the ship tests.
        var sim = new GameSimulation(new GameOptions { Collision = CollisionMode.Original }, new ScriptedRandom(SmallRollValue, 100));
        Advance(sim, 1, LeftHeld);
        Advance(sim, 562.5, LeftHeld);          // twelve steps: move -180

        Advance(sim, 1, FireHeld);

        Assert.Equal(209, sim.Shots.Single().X);    // 389 - 180
    }

    [Fact]
    public void Shot_MovesTwentyPixelsPerShotTick()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));
        Advance(sim, 1, FireHeld);

        Advance(sim, 15.625);
        Assert.Equal(315, sim.Shots.Single().Y);

        Advance(sim, 15.625);
        Assert.Equal(295, sim.Shots.Single().Y);
    }

    [Fact]
    public void Shot_IsRemovedOnceItPassesTheTop()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));
        Advance(sim, 1, FireHeld);

        Advance(sim, 1000);                     // 64 shot ticks, far more than the ~18 it takes to reach the top

        Assert.Empty(sim.Shots);
    }

    // --- Fire timers ----------------------------------------------------------------------------

    [Fact]
    public void HoldingFire_RepeatsEvery406Point25Ms()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));

        Advance(sim, 1, FireHeld);              // press: one shot at once
        Advance(sim, 1000, FireHeld);           // repeats at 406.25 and 812.5 ms

        Assert.Equal(3, sim.ShotsFired);
    }

    [Fact]
    public void PressDuringCooldown_IsIgnored()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));
        Advance(sim, 1, FireHeld);              // shot 1
        Advance(sim, 100);                      // released

        Advance(sim, 1, FireHeld);              // at 101 ms, inside the 312.5 ms cooldown

        Assert.Equal(1, sim.ShotsFired);
    }

    [Fact]
    public void PressAfterCooldown_FiresAgain_AndMultipleShotsAreAllowed()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));
        Advance(sim, 1, FireHeld);
        Advance(sim, 400);                      // released; cooldown over

        var events = Advance(sim, 1, FireHeld);

        Assert.Single(events.OfType<ShotFired>());
        Assert.Equal(2, sim.ShotsFired);        // no one-shot-at-a-time cap (gameplay-reference §6.1)
    }

    [Fact]
    public void Accuracy_IsTheIntegerPercentOfShotsFired()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 380));
        Advance(sim, 1, FireHeld);              // shot 1 hits the small rock near the top
        Advance(sim, 1000, FireHeld);           // shots 2 and 3 (repeats) hit nothing

        Assert.Equal((3, 1, 33), (sim.ShotsFired, sim.Hits, sim.Accuracy));   // 1*100/3
    }

    // --- Hits, both modes -----------------------------------------------------------------------

    [Theory]
    [InlineData(CollisionMode.Original)]
    [InlineData(CollisionMode.PreciseAabb)]
    public void Shot_DestroysASmallRock_AndScores(CollisionMode mode)
    {
        var sim = new GameSimulation(new GameOptions { Collision = mode }, new ScriptedRandom(SmallRollValue, 380));
        Advance(sim, 1, FireHeld);

        var events = StepUntil(sim, ev => ev.OfType<EnemyDestroyed>().Any(), 3000);

        var destroyed = events.OfType<EnemyDestroyed>().Single();
        Assert.Equal((EnemyType.SmallRock, 10), (destroyed.Type, destroyed.Points));
        Assert.Equal(10, sim.Progress.Score);
        Assert.Equal((1, 100), (sim.Hits, sim.Accuracy));
        Assert.Empty(sim.Shots);                // a hit removes the shot
        Assert.Empty(sim.Enemies);
    }

    [Theory]
    [InlineData(CollisionMode.PreciseAabb, true)]
    [InlineData(CollisionMode.Original, false)]
    public void LowRock_BottomAtOrBelowCyMinus155_IsShootableOnlyInPreciseMode(CollisionMode mode, bool expectHit)
    {
        // Rock.cpp:163: the original refuses rocks whose bottom is at or below cy-155 (= 355). Precise mode does not.
        var sim = new GameSimulation(new GameOptions { Collision = mode }, new ScriptedRandom(SmallRollValue, 150));
        // Hold left until the ship is at about -210, so the shot column is x ~179 (inside 150..200).
        // Looping on the ship's position works for both speeds (Original 15 px steps, Precise 5 px with acceleration).
        double elapsed = 1;
        Advance(sim, 1, LeftHeld);
        while (sim.Ship.Move > -210)
        {
            Advance(sim, 1, LeftHeld);
            elapsed += 1;
        }
        Advance(sim, 1);                        // release left
        elapsed += 1;
        Advance(sim, 9687.5 - elapsed);         // rock reaches y 310 (bottom 355) at t = 9687.5 ms
        Assert.Equal(310, sim.Enemies[0].Y);

        var events = new List<GameEvent>();
        events.AddRange(Advance(sim, 1, FireHeld));
        events.AddRange(Advance(sim, 100));

        Assert.Equal(expectHit, events.OfType<EnemyDestroyed>().Any(d => d.X == 150));
    }

    [Fact]
    public void BigRock_HitNearTheTop_SplitsIntoTwoHalves_AndScores15()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(BigRollValue, 300));
        Advance(sim, 1, FireHeld);              // shot at x 389 is inside the rock's 300..395

        var events = StepUntil(sim, ev => ev.OfType<RockSplit>().Any(), 3000);

        // The big rock is both destroyed (scored) and split: both events come from the same hit.
        var destroyed = events.OfType<EnemyDestroyed>().Single();
        Assert.Equal((EnemyType.BigRock, 15), (destroyed.Type, destroyed.Points));
        var split = events.OfType<RockSplit>().Single();
        Assert.Equal(destroyed.EnemyId, split.EnemyId);
        Assert.Equal(300, split.X);
        var left = sim.Enemies.Single(e => e.Split == SplitSide.Left);
        var right = sim.Enemies.Single(e => e.Split == SplitSide.Right);
        Assert.Equal((split.LeftHalfId, split.RightHalfId), (left.Id, right.Id));
        Assert.True(left.X <= 280 && right.X >= 320);   // created at x1 -20 / +20 (Rock.cpp:69-72)
        Assert.Equal((50, 40), (left.Definition.Width, left.HitHeight));   // half: 50 wide, hit height 40 (Rock.cpp:78)
        Assert.Equal(15, sim.Progress.Score);           // the big rock's own 15 points
    }

    // --- Misses ---------------------------------------------------------------------------------

    [Fact]
    public void RockReachingTheMissLine_CostsTwiceItsPoints_AndIsRemoved()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));

        var events = StepUntil(sim, ev => ev.OfType<EnemyMissed>().Any(), 20000, stepMs: 50);

        var miss = events.OfType<EnemyMissed>().Single();
        Assert.Equal((EnemyType.SmallRock, 20), (miss.Type, miss.Penalty));   // Rocks.cpp:72
        Assert.Equal(-20, sim.Progress.Score);                                 // scores may go negative
        Assert.Equal((1, 3), (sim.Progress.Misses, sim.Progress.Lives));
        Assert.DoesNotContain(sim.Enemies, e => e.Id == miss.EnemyId);
    }

    [Fact]
    public void Miss_IsCheckedBeforeTheRockMovesAgain()
    {
        // Rock.cpp:93 tests the bottom before the move: at y 435 (bottom 480) the next tick removes it
        // as a miss at y 435, rather than moving it to 436 first.
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));
        Advance(sim, 13593.75);                 // 435 ticks of 31.25 ms
        Assert.Equal(435, sim.Enemies[0].Y);

        var events = Advance(sim, 31.25);

        var miss = Assert.Single(events.OfType<EnemyMissed>());
        Assert.Equal(435, miss.Y);
    }

    [Fact]
    public void TwoHalvesReachingTheMissLineOnOneTick_CountAsTwoMisses()
    {
        // Big rock hit at y 290 with the ship moved to the left and then to the right (so the drifting halves
        // never meet the ship). Both halves share a y, so they miss on the same rock tick.
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(BigRollValue, 130));
        Advance(sim, 1, LeftHeld);
        Advance(sim, 562.5, LeftHeld);          // move -180: shot column x 209, inside 130..225
        Advance(sim, 1);
        Advance(sim, 8498);                     // t = 9062.5 ms: rock at y 290
        Assert.Equal(290, sim.Enemies[0].Y);

        var rightHeld = new InputState(false, true, false);
        var hitEvents = StepUntil(sim, ev => ev.OfType<RockSplit>().Any(), 3000, new InputState(false, true, true));
        Assert.Single(hitEvents.OfType<RockSplit>());

        var missEvents = StepUntil(sim, ev => ev.OfType<EnemyMissed>().Count() >= 2, 15000, rightHeld);

        Assert.Equal(2, missEvents.OfType<EnemyMissed>().Count());
        Assert.Equal((2, 3), (sim.Progress.Misses, sim.Progress.Lives));
        Assert.Equal(-25, sim.Progress.Score);  // +15 for the big rock, -20 for each half
    }

    // --- Ship movement -------------------------------------------------------------------------

    [Fact]
    public void Ship_MovesFifteenPixelsPerShipTick()
    {
        // Original mode: the 15 px / 46.875 ms steps. Precise mode is 5 px / 15.625 ms with acceleration.
        var sim = new GameSimulation(new GameOptions { Collision = CollisionMode.Original }, new ScriptedRandom(SmallRollValue, 100));
        Advance(sim, 1, LeftHeld);              // key goes down: the timer starts counting on the next update
        Advance(sim, 468.75, LeftHeld);         // ten 46.875 ms ticks

        Assert.Equal((-150, 206), (sim.Ship.Move, sim.Ship.Left));
    }

    [Fact]
    public void Ship_StopsAtTheLeftAndRightClamps()
    {
        var sim = new GameSimulation(new GameOptions(), new ScriptedRandom(SmallRollValue, 100));

        Advance(sim, 1, LeftHeld);
        Advance(sim, 3000, LeftHeld);           // reaches the clamp in about a second
        Assert.Equal(11, sim.Ship.Left);        // Guardian.cpp:556

        var rightHeld = new InputState(false, true, false);
        Advance(sim, 1, rightHeld);
        Advance(sim, 3000, rightHeld);
        Assert.Equal(701, sim.Ship.Left);       // Guardian.cpp:562, the +39 check
    }
}
