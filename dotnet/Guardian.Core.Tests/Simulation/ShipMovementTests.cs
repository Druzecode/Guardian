using Guardian.Core;
using static Guardian.Core.Tests.Simulation.SimKit;

namespace Guardian.Core.Tests.Simulation;

/// <summary>
/// Ship movement. Precise (default): 5 px per 15.625 ms tick, accelerating while the same arrow is held.
/// Original: 15 px per 46.875 ms, no acceleration. Spec: E11 brief; docs/port-design.md "Ship movement".
/// Windows of ten ticks (156.25 ms) are used so that each window covers a whole number of ticks.
/// </summary>
public class ShipMovementTests
{
    private static readonly InputState LeftHeld = new(true, false, false);
    private static readonly InputState RightHeld = new(false, true, false);
    private static readonly InputState NoInput = default;

    /// <summary>Precise base step per tick (px). Not a GameConfig constant yet.</summary>
    private const int PreciseStepPx = 5;

    private static readonly double Ten = 10 * GameConfig.TimerTickMs;      // 156.25 ms
    private static readonly double Five = 5 * GameConfig.TimerTickMs;      // 78.125 ms

    private static GameSimulation Precise() =>
        new(new GameOptions(), new ScriptedRandom(SmallRollValue, 300));

    private static GameSimulation Original() =>
        new(new GameOptions { Collision = CollisionMode.Original }, new ScriptedRandom(SmallRollValue, 300));

    /// <summary>Signed distance the ship moved during one update (positive = right).</summary>
    private static int Moved(GameSimulation sim, double ms, InputState input)
    {
        int before = sim.Ship.Move;
        Advance(sim, ms, input);
        return sim.Ship.Move - before;
    }

    /// <summary>Moves the ship right of centre (about +90 px) so a long hold to the left stays inside the clamps.</summary>
    private static void StartRightOfCentre(GameSimulation sim)
    {
        Advance(sim, 1, RightHeld);
        Advance(sim, 300, RightHeld);
        Advance(sim, 1, NoInput);
    }

    // --- Base speed (Precise) ----------------------------------------------------------------

    [Fact]
    public void Press_StepsImmediately_InPreciseMode()
    {
        var sim = Precise();

        Advance(sim, 1, LeftHeld);

        Assert.Equal(-PreciseStepPx, sim.Ship.Move);
    }

    [Fact]
    public void BaseSpeed_IsFivePixelsPerTick_SoTenTicksMoveFifty()
    {
        var sim = Precise();
        Advance(sim, 1, LeftHeld);

        int moved = Moved(sim, Ten, LeftHeld);

        Assert.Equal(-50, moved);               // 320 px/s base
    }

    [Fact]
    public void Distance_AfterAGivenTime_GrowsLinearlyAtBaseSpeed()
    {
        var sim = Precise();
        Advance(sim, 1, LeftHeld);

        int first = Moved(sim, Ten, LeftHeld);
        int second = Moved(sim, Ten, LeftHeld);

        Assert.Equal((-50, -50), (first, second));
    }

    // --- Acceleration (Precise only) ---------------------------------------------------------

    [Fact]
    public void NoAcceleration_BeforeTheDelay()
    {
        var sim = Precise();
        Advance(sim, 1, LeftHeld);

        // Hold reaches about 300 ms, before ShipAccelDelayMs (350): still base speed.
        int moved = Moved(sim, GameConfig.ShipAccelDelayMs - 50, LeftHeld);

        Assert.InRange(-moved, 90, 100);        // 19 ticks x 5 px = 95; accelerating would be far more
    }

