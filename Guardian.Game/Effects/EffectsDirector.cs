using FontStashSharp;
using Guardian.Core;
using Guardian.Core.Effects;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;
using Vec2 = System.Numerics.Vector2;

namespace Guardian.Game.Effects;

/// <summary>
/// Turns simulation events into particles, flashes, shake, classic explosion frames, HUD reactions and sound,
/// entirely from <c>Content/Data/effects.json</c> (nothing is keyed on specific file names). Modern mode uses particles,
/// shake and flashes; classic mode plays the original frames, with no shake, and a single sound voice.
/// All positions here are WORLD coordinates (add <see cref="GameConfig.PlayfieldTopOffset"/> for the canvas).
/// </summary>
public sealed class EffectsDirector : IDisposable
{
    private sealed class Flash { public Texture2D? Tex; public Rectangle Src, Dest; public Color Color; public float Age, Duration; }
    private sealed class Anim { public ClassicFramesDef Def = null!; public Vec2 Center; public float Age; }
    private sealed class FloatText { public string Text = ""; public Vec2 Pos; public Color Color; public float Age; }
    private sealed class Scheduled { public float Delay; public string[] Emitters = []; public Vec2 Origin; }

    private static readonly BlendState AlphaAdditive = new()
    {
        ColorSourceBlend = Blend.SourceAlpha, AlphaSourceBlend = Blend.SourceAlpha,
        ColorDestinationBlend = Blend.One, AlphaDestinationBlend = Blend.One,
    };

    private readonly EffectsConfig _cfg;
    private readonly Assets _assets;
    private readonly Dictionary<string, Texture2D> _fx = [];
    private readonly AudioPlayer _audio;
    private readonly Random _rng = new();
    private readonly ParticleSystem _particles;
    private readonly ScreenShake _shake;

    private readonly List<Flash> _flashes = [];
    private readonly List<Anim> _anims = [];
    private readonly List<FloatText> _floats = [];
    private readonly List<Scheduled> _scheduled = [];
    private List<ClearedEnemy> _cleared = [];

    private float _shipLeft = GameConfig.ShipLeft(0);
    private float _scorePop, _lifeLost, _lifeGain, _pipPulse;
    private ShipEffectDef? _shipEffect;
    private float _shipEffectAge;
    private HashSet<string> _tickEvents = [];
    private string _banner = "", _bannerLine2 = "";
    private Color _bannerColor2 = Color.White;
    private float _bannerAge = float.MaxValue;

    /// <summary>"Reduce effects": halves particle counts, no shake, no screen flashes.</summary>
    public bool ReduceEffects { get; set; }

    public bool Enabled { get; }

    public EffectsDirector(GraphicsDevice device, Assets assets, string contentDir)
    {
        _assets = assets;
        _particles = new ParticleSystem(400, _rng);
        _shake = new ScreenShake(_rng);

        string json = Path.Combine(contentDir, "Data", "effects.json");
        try
        {
            _cfg = EffectsConfig.Load(json);
            Enabled = true;
        }
        catch (Exception)
        {
            _cfg = new EffectsConfig();   // game still runs without effects
        }

        string fxDir = Path.Combine(contentDir, "Textures", "fx");
        if (Directory.Exists(fxDir))
            foreach (string f in Directory.EnumerateFiles(fxDir, "*.png"))
            {
                using var s = File.OpenRead(f);
                _fx[Path.GetFileNameWithoutExtension(f)] = Texture2D.FromStream(device, s);
            }

        _audio = new AudioPlayer(_cfg, contentDir);
    }

    /// <summary>An fx texture from Content/Textures/fx by name (e.g. "fx_alien_beam"), or null when it is not shipped.</summary>
    public Texture2D? FxTexture(string name) => _fx.TryGetValue(name, out var t) ? t : null;

    // --- Values the HUD reads ---------------------------------------------------------

    /// <summary>World-space shake offset for the playfield (the HUD does not shake).</summary>
    public Vector2 ShakeOffset => new(_shake.Offset.X, _shake.Offset.Y);

    /// <summary>Score text scale: pops to 1.15 for 120 ms after a score gain.</summary>
    public float ScorePopScale => 1f + 0.15f * Math.Clamp(_scorePop / 0.12f, 0f, 1f);

    /// <summary>Lives icons tint: red flash after losing a life.</summary>
    public Color LifeTint => _lifeLost > 0 ? Color.Lerp(Color.White, new Color(255, 59, 48), Math.Clamp(_lifeLost / 0.3f, 0f, 1f)) : Color.White;

