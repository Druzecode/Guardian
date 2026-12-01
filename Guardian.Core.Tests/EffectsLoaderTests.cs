using System.Numerics;
using System.Text.Json;
using Guardian.Core;
using Guardian.Core.Effects;

namespace Guardian.Core.Tests;

/// <summary>The effects.json loader, checked against the real Content/Data/effects.json. Spec: docs/effects-spec.md §2.</summary>
public class EffectsLoaderTests
{
    private static EffectsConfig Real() =>
        EffectsConfig.Load(Path.Combine(AppContext.BaseDirectory, "effects.json"));

    [Fact]
    public void Real_File_HasSchemaVersion1_AndReduceEffectsDefaults()
    {
        var cfg = Real();

        Assert.Equal(1, cfg.SchemaVersion);
        Assert.Equal((0.5f, false, false), (cfg.ReduceEffects.ParticleScale, cfg.ReduceEffects.Shake, cfg.ReduceEffects.ScreenFlash));
    }

    [Fact]
    public void Real_File_DefinesTheEmittersAndClassicFramesTheSpecNames()
    {
        var cfg = Real();

        Assert.Contains("explosion_core", cfg.Emitters.Keys);
        Assert.Contains("ship_sparks", cfg.Emitters.Keys);
        Assert.Contains("wipe_ring", cfg.Emitters.Keys);
        Assert.Equal(new[] { 50f, 30f, 50f }, cfg.ClassicFrames["explosion_enemy"].FrameMs);
        Assert.Equal(new[] { 50f, 50f, 50f, 80f }, cfg.ClassicFrames["explosion_ship"].FrameMs);
        Assert.Equal(new[] { 74, 74 }, cfg.ClassicFrames["explosion_ship"].Size);
    }

    [Fact]
    public void Real_File_TextureAcceptsAStringOrAList()
    {
        var cfg = Real();

        Assert.Equal(new[] { "fx_glow" }, cfg.Emitters["explosion_core"].Texture);
        Assert.Equal(new[] { "fx_debris_a", "fx_debris_b", "fx_debris_c" }, cfg.Emitters["rock_debris"].Texture);
    }

    [Fact]
    public void Real_File_EmitterFieldsAreParsed()
    {
        var sparks = Real().Emitters["explosion_sparks"];

        Assert.Equal("additive", sparks.Blend);
        Assert.True(sparks.IsAdditive);
        Assert.Equal("enemyCenter", sparks.Anchor);
        Assert.Equal(20, sparks.Count);
        Assert.Equal(new[] { 250f, 550f }, sparks.LifetimeMs);
        Assert.Equal(new[] { 80f, 260f }, sparks.Speed);
        Assert.True(sparks.AlignToVelocity);
        Assert.Equal(4, sparks.ColorRamp.Length);
    }

    [Fact]
    public void Real_File_SoundsAndClassicAudioAreParsed()
    {
        var cfg = Real();

        var music = cfg.Sounds["music_guardian"];
        Assert.True(music.IsMusic);
        Assert.Equal((true, 0.3f, "NewGame", "GameOver"), (music.Loop, music.DuckOnPause, music.StartOn, music.StopOn));
        Assert.Equal(3, cfg.Sounds["sfx_shot"].MaxVoices);
        Assert.Equal(4, cfg.Sounds["sfx_hit"].MaxVoices);
        Assert.True(cfg.ClassicAudio.SingleVoice);
        Assert.Equal(1f, cfg.ClassicAudio.VolumeScale);
    }

    [Fact]
    public void Real_File_EventResponsesAreParsed()
    {
        var cfg = Real();

        var destroyed = cfg.GetResponse(nameof(EnemyDestroyed), classic: false)!;
        Assert.Equal(4, destroyed.EmittersByType!.Count);
        Assert.All(new[] { "SmallRock", "BigRock", "Comet", "Alien" }, t => Assert.True(destroyed.EmittersByType.ContainsKey(t)));
        Assert.Equal("+{Points}", destroyed.Hud!.Single(h => h.Id == "floating_score").Text);

        var shipHit = cfg.GetResponse(nameof(ShipHit), classic: false)!;
        Assert.Equal(40f, shipHit.PerEnemy!.StaggerMs);
        Assert.Equal("distanceToShip", shipHit.PerEnemy.Order);
        Assert.Equal(6f, shipHit.Shake!.AmplitudePx);

        Assert.Equal("explosion_ship", cfg.GetResponse(nameof(ShipHit), classic: true)!.Frames);
        Assert.Equal("stop", cfg.GetResponse(nameof(GameOver), classic: false)!.Music);
    }