    [Fact]
    public void Ramp_IncreasesFromTheDelayUntilFullSpeed()
    {
        // Hold windows of 156.25 ms: the first two are before the delay, then the ramp, which is full after 800 ms.
        var sim = Precise();
        StartRightOfCentre(sim);
        Advance(sim, 1, LeftHeld);

        int w0 = -Moved(sim, Ten, LeftHeld);
        int w1 = -Moved(sim, Ten, LeftHeld);
        int w2 = -Moved(sim, Ten, LeftHeld);
        int w3 = -Moved(sim, Ten, LeftHeld);

        Assert.InRange(w0, 45, 55);             // hold ~1..157 ms: base
        Assert.InRange(w1, 45, 55);             // hold ~157..313 ms: base
        Assert.True(w2 > w1, $"ramp should be under way by {w2}");
        Assert.True(w3 > w2, $"ramp should keep rising: {w2} then {w3}");
    }

    [Fact]
    public void FullSpeed_AfterTheDelayPlusRamp_IsTwiceBase()
    {
        var sim = Precise();
        StartRightOfCentre(sim);
        Advance(sim, 1, LeftHeld);
        Advance(sim, GameConfig.ShipAccelDelayMs + GameConfig.ShipAccelRampMs, LeftHeld);   // 800 ms of hold

        int moved = -Moved(sim, Five, LeftHeld);

        // Five ticks at 5 px x ShipAccelMaxMultiplier (2.0) = 50 px.
        Assert.InRange(moved, 45, 55);
    }

    [Fact]
    public void FullSpeed_ReachesTheSameMultiplierForTheRamp_ToItsEnd()
    {
        // A window that ends at full speed must not overshoot: the multiplier stops at ShipAccelMaxMultiplier.
        var sim = Precise();
        StartRightOfCentre(sim);
        Advance(sim, 1, LeftHeld);
        // 900 ms of hold covers about 392 px (350 ms at 1x, then 675 px-ms of ramp, then 100 ms at 2x), which
        // leaves the ship about 65 px from the clamp. A longer hold would pin it there and the window would move 0.
        Advance(sim, GameConfig.ShipAccelDelayMs + GameConfig.ShipAccelRampMs + 100, LeftHeld);

        double three = 3 * GameConfig.TimerTickMs;   // 46.875 ms: 3 ticks at 5 px x 2 = 30 px
        int moved = -Moved(sim, three, LeftHeld);

        Assert.InRange(moved, 25, 35);          // still 2x, not more
        Assert.Equal(2.0, GameConfig.ShipAccelMaxMultiplier);
    }

    // --- Reset on release and reversal -------------------------------------------------------

    [Fact]
    public void Release_ResetsTheMultiplierToOne()
    {
        var sim = Precise();
        StartRightOfCentre(sim);
        Advance(sim, 1, LeftHeld);
        Advance(sim, GameConfig.ShipAccelDelayMs + GameConfig.ShipAccelRampMs, LeftHeld);   // fully accelerated

        Advance(sim, 50, NoInput);              // released
        Advance(sim, 1, LeftHeld);              // pressed again: a new hold
        int moved = -Moved(sim, Ten, LeftHeld);

        Assert.InRange(moved, 45, 55);          // base again, not 100
    }

    [Fact]
    public void Reversal_ResetsTheMultiplierToOne()
    {
        var sim = Precise();
        StartRightOfCentre(sim);
        Advance(sim, 1, LeftHeld);
        Advance(sim, GameConfig.ShipAccelDelayMs + GameConfig.ShipAccelRampMs, LeftHeld);   // fully accelerated

        Advance(sim, 1, RightHeld);             // direction change: immediate step, new hold
        int moved = Moved(sim, Ten, RightHeld);

        Assert.InRange(moved, 45, 55);          // base again, not 100
    }

    // --- Clamps ----------------------------------------------------------------------------

    [Fact]
    public void AtFullSpeed_LeftStillStopsAtEleven()
    {
        var sim = Precise();
        Advance(sim, 1, LeftHeld);

        Advance(sim, 3000, LeftHeld);           // far more than the 345 px to the clamp

        Assert.Equal(11, sim.Ship.Left);        // Guardian.cpp:556
    }