    /// <summary>Ship alpha: blinks between the configured low and high values while the ship effect (invulnerable_blink) runs, else 1.</summary>
    public float ShipAlpha
    {
        get
        {
            if (_shipEffect is null) return 1f;
            bool high = (int)(_shipEffectAge * _shipEffect.Hz * 2f) % 2 == 1;
            return _shipEffect.Alpha[high ? 1 : 0];
        }
    }

    /// <summary>Lives icon scale: pops after an extra life.</summary>
    public float LifePopScale => 1f + 0.25f * Math.Clamp(_lifeGain / 0.2f, 0f, 1f);

    // --- Lifecycle --------------------------------------------------------------------

    /// <summary>Call BEFORE <see cref="GameSimulation.Update"/>: remembers where the ship was (the sim re-centres it on a hit).</summary>
    public void PreUpdate(GameSimulation sim)
    {
        if (sim.Ship.IsAlive) _shipLeft = sim.Ship.Left;
    }

    /// <summary>Call when a new game starts: clears effects and makes sure the music is playing (it is not restarted if it already is).</summary>
    public void OnNewGame()
    {
        _particles.Clear(); _flashes.Clear(); _anims.Clear(); _floats.Clear(); _scheduled.Clear(); _shake.Clear();
        _bannerAge = float.MaxValue;
        _shipEffect = null;
        _audio.EnsureMusic();
    }

    public void Dispose()
    {
        _audio.Dispose();
        foreach (var tex in _fx.Values) tex.Dispose();
        _fx.Clear();
    }

    /// <summary>Starts the looping music if it is not playing.</summary>
    public void EnsureMusic() => _audio.EnsureMusic();

    public void Update(float dt, bool paused)
    {
        _audio.SetPaused(paused);
        _audio.Update();
        if (paused) return;

        if (_shipEffect is not null)
        {
            _shipEffectAge += dt;
            if (_shipEffectAge * 1000f >= _shipEffect.DurationMs) _shipEffect = null;
        }

        _particles.Update(dt);
        _shake.Update(dt);
        _scorePop = Math.Max(0, _scorePop - dt);
        _lifeLost = Math.Max(0, _lifeLost - dt);
        _lifeGain = Math.Max(0, _lifeGain - dt);
        _pipPulse = Math.Max(0, _pipPulse - dt);
        _bannerAge += dt;

        _flashes.ForEach(f => f.Age += dt); _flashes.RemoveAll(f => f.Age >= f.Duration);
        _anims.ForEach(a => a.Age += dt);   _anims.RemoveAll(a => a.Age >= TotalSeconds(a.Def));
        _floats.ForEach(f => f.Age += dt);  _floats.RemoveAll(f => f.Age >= 0.6f);

        for (int i = 0; i < _scheduled.Count; i++)
        {
            var s = _scheduled[i];
            s.Delay -= dt;
            if (s.Delay > 0) continue;
            foreach (string id in s.Emitters) Emit(id, s.Origin);
            _scheduled.RemoveAt(i--);
        }
    }

    private static float TotalSeconds(ClassicFramesDef d) => d.FrameMs.Sum() / 1000f;

    // --- Events -----------------------------------------------------------------------

    public void Handle(IReadOnlyList<GameEvent> events, GameSimulation sim, bool classic)
    {
        if (!Enabled) return;
        _tickEvents = [.. events.Select(x => x.GetType().Name)];   // for skipIfSameTick
        foreach (var e in events)
        {
            switch (e)
            {
                case FieldCleared fc: _cleared = [.. fc.Enemies]; break;
                case GameOver: _audio.StopAllMusic(); break;
            }

            var r = _cfg.GetResponse(e.GetType().Name, classic);
            if (r is null) continue;
            Apply(r, e, classic);
        }
    }

