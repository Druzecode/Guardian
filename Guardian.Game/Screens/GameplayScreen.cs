using Guardian.Core;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

/// <summary>The game itself. Pause and game over are overlays pushed on top of this screen, so it is frozen while they are open.</summary>
public sealed class GameplayScreen : Screen
{
    private const float ResumeGraceSeconds = 0.5f;
    private static readonly Matrix PlayfieldOffset = Matrix.CreateTranslation(0, GameConfig.PlayfieldTopOffset, 0);

    private sealed class SystemRandomSource(Random rng) : IRandomSource
    {
        public int Next(int min, int max) => rng.Next(min, max + 1);
    }

    private readonly GameSimulation _sim;
    private readonly string _pilot;
    private SpriteSet _set = SpriteSet.Modern;
    private float _time, _grace;

    public GameplayScreen(GameServices services, string pilot) : base(services)
    {
        _pilot = pilot;
        _sim = new GameSimulation(new GameOptions { PlayerName = pilot }, new SystemRandomSource(new Random()));
        services.Effects.OnNewGame();
    }

    /// <summary>After resuming from pause the simulation waits 500 ms, as the original did.</summary>
    public void StartResumeGrace() => _grace = ResumeGraceSeconds;

    public override void Update(float dt)
    {
        var input = Services.Input;
        if (input.Pressed(Keys.F2)) _set = _set == SpriteSet.Modern ? SpriteSet.Classic : SpriteSet.Modern;

        if (input.Pressed(Keys.P) || input.Pressed(Keys.Escape))
        {
            Manager.Push(new PauseScreen(Services, this));
            return;
        }

        Services.Backdrop.Update(dt);
        _time += dt;
        if (_grace > 0)
        {
            _grace -= dt;
            return;
        }

        Services.Effects.PreUpdate(_sim);
        var events = _sim.Update(TimeSpan.FromSeconds(dt),
            new InputState(input.Held(Keys.Left), input.Held(Keys.Right), input.Held(Keys.Space)));
        Services.Effects.Handle(events, _sim, classic: _set == SpriteSet.Classic);

        if (_sim.IsGameOver) ShowGameOver();
    }

    /// <summary>
    /// QUIT TO MENU (issue #21): ends the run as if the last life was lost. The sim emits the normal GameOver event
    /// (effects and music react) and the game-over screen opens, which records the score and leads on to name entry
    /// for a top-5 score, exactly as after a normal game over.
    /// </summary>
    public void EndRun()
    {
        var events = _sim.EndRun();
        if (events.Count == 0) return;
        Services.Effects.Handle(events, _sim, classic: _set == SpriteSet.Classic);
        ShowGameOver();
    }

    private void ShowGameOver()
    {
        var p = _sim.Progress;
        Manager.Push(new GameOverScreen(Services, _pilot, p.Score, p.Level, _sim.Accuracy, _sim.Hits, _sim.ShotsFired));
    }

    public override void Draw(Ui ui)
    {
        ui.Begin(SpriteSet.Modern);
        Services.Backdrop.DrawStars(ui);
        ui.End();

        var shake = Services.Effects.ShakeOffset;    // zero in classic mode: no shake is triggered there
        var world = Matrix.CreateTranslation(shake.X, GameConfig.PlayfieldTopOffset + shake.Y, 0);
        ui.Begin(_set, world);
        DrawWorld(ui);
        ui.End();
        var sampler = _set == SpriteSet.Modern ? SamplerState.LinearClamp : SamplerState.PointClamp;
        Services.Effects.DrawWorld(ui.Batch, world * ui.Canvas, sampler, _sim);

        ui.Begin(_set);
        Hud.Draw(ui, Services.Fonts, Services.Effects, _sim, _pilot);
        Services.Effects.DrawHud(ui, Services.Fonts);   // floating score text and level banner
        ui.End();
    }

    private void DrawWorld(Ui ui)
    {
        // Cargo ship: x = cx/2 - 200 (Guardian.cpp:235), all 70 rows.
        var cargo = CargoLayout.Dest(_set == SpriteSet.Classic);
        ui.Sprite(_set, "cargo_ship", cargo.Width, cargo.Height, cargo, Color.White);

        if (_set == SpriteSet.Modern) DrawAlienBeams(ui);
        foreach (var e in _sim.Enemies)
            ui.Sprite(_set, Ui.EnemySprite(e.Definition.Type), e.X, e.Y, e.Definition.Width, e.Definition.Height, Color.White);

        foreach (var s in _sim.Shots)
            ui.Sprite(_set, "shot", s.X, s.Y, GameConfig.ShotWidth, GameConfig.ShotHeight, Color.White);

        var ship = _sim.Ship;
        if (ship.IsAlive)
        {
            // The invulnerability blink comes from effects.json (ShipRespawned.shipEffect); classic mode has none.
            ui.Sprite(_set, "ship", ship.Left, ship.Top, GameConfig.ShipWidth, GameConfig.ShipHeight,
                Color.White * Services.Effects.ShipAlpha);
        }
    }

    // Tractor beam under each alien (modern set only). Visual only: the hitbox is still the 98x45 sprite rectangle.
    // fx_alien_beam.png is 56x80 at 2x (28x40 logical); it starts at the saucer's belly (texture row 76 = logical 38).
    private const int BeamWidth = 28, BeamHeight = 40, BeamTop = 38;
    private const float BeamPulseHz = 1.5f;

    private void DrawAlienBeams(Ui ui)
    {
        var beam = Services.Effects.FxTexture("fx_alien_beam");
        if (beam is null) return;
        float alpha = 0.825f + 0.175f * MathF.Sin(MathF.Tau * BeamPulseHz * _time);   // 0.65 .. 1.0
        var tint = Ui.A(Color.White, alpha);
        foreach (var e in _sim.Enemies)
        {
            if (e.Definition.Type != EnemyType.Alien) continue;
            int x = e.X + (e.Definition.Width - BeamWidth) / 2;
            ui.Texture(beam, new Rectangle(x, e.Y + BeamTop, BeamWidth, BeamHeight), tint);
        }
    }
}