    [Fact]
    public void AtFullSpeed_RightStillStopsAtSevenHundredAndOne()
    {
        var sim = Precise();
        Advance(sim, 1, RightHeld);

        Advance(sim, 3000, RightHeld);

        Assert.Equal(701, sim.Ship.Left);       // Guardian.cpp:562
    }

    // --- Pause ------------------------------------------------------------------------------

    [Fact]
    public void Pause_FreezesTheHoldTimer()
    {
        var sim = Precise();
        StartRightOfCentre(sim);
        Advance(sim, 1, LeftHeld);
        Advance(sim, 500, LeftHeld);            // hold reaches about 500 ms: the ramp is part way up

        sim.TogglePause();
        Advance(sim, 5000, LeftHeld);           // paused: nothing moves, and the hold timer must not run
        sim.TogglePause();

        int moved = -Moved(sim, Ten, LeftHeld);
        // Ramp multiplier over hold 500..656 ms averages about 1.5 (75 px). If the timer had run for 5 s
        // it would already be at 2.0 (100 px).
        Assert.InRange(moved, 65, 85);
    }

    [Fact]
    public void Pause_DoesNotMoveTheShip()
    {
        var sim = Precise();
        Advance(sim, 1, LeftHeld);
        int before = sim.Ship.Move;

        sim.TogglePause();
        Advance(sim, 2000, LeftHeld);

        Assert.Equal(before, sim.Ship.Move);
    }

    // --- Death and respawn ------------------------------------------------------------------

    [Fact]
    public void ShipHitAndRespawn_ResetsTheMultiplier()
    {
        var sim = Precise();
        StartRightOfCentre(sim);
        Advance(sim, 1, LeftHeld);
        Advance(sim, GameConfig.ShipAccelDelayMs + GameConfig.ShipAccelRampMs, LeftHeld);   // fully accelerated
        Advance(sim, 1, NoInput);

        sim.AddEnemyForTest(EnemyType.SmallRock, sim.Ship.Left + 10, 330);   // overlaps the ship in its band
        var hit = Advance(sim, 31.25, NoInput);
        Assert.Contains(hit, e => e is ShipHit);
        Advance(sim, 1200, NoInput);            // respawn

        Advance(sim, 1, LeftHeld);
        int moved = -Moved(sim, Ten, LeftHeld);
        Assert.InRange(moved, 45, 55);          // the new hold starts at 1.0, not 2.0
    }

    // --- Original mode ----------------------------------------------------------------------

    [Fact]
    public void Original_PressDoesNotStepImmediately()
    {
        var sim = Original();

        Advance(sim, 1, LeftHeld);

        Assert.Equal(0, sim.Ship.Move);         // the timer starts on the next update (unchanged)
    }

    [Fact]
    public void Original_MovesFifteenPixelsPerShipTick_WithNoAcceleration()
    {
        var sim = Original();
        Advance(sim, 1, LeftHeld);              // the press does not step in Original mode

        int moved = Moved(sim, 1000, LeftHeld); // 21 whole ticks of 46.875 ms (984.4 ms)

        Assert.Equal(-315, moved);              // 21 x 15 px
        Assert.Equal(-15, -GameConfig.ShipStepPx);
        Assert.Equal(46.875, GameConfig.ShipTickMs, 3);
    }

    [Fact]
    public void Original_IsNotAffectedByHoldTime()
    {
        var sim = Original();
        Advance(sim, 1, RightHeld);
        Advance(sim, 1000, RightHeld);          // +315: leaves room to come back without the clamp
        Advance(sim, 1, LeftHeld);              // reverse: no acceleration state carries over

        Assert.Equal(-315, Moved(sim, 1000, LeftHeld));

        // Deep into the hold the rate is still 15 px per tick: 500 ms is 10 or 11 ticks, never ramped.
        Assert.InRange(-Moved(sim, 500, LeftHeld), 150, 165);
    }
}