    private void Apply(EventResponse r, GameEvent e, bool classic)
    {
        if (classic)
        {
            if (r.Frames is not null && _cfg.ClassicFrames.TryGetValue(r.Frames, out var frames) && AnchorFor(frames.Anchor, e) is { } c)
                _anims.Add(new Anim { Def = frames, Center = c });
        }
        else
        {
            if (r.Emitters is not null) foreach (string id in r.Emitters) Emit(id, null, e);
            if (r.EmittersByType is not null && EnemyTypeOf(e) is { } type && r.EmittersByType.TryGetValue(type.ToString(), out var byType))
                foreach (string id in byType) Emit(id, null, e);

            // A free miss (invulnerable: Penalty 0) keeps its small explosion and sound, but no shake, flash or pip pulse.
            bool freeMiss = e is EnemyMissed { Penalty: 0 };

            if (r.PerEnemy is { } pe && e is ShipHit) ScheduleWipe(pe);
            if (r.Flash is { } fl && !freeMiss && !(ReduceEffects && _cfg.ReduceEffects is { ScreenFlash: false })) AddFlash(fl, e, classic);
            if (r.Shake is { } sh && !freeMiss && !(ReduceEffects && !_cfg.ReduceEffects.Shake)) _shake.Trigger(sh.AmplitudePx, sh.DurationMs);
            if (r.Hud is not null)
                foreach (var h in r.Hud)
                    if (!(freeMiss && h.Id == "pip_fill")) ApplyHud(h, e);
            if (r.ShipEffect is { } se && se.Id == "invulnerable_blink") { _shipEffect = se; _shipEffectAge = 0; }
        }

        if (r.Sound is { } snd && !(snd.SkipIfSameTick?.Any(_tickEvents.Contains) ?? false))
            _audio.Play(snd.Id, snd.Volume, snd.PitchJitter, classic);
        if (r.Music == "stop") _audio.StopAllMusic();
    }

    private void ScheduleWipe(PerEnemyDef pe)
    {
        var ship = ShipCenter();
        var ordered = pe.Order == "distanceToShip"
            ? _cleared.OrderBy(c => Vec2.DistanceSquared(CenterOf(c.Type, c.X, c.Y), ship)).ToList()
            : _cleared;
        for (int i = 0; i < ordered.Count; i++)
            _scheduled.Add(new Scheduled { Delay = i * pe.StaggerMs / 1000f, Emitters = pe.Emitters, Origin = CenterOf(ordered[i].Type, ordered[i].X, ordered[i].Y) });
        _cleared = [];
    }

    private void Emit(string id, Vec2? origin, GameEvent? e = null)
    {
        if (!_cfg.Emitters.TryGetValue(id, out var def)) return;
        var o = origin ?? (e is null ? null : AnchorFor(def.Anchor, e));
        if (o is null) return;
        _particles.Spawn(def, o.Value, ReduceEffects ? _cfg.ReduceEffects.ParticleScale : 1f);
    }

    private void AddFlash(FlashDef f, GameEvent e, bool classic)
    {
        Color color = ToColor(ColorRamp.ParseHex(f.Color)) * f.Alpha;
        int s = Assets.Scale(SpriteSet.Modern);
        switch (f.Target)
        {
            case "ship":
                _flashes.Add(new Flash { Tex = _assets.Get(SpriteSet.Modern, "ship"), Src = new Rectangle(0, 0, GameConfig.ShipWidth * s, GameConfig.ShipHeight * s),
                    Dest = new Rectangle((int)_shipLeft, GameConfig.ShipTopY, GameConfig.ShipWidth, GameConfig.ShipHeight), Color = color, Duration = f.DurationMs / 1000f });
                break;
            case "enemy" when e is RockSplit r:
                var def = EnemyCatalog.Get(EnemyType.BigRock);
                _flashes.Add(new Flash { Tex = _assets.Get(SpriteSet.Modern, "enemy_rock_big"), Src = new Rectangle(0, 0, def.Width * s, def.Height * s),
                    Dest = new Rectangle(r.X, r.Y, def.Width, def.Height), Color = color, Duration = f.DurationMs / 1000f });
                break;
            case "cargoRim":
                // Top 12 rows of the cargo ship, in the same set (and so the same scale) as the ship is drawn in.
                var cargoSet = classic ? SpriteSet.Classic : SpriteSet.Modern;
                int cargoScale = Assets.Scale(cargoSet);
                var cargo = CargoLayout.Dest(classic);
                _flashes.Add(new Flash { Tex = _assets.Get(cargoSet, "cargo_ship"), Src = new Rectangle(0, 0, cargo.Width * cargoScale, 12 * cargoScale),
                    Dest = new Rectangle(cargo.X, cargo.Y, cargo.Width, 12), Color = color, Duration = f.DurationMs / 1000f });
                break;
        }
    }

