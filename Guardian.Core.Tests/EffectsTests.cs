using System.Numerics;
using Guardian.Core.Effects;

namespace Guardian.Core.Tests;

public class EffectsTests
{
    private static EffectsConfig Config() =>
        EffectsConfig.Load(Path.Combine(AppContext.BaseDirectory, "effects.json"));

    private static IEnumerable<string> EventNames() =>
        typeof(GameEvent).Assembly.GetTypes()
            .Where(t => t.IsSubclassOf(typeof(GameEvent)) && !t.IsAbstract)
            .Select(t => t.Name);

    [Fact]
    public void EveryGameEvent_HasAnEntryInBothModes()
    {
        var cfg = Config();
        // FieldCleared is consumed by ShipHit's perEnemy list rather than having a response of its own.
        foreach (string name in EventNames().Where(n => n != nameof(FieldCleared)))
        {
            Assert.True(cfg.Events.ContainsKey(name), $"no effects entry for {name}");
            Assert.NotNull(cfg.GetResponse(name, classic: false));
            Assert.NotNull(cfg.GetResponse(name, classic: true));
        }
    }

    [Fact]
    public void EveryReference_ResolvesToADefinition()
    {
        var cfg = Config();
        foreach (var r in cfg.Events.Values.SelectMany(e => new[] { e.Modern, e.Classic }).OfType<EventResponse>())
        {
            var emitters = (r.Emitters ?? []).Concat(r.EmittersByType?.Values.SelectMany(x => x) ?? []).Concat(r.PerEnemy?.Emitters ?? []);
            foreach (string id in emitters) Assert.True(cfg.Emitters.ContainsKey(id), $"emitter {id}");
            if (r.Frames is not null) Assert.True(cfg.ClassicFrames.ContainsKey(r.Frames), $"frames {r.Frames}");
            if (r.Sound is not null) Assert.True(cfg.Sounds.ContainsKey(r.Sound.Id), $"sound {r.Sound.Id}");
        }
    }

    [Fact]
    public void Loader_ReadsEmitterFields()
    {
        var cfg = Config();
        var debris = cfg.Emitters["rock_debris"];
        Assert.Equal(3, debris.Texture.Length);                    // list form
        Assert.Equal(["fx_glow"], cfg.Emitters["muzzle_flash"].Texture);   // string form
        Assert.True(cfg.Emitters["explosion_core"].IsAdditive);
        Assert.False(debris.IsAdditive);
        Assert.True(cfg.Sounds["music_guardian"].IsMusic);
    }

    [Fact]
    public void ColorRamp_ParsesAndInterpolates()
    {
        var ramp = ColorRamp.Parse(["#FF0000FF", "#0000FF00"]);
        Assert.Equal(new Vector4(1, 0, 0, 1), ramp.Evaluate(0));
        Assert.Equal(new Vector4(0, 0, 1, 0), ramp.Evaluate(1));
        var mid = ramp.Evaluate(0.5f);
        Assert.Equal(0.5f, mid.X, 3);
        Assert.Equal(0.5f, mid.W, 3);
        Assert.Equal(1f, ColorRamp.ParseHex("#112233").W);          // no alpha = opaque
        Assert.Throws<FormatException>(() => ColorRamp.ParseHex("#12"));
    }

    [Fact]
    public void Particles_SpawnUpdateAndExpire_WithinCapacity()
    {
        var cfg = Config();
        var ps = new ParticleSystem(400, new Random(1));
        var sparks = cfg.Emitters["explosion_sparks"];             // 20 particles, up to 550 ms

        Assert.Equal(20, ps.Spawn(sparks, Vector2.Zero));
        Assert.Equal(10, ps.Spawn(sparks, Vector2.Zero, 0.5f));    // reduce-effects scale
        Assert.Equal(30, ps.Count);
        ps.Update(0.1f);
        Assert.Equal(30, ps.Count);
        ps.Update(1f);                                             // past every lifetime
        Assert.Equal(0, ps.Count);

        for (int i = 0; i < 30; i++) ps.Spawn(sparks, Vector2.Zero);   // 600 requested
        Assert.Equal(400, ps.Count);                                   // capped; the rest is dropped
        Assert.Equal(0, ps.Spawn(sparks, Vector2.Zero));
    }

    [Fact]
    public void WorstCase_ShipHitFitsTheParticleBudget()
    {
        var cfg = Config();
        int Count(string id) => cfg.Emitters[id].Count;
        var hit = cfg.GetResponse("ShipHit", classic: false)!;
        int total = hit.Emitters!.Sum(Count) + 12 * hit.PerEnemy!.Emitters.Sum(Count);   // 12 enemies on screen
        Assert.True(total <= 400, $"ShipHit would spawn {total}");
    }

    [Fact]
    public void ScreenShake_DecaysAndStronger_Wins()
    {
        var shake = new ScreenShake(new Random(1));
        shake.Trigger(6, 250);
        shake.Update(0.01f);
        Assert.True(shake.IsActive);
        shake.Trigger(2, 120);                                     // weaker: ignored
        shake.Update(0.3f);
        Assert.False(shake.IsActive);
        Assert.Equal(Vector2.Zero, shake.Offset);
    }

    [Fact]
    public void EffectText_FillsEventProperties()
    {
        Assert.Equal("+15", EffectText.Fill("+{Points}", new EnemyDestroyed(1, EnemyType.BigRock, 0, 0, 15)));
        Assert.Equal("-20", EffectText.Fill("-{Penalty}", new EnemyMissed(1, EnemyType.SmallRock, 0, 0, 20)));
        Assert.Equal("LEVEL 3", EffectText.Fill("LEVEL {NewLevel}", new LevelReached(3)));
        Assert.Equal("{Nope}", EffectText.Fill("{Nope}", new LevelReached(3)));
    }
}
