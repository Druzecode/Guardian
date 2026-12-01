using System.Numerics;
using Guardian.Core.Effects;

namespace Guardian.Core.Tests;

/// <summary>The particle pool: capacity, expiry, no growth. Spec: docs/effects-spec.md §3 (global live limit 400).</summary>
public class ParticleSystemTests
{
    private static EmitterDef Burst(int count, float lifeMs = 100, float[]? speed = null, float gravity = 0) => new()
    {
        Texture = ["fx_spark"],
        Count = count,
        LifetimeMs = [lifeMs, lifeMs],
        Speed = speed ?? [0, 0],
        AngleDeg = [0, 360],
        Gravity = gravity,
        Scale = [1, 1],
    };

    private static ParticleSystem Pool(int capacity = 400) => new(capacity, new Random(1));

    [Fact]
    public void Spawn_CreatesCountParticles_AndReturnsHowManyWereMade()
    {
        var ps = Pool();

        int made = ps.Spawn(Burst(20), Vector2.Zero);

        Assert.Equal((20, 20), (made, ps.Count));
    }

    [Fact]
    public void Capacity_IsTheConstructorArgument()
    {
        Assert.Equal(400, Pool().Capacity);
        Assert.Equal(5, Pool(5).Capacity);
    }

    [Fact]
    public void PoolCap_NeverExceeds400_AndLaterSpawnsAreDropped()
    {
        var ps = Pool();

        for (int i = 0; i < 20; i++) ps.Spawn(Burst(20), Vector2.Zero);   // 400 requested in total
        int extra = ps.Spawn(Burst(20), Vector2.Zero);

        Assert.Equal((400, 0), (ps.Count, extra));
    }

    [Fact]
    public void WhenNearlyFull_ASpawnIsTruncatedToTheRoom()
    {
        var ps = Pool();
        ps.Spawn(Burst(395), Vector2.Zero);

        int made = ps.Spawn(Burst(20), Vector2.Zero);

        Assert.Equal((5, 400), (made, ps.Count));
    }

    [Fact]
    public void Particles_ExpireAfterTheirLifetime()
    {
        var ps = Pool();
        ps.Spawn(Burst(3, lifeMs: 100), Vector2.Zero);

        ps.Update(0.05f);
        Assert.Equal(3, ps.Count);

        ps.Update(0.06f);                       // 110 ms in total
        Assert.Equal(0, ps.Count);
    }

    [Fact]
    public void SteadyChurn_DoesNotGrowThePool()
    {
        var ps = Pool();
        var emitter = Burst(10, lifeMs: 100);   // about six frames alive at 60 Hz

        int maxSeen = 0;
        for (int frame = 0; frame < 1000; frame++)
        {
            ps.Spawn(emitter, Vector2.Zero);
            ps.Update(1f / 60f);
            maxSeen = Math.Max(maxSeen, ps.Count);
        }

        Assert.True(maxSeen <= 80, $"pool grew to {maxSeen}");
        ps.Update(10f);
        Assert.Equal(0, ps.Count);
    }

    [Fact]
    public void Clear_EmptiesThePool()
    {
        var ps = Pool();
        ps.Spawn(Burst(50), Vector2.Zero);

        ps.Clear();

        Assert.Equal(0, ps.Count);
    }

    [Fact]
    public void Expiry_KeepsTheSurvivorsState_WhenAnotherParticleIsRemoved()
    {
        var ps = Pool();
        ps.Spawn(Burst(1, lifeMs: 100), Vector2.Zero);    // expires first
        ps.Spawn(Burst(1, lifeMs: 500), Vector2.Zero);    // swapped in when the first is removed

        ps.Update(0.2f);

        var survivor = Assert.Single(Enumerable.Range(0, ps.Count).Select(i => ps[i]));
        Assert.Equal(0.5f, survivor.Life, 4);
        Assert.Equal(0.2f, survivor.Age, 4);
    }

    [Fact]
    public void Gravity_BendsTheVelocityDownward()
    {
        var ps = Pool();
        ps.Spawn(Burst(1, lifeMs: 1000, gravity: 100), Vector2.Zero);

        ps.Update(0.1f);

        Assert.Equal(10f, ps[0].Velocity.Y, 3);   // 100 px/s^2 for 0.1 s
        Assert.Equal(1f, ps[0].Position.Y, 3);    // then moves by velocity * dt
    }

    [Fact]
    public void Speed_AndAngle_SetTheInitialVelocity()
    {
        var ps = Pool();
        var def = Burst(1, lifeMs: 1000, speed: [100, 100]);
        def.AngleDeg = [0, 0];                    // 0 = right

        ps.Spawn(def, Vector2.Zero);

        Assert.Equal((100f, 0f), (ps[0].Velocity.X, ps[0].Velocity.Y));
    }

