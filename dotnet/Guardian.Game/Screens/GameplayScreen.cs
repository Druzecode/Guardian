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

        if (_sim.IsGameOver)
        {
            var p = _sim.Progress;
            Manager.Push(new GameOverScreen(Services, _pilot, p.Score, p.Level, _sim.Accuracy, _sim.Hits, _sim.ShotsFired));
        }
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
        ui.End();

        // Floating score text and level banner from the effects director (logical units, see Ui.BeginLogical).
        ui.BeginLogical(_set);
        Services.Effects.DrawHud(ui.Batch, Services.Fonts.LogicalMono(18), Services.Fonts.LogicalDisplay(40));
        ui.End();
    }

    private void DrawWorld(Ui ui)
    {
        // Cargo ship: x = cx/2 - 200 (Guardian.cpp:235), all 70 rows.
        ui.Sprite(_set, "cargo_ship", GameConfig.PlayfieldWidth / 2 - 200, GameConfig.CargoTopY, 400, 70, Color.White);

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
}