    [Fact]
    public void Real_File_ShipRespawnedBlinkIsParsed()
    {
        var blink = Real().GetResponse(nameof(ShipRespawned), classic: false)!.ShipEffect!;

        Assert.Equal("invulnerable_blink", blink.Id);
        Assert.Equal((1500f, 8f), (blink.DurationMs, blink.Hz));
        Assert.Equal(new[] { 0.4f, 1f }, blink.Alpha);
        Assert.Null(Real().GetResponse(nameof(ShipRespawned), classic: true)!.ShipEffect);   // classic has no blink
    }

    [Fact]
    public void Real_File_LevelUpSoundIsSkippedWhenAnExtraLifeArrivesTheSameTick()
    {
        var sound = Real().GetResponse(nameof(LevelReached), classic: false)!.Sound!;

        Assert.Equal("sfx_level_up", sound.Id);
        Assert.Equal(new[] { "ExtraLife" }, sound.SkipIfSameTick);
    }

    [Fact]
    public void ShipEffect_AndSkipRule_ParseFromInlineJson_WithDefaults()
    {
        const string json = """
            {
              "events": {
                "ShipRespawned": { "modern": { "shipEffect": { "id": "invulnerable_blink", "durationMs": 900 } } },
                "ShotFired": { "modern": { "sound": { "id": "sfx_shot", "skipIfSameTick": ["ShipHit", "GameOver"] } } }
              }
            }
            """;

        var cfg = EffectsConfig.Parse(json);

        var blink = cfg.GetResponse(nameof(ShipRespawned), classic: false)!.ShipEffect!;
        Assert.Equal((900f, 8f), (blink.DurationMs, blink.Hz));              // Hz defaults to 8
        Assert.Equal(new[] { 0.4f, 1f }, blink.Alpha);                       // alpha defaults to [0.4, 1]
        Assert.Equal(new[] { "ShipHit", "GameOver" }, cfg.GetResponse(nameof(ShotFired), classic: false)!.Sound!.SkipIfSameTick);
    }

    [Fact]
    public void GetResponse_ForAnUnknownEvent_IsNull()
    {
        Assert.Null(Real().GetResponse("NoSuchEvent", classic: false));
    }

    [Fact]
    public void Parse_AcceptsCommentsAndTrailingCommas()
    {
        const string json = """
            {
              // a comment
              "schemaVersion": 2,
              "emitters": { "dot": { "texture": "fx_spark", "count": 3, }, },
            }
            """;

        var cfg = EffectsConfig.Parse(json);

        Assert.Equal(2, cfg.SchemaVersion);
        Assert.Equal(3, cfg.Emitters["dot"].Count);
    }

    [Fact]
    public void Parse_UnknownFields_AreIgnored()
    {
        var cfg = EffectsConfig.Parse("{\"schemaVersion\":1,\"futureField\":{\"x\":1},\"emitters\":{}}");

        Assert.Equal(1, cfg.SchemaVersion);
        Assert.Empty(cfg.Emitters);
    }

    [Fact]
    public void Parse_MissingFieldsTakeTheDocumentedDefaults()
    {
        var cfg = EffectsConfig.Parse("{\"emitters\":{\"dot\":{\"texture\":\"fx_spark\"}}}");

        var e = cfg.Emitters["dot"];
        Assert.Equal((1, "alpha", "enemyCenter", 0f), (e.Count, e.Blend, e.Anchor, e.Gravity));
        Assert.Equal(new[] { 100f, 100f }, e.LifetimeMs);
        Assert.False(e.IsAdditive);
    }

    [Fact]
    public void Parse_MalformedJson_Throws()
    {
        Assert.Throws<JsonException>(() => EffectsConfig.Parse("{ not json"));
    }

    [Fact]
    public void Load_MissingFile_Throws()
    {
        Assert.ThrowsAny<IOException>(() => EffectsConfig.Load(Path.Combine(AppContext.BaseDirectory, "nope.json")));
    }

    [Fact]
    public void Emitter_RampIsParsedOnceFromTheStrings()
    {
        var e = Real().Emitters["muzzle_flash"];

        var first = e.Ramp.Evaluate(0f);
        Assert.Same(e.Ramp, e.Ramp);            // cached, not re-parsed
        Assert.Equal(1f, first.W);              // "#FFF4E0FF" starts opaque
    }
}

/// <summary>Colour ramp parsing and interpolation. Spec: docs/effects-spec.md §2.1 colorRamp.</summary>
public class ColorRampTests
{
    [Fact]
    public void ParseHex_SixDigits_AreOpaque()
    {
        var c = ColorRamp.ParseHex("#FF8000");

        Assert.Equal(1f, c.W);
        Assert.Equal(1f, c.X, 4);
        Assert.Equal(128f / 255f, c.Y, 4);
        Assert.Equal(0f, c.Z, 4);
    }