    [Fact]
    public void Lifetime_IsRandomWithinItsRange()
    {
        var ps = Pool();
        var def = Burst(200);
        def.LifetimeMs = [100, 300];

        ps.Spawn(def, Vector2.Zero);

        for (int i = 0; i < ps.Count; i++)
            Assert.InRange(ps[i].Life, 0.1f, 0.3f);
    }

    [Fact]
    public void Texture_IsPickedFromTheList_WhenThereIsMoreThanOne()
    {
        var ps = Pool();
        var def = Burst(60);
        def.Texture = ["fx_debris_a", "fx_debris_b", "fx_debris_c"];

        ps.Spawn(def, Vector2.Zero);

        var names = Enumerable.Range(0, ps.Count).Select(i => ps[i].TextureName).Distinct().ToList();
        Assert.All(names, n => Assert.Contains(n, def.Texture));
        Assert.True(names.Count > 1);
    }

    [Fact]
    public void ScaleAndColor_InterpolateOverTheLifetime()
    {
        var ps = Pool();
        var def = Burst(1, lifeMs: 200);
        def.Scale = [1f, 0.3f];
        def.ColorRamp = ["#FFFFFFFF", "#FFFFFF00"];

        ps.Spawn(def, Vector2.Zero);
        ps.Update(0.1f);                          // halfway

        Assert.Equal(0.65f, ps[0].Scale, 3);
        Assert.Equal(0.5f, ps[0].Color.W, 3);
    }

    [Fact]
    public void ReduceEffects_ScalesCountByCeiling()
    {
        var ps = Pool();

        Assert.Equal(10, ps.Spawn(Burst(20), Vector2.Zero, countScale: 0.5f));
        Assert.Equal(1, ps.Spawn(Burst(1), Vector2.Zero, countScale: 0.5f));   // ceil(0.5) = 1: small bursts keep one particle
    }
}

/// <summary>Screen shake: linear decay, strongest request wins. Spec: docs/effects-spec.md §2.2 (shake).</summary>
public class ScreenShakeTests
{
    private static ScreenShake Shake() => new(new Random(7));

    [Fact]
    public void Starts_Inactive_WithNoOffset()
    {
        var s = Shake();

        Assert.False(s.IsActive);
        Assert.Equal(System.Numerics.Vector2.Zero, s.Offset);
    }

    [Fact]
    public void Trigger_ActivatesTheShake()
    {
        var s = Shake();

        s.Trigger(6, 250);

        Assert.True(s.IsActive);
    }

    [Fact]
    public void Shake_ExpiresAfterItsDuration_AndTheOffsetIsZero()
    {
        var s = Shake();
        s.Trigger(6, 250);

        s.Update(0.3f);

        Assert.False(s.IsActive);
        Assert.Equal(System.Numerics.Vector2.Zero, s.Offset);
    }

    [Fact]
    public void Offset_StaysWithinTheDecayingAmplitude()
    {
        var s = Shake();
        s.Trigger(6, 250);

        float elapsed = 0;
        for (int i = 0; i < 200 && s.IsActive; i++)
        {
            s.Update(0.001f);
            elapsed += 0.001f;
            float bound = 6f * Math.Max(0, 1f - elapsed / 0.25f) + 1e-3f;
            Assert.True(Math.Abs(s.Offset.X) <= bound && Math.Abs(s.Offset.Y) <= bound,
                $"offset {s.Offset} exceeds {bound} at {elapsed}s");
        }
    }

    [Fact]
    public void WeakerRequest_DuringAStrongerShake_IsIgnored()
    {
        var s = Shake();
        s.Trigger(6, 250);

        s.Trigger(2, 500);                        // weaker and longer: ignored, so it still ends at 250 ms
        s.Update(0.3f);

        Assert.False(s.IsActive);
    }

    [Fact]
    public void StrongerRequest_ReplacesTheCurrentShake()
    {
        var s = Shake();
        s.Trigger(2, 100);

        s.Trigger(6, 300);                        // stronger: replaces, so it runs its full 300 ms
        s.Update(0.2f);

        Assert.True(s.IsActive);
    }

    [Theory]
    [InlineData(0f, 100f)]
    [InlineData(5f, 0f)]
    [InlineData(-1f, 100f)]
    public void ZeroOrNegativeRequests_AreIgnored(float amplitude, float durationMs)
    {
        var s = Shake();

        s.Trigger(amplitude, durationMs);

        Assert.False(s.IsActive);
    }

    [Fact]
    public void Clear_StopsTheShakeImmediately()
    {
        var s = Shake();
        s.Trigger(6, 250);
        s.Update(0.01f);

        s.Clear();

        Assert.False(s.IsActive);
        Assert.Equal(System.Numerics.Vector2.Zero, s.Offset);
    }
}