    private void ApplyHud(HudReaction h, GameEvent e)
    {
        switch (h.Id)
        {
            case "floating_score" when h.Text is not null && !(e is EnemyMissed { Penalty: 0 }):   // no "-0" for free (invulnerable) misses
                var pos = h.Anchor == "missLine" && e is EnemyMissed m
                    ? new Vec2(CenterOf(m.Type, m.X, m.Y).X, GameConfig.MissLineY - 12)
                    : AnchorFor("enemyCenter", e) ?? Vec2.Zero;
                _floats.Add(new FloatText { Text = EffectText.Fill(h.Text, e), Pos = pos, Color = ToColor(ColorRamp.ParseHex(h.Color ?? "#FFFFFF")) });
                break;
            case "score_pop": _scorePop = 0.12f; break;
            case "life_lost": _lifeLost = (h.FlashMs > 0 ? h.FlashMs : 300) / 1000f; break;
            case "life_gain": _lifeGain = (h.PopMs > 0 ? h.PopMs : 200) / 1000f; break;
            case "pip_fill": _pipPulse = (h.PulseMs > 0 ? h.PulseMs : 150) / 1000f; break;
            case "level_banner" when h.Text is not null:
                _banner = EffectText.Fill(h.Text, e); _bannerLine2 = ""; _bannerAge = 0; break;
            case "level_banner_line2" when h.Text is not null:
                _bannerLine2 = h.Text; _bannerColor2 = ToColor(ColorRamp.ParseHex(h.Color ?? "#FFFFFF"));
                if (_bannerAge > 1.4f) { _banner = ""; _bannerAge = 0; }
                break;
            // pips are drawn from sim.Progress.Misses (always correct); the rest (level_bar_reset, pips_reset,
            // screen_transition) belong to the HUD/screens code, not to effects.
        }
    }

    // --- Anchors ----------------------------------------------------------------------

    private Vec2 ShipCenter() => new(_shipLeft + GameConfig.ShipWidth / 2f, GameConfig.ShipTopY + GameConfig.ShipHeight / 2f);

    private static Vec2 CenterOf(EnemyType type, int x, int y)
    {
        var d = EnemyCatalog.Get(type);
        return new Vec2(x + d.Width / 2f, y + d.Height / 2f);
    }

    private static EnemyType? EnemyTypeOf(GameEvent e) => e switch
    {
        EnemyDestroyed d => d.Type,
        EnemyMissed m => m.Type,
        RockSplit => EnemyType.BigRock,
        _ => null,
    };

    private Vec2? AnchorFor(string anchor, GameEvent e) => anchor switch
    {
        "enemyCenter" => e switch
        {
            EnemyDestroyed d => CenterOf(d.Type, d.X, d.Y),
            EnemyMissed m => CenterOf(m.Type, m.X, m.Y),
            RockSplit r => CenterOf(EnemyType.BigRock, r.X, r.Y),
            _ => null,
        },
        "shipCenter" => ShipCenter(),
        "shotMuzzle" => e is ShotFired s ? new Vec2(s.X + GameConfig.ShotWidth / 2f, s.Y) : null,
        _ => null,
    };

    // --- Drawing ----------------------------------------------------------------------

    /// <summary>Draws particles, flashes, classic frames and the breach pips in world space.</summary>
    public void DrawWorld(SpriteBatch sb, Matrix world, SamplerState sampler, GameSimulation sim)
    {
        // Alpha layer: pips, classic frames, smoke/debris particles.
        sb.Begin(samplerState: sampler, blendState: BlendState.NonPremultiplied, transformMatrix: world);
        DrawPips(sb, sim);
        foreach (var a in _anims) DrawAnim(sb, a);
        DrawParticles(sb, additive: false);
        sb.End();

        // Additive layer: glows, sparks, flashes.
        sb.Begin(samplerState: sampler, blendState: AlphaAdditive, transformMatrix: world);
        DrawParticles(sb, additive: true);
        foreach (var f in _flashes)
            if (f.Tex is not null) sb.Draw(f.Tex, f.Dest, f.Src, f.Color * (1f - f.Age / f.Duration));
        sb.End();
    }