    [Fact]
    public void ParseHex_EightDigits_CarryAlpha_AndWorkWithoutTheHash()
    {
        var c = ColorRamp.ParseHex("3CFF6E80");

        Assert.Equal(128f / 255f, c.W, 4);
        Assert.Equal(60f / 255f, c.X, 4);
    }

    [Theory]
    [InlineData("#FFF")]
    [InlineData("#FFFFFFF")]
    [InlineData("#GG0000")]
    public void ParseHex_BadInput_Throws(string bad)
    {
        Assert.ThrowsAny<FormatException>(() => ColorRamp.ParseHex(bad));
    }

    [Fact]
    public void Constructor_WithNoStops_Throws()
    {
        Assert.Throws<ArgumentException>(() => new ColorRamp(new List<Vector4>()));
    }

    [Fact]
    public void SingleStop_IsConstantEverywhere()
    {
        var ramp = new ColorRamp([new Vector4(0.2f, 0.4f, 0.6f, 0.8f)]);

        Assert.Equal(new Vector4(0.2f, 0.4f, 0.6f, 0.8f), ramp.Evaluate(0.3f));
        Assert.Equal(new Vector4(0.2f, 0.4f, 0.6f, 0.8f), ramp.Evaluate(1f));
    }

    [Fact]
    public void TwoStops_InterpolateLinearly()
    {
        var ramp = ColorRamp.Parse(["#000000FF", "#FFFFFFFF"]);

        Assert.Equal(0f, ramp.Evaluate(0f).X, 4);
        Assert.Equal(0.5f, ramp.Evaluate(0.5f).X, 4);
        Assert.Equal(1f, ramp.Evaluate(1f).X, 4);
    }

    [Fact]
    public void ThreeStops_AreSpreadEvenly()
    {
        var ramp = ColorRamp.Parse(["#000000FF", "#FF0000FF", "#00FF00FF"]);

        Assert.Equal(1f, ramp.Evaluate(0.5f).X, 4);     // the middle stop sits exactly at t = 0.5
        Assert.Equal(0.5f, ramp.Evaluate(0.25f).X, 4);  // halfway between stops 1 and 2
        Assert.Equal(0.5f, ramp.Evaluate(0.75f).Y, 4);  // halfway between stops 2 and 3
    }

    [Fact]
    public void Evaluate_ClampsOutsideZeroToOne()
    {
        var ramp = ColorRamp.Parse(["#000000FF", "#FFFFFFFF"]);

        Assert.Equal(0f, ramp.Evaluate(-5f).X, 4);
        Assert.Equal(1f, ramp.Evaluate(7f).X, 4);
    }

    [Fact]
    public void Alpha_IsInterpolatedStraightNotPremultiplied()
    {
        var ramp = ColorRamp.Parse(["#FFFFFF00", "#FFFFFFFF"]);

        var mid = ramp.Evaluate(0.5f);
        Assert.Equal(0.5f, mid.W, 4);
        Assert.Equal(1f, mid.X, 4);             // colour is not darkened by the alpha
    }
}

/// <summary>Placeholder filling for effect text. Spec: docs/effects-spec.md §2.2 ("{Points}", "{Penalty}", "{NewLevel}").</summary>
public class EffectTextTests
{
    [Fact]
    public void Fill_ReplacesAPlaceholder_FromTheEventProperty()
    {
        var e = new EnemyDestroyed(1, EnemyType.SmallRock, 0, 0, 10);

        Assert.Equal("+10", EffectText.Fill("+{Points}", e));
    }

    [Fact]
    public void Fill_ReplacesSeveralPlaceholders()
    {
        var e = new LevelReached(4);

        Assert.Equal("LEVEL 4 (4)", EffectText.Fill("LEVEL {NewLevel} ({NewLevel})", e));
    }

    [Fact]
    public void Fill_LeavesUnknownPlaceholdersAlone()
    {
        var e = new LevelReached(4);

        Assert.Equal("{Nope} 4", EffectText.Fill("{Nope} {NewLevel}", e));
    }

    [Fact]
    public void Fill_WithNoPlaceholders_ReturnsTheTemplateUnchanged()
    {
        Assert.Equal("+1 LIFE", EffectText.Fill("+1 LIFE", new LevelReached(4)));
    }

    [Fact]
    public void Fill_UsesTheEventsOwnValues_ForNegativePenalties()
    {
        var e = new EnemyMissed(7, EnemyType.Comet, 100, 435, 60);

        Assert.Equal("-60", EffectText.Fill("-{Penalty}", e));
    }
}