    private void DrawPips(SpriteBatch sb, GameSimulation sim)
    {
        int filled = sim.Progress.Misses;
        float pulse = 1f + 0.3f * Math.Clamp(_pipPulse / 0.15f, 0f, 1f);
        for (int i = 0; i < GameConfig.MissesPerLife; i++)
        {
            // Centred on screen y 512 (world CargoTopY + 12), x 375/395/415 (ui-spec section 1: 12 px pips at 506-518).
            int size = i == filled - 1 ? (int)(12 * pulse) : 12;
            int cx = GameConfig.PlayfieldWidth / 2 + (i - 1) * 20, cy = GameConfig.CargoTopY + 12;
            var r = new Rectangle(cx - size / 2, cy - size / 2, size, size);
            if (i < filled)
            {
                // Filled: red with a 1 px #FF968C border and a small red glow.
                var glow = new Rectangle(r.X - 2, r.Y - 2, r.Width + 4, r.Height + 4);
                sb.Draw(_assets.Pixel, glow, new Color(255, 59, 48, 64));
                sb.Draw(_assets.Pixel, r, new Color(255, 59, 48));
                DrawBorder(sb, r, new Color(255, 150, 140));
            }
            else
            {
                // Empty: #082C2C at 47% with a 1 px teal border at 55%.
                sb.Draw(_assets.Pixel, r, new Color(8, 44, 44, 120));
                DrawBorder(sb, r, new Color(18, 163, 163, 140));
            }
        }
    }

    private void DrawBorder(SpriteBatch sb, Rectangle r, Color c)
    {
        sb.Draw(_assets.Pixel, new Rectangle(r.X, r.Y, r.Width, 1), c);
        sb.Draw(_assets.Pixel, new Rectangle(r.X, r.Bottom - 1, r.Width, 1), c);
        sb.Draw(_assets.Pixel, new Rectangle(r.X, r.Y, 1, r.Height), c);
        sb.Draw(_assets.Pixel, new Rectangle(r.Right - 1, r.Y, 1, r.Height), c);
    }

    private void DrawAnim(SpriteBatch sb, Anim a)
    {
        float t = a.Age * 1000f;
        int frame = 0;
        for (; frame < a.Def.FrameMs.Length - 1 && t >= a.Def.FrameMs[frame]; frame++) t -= a.Def.FrameMs[frame];
        var tex = _assets.Get(SpriteSet.Classic, a.Def.Textures[Math.Min(frame, a.Def.Textures.Length - 1)]);
        int w = a.Def.Size[0], h = a.Def.Size[1];
        sb.Draw(tex, new Rectangle((int)(a.Center.X - w / 2f), (int)(a.Center.Y - h / 2f), w, h), new Rectangle(0, 0, w, h), Color.White);
    }

    private void DrawParticles(SpriteBatch sb, bool additive)
    {
        for (int i = 0; i < _particles.Count; i++)
        {
            ref readonly var p = ref _particles[i];
            if (p.Def.IsAdditive != additive) continue;
            if (!_fx.TryGetValue(p.TextureName, out var tex)) continue;
            // Scale is a multiplier of the texture's LOGICAL size, i.e. texture px / 2.
            float s = p.Scale * 0.5f;
            sb.Draw(tex, new Vector2(p.Position.X, p.Position.Y), null, ToColor(p.Color), p.Angle,
                new Vector2(tex.Width / 2f, tex.Height / 2f), s, SpriteEffects.None, 0f);
        }
    }

    /// <summary>
    /// Draws floating score text (Orbitron 14, rises 24 px over 600 ms) and the level banner (Orbitron 48 with letter-spacing
    /// 4 and teal glow, "+1 LIFE" in Orbitron 18) at window resolution. Call inside a <see cref="Ui.Begin"/> block.
    /// </summary>
    public void DrawHud(Ui ui, UiFonts fonts)
    {
        foreach (var f in _floats)
        {
            float t = f.Age / 0.6f;
            ui.Text(fonts.Display(14), f.Text, f.Pos.X, f.Pos.Y + GameConfig.PlayfieldTopOffset - 24 * t,
                Ui.A(f.Color, 1f - t), Align.Center);
        }

        // Level banner: fade in 200 ms (scale 0.8 -> 1), hold 900 ms, fade out 300 ms.
        float a = _bannerAge * 1000f;
        if (a < 1400f && (_banner != "" || _bannerLine2 != ""))
        {
            float alpha = a < 200f ? a / 200f : a < 1100f ? 1f : 1f - (a - 1100f) / 300f;
            float scale = a < 200f ? 0.8f + 0.2f * (a / 200f) : 1f;
            if (_banner != "")
                ui.Spaced(fonts.Display((int)Math.Round(48 * scale)), _banner, 395, 120, 4 * scale,
                    Ui.A(Color.White, alpha), Ui.A(Ui.Glow, 0.14f * alpha));
            if (_bannerLine2 != "")
                ui.Text(fonts.Display(18), _bannerLine2, 395, 166, Ui.A(_bannerColor2, alpha), Align.Center);
        }
    }

    private static Color ToColor(System.Numerics.Vector4 v) => new(v.X, v.Y, v.Z, v.W);
}
