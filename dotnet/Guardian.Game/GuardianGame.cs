using FontStashSharp;
using Guardian.Core;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

public class GuardianGame : Microsoft.Xna.Framework.Game
{
    private sealed class SystemRandomSource(Random rng) : IRandomSource
    {
        public int Next(int min, int max) => rng.Next(min, max + 1);
    }

    private static readonly TimeSpan Step = TimeSpan.FromSeconds(1.0 / 60.0);

    private readonly GraphicsDeviceManager _graphics;
    private SpriteBatch _spriteBatch = null!;
    private Assets _assets = null!;
    private FontSystem _fonts = null!;
    private GameSimulation _sim = null!;
    private Effects.EffectsDirector _fx = null!;
    private SpriteSet _set = SpriteSet.Modern;
    private KeyboardState _prevKeys;
    private double _time;

    // Parallax starfield (canvas coordinates): far / mid / near layers, speeds from art-direction.md 1.3.
    private readonly (float X, float Y, int Layer)[] _stars = new (float, float, int)[205];
    private static readonly float[] StarSpeed = [6f, 16f, 38f];
    private static readonly float[] StarAlpha = [0.4f, 0.65f, 0.95f];
    private static readonly int[] StarSize = [1, 1, 2];

    public GuardianGame()
    {
        _graphics = new GraphicsDeviceManager(this)
        {
            PreferredBackBufferWidth = GameConfig.ScreenWidth,
            PreferredBackBufferHeight = GameConfig.ScreenHeight,
        };
        Window.Title = "Guardian";
        Window.AllowUserResizing = true;
        IsMouseVisible = true;

        // Fixed timestep: Update runs at 60 Hz regardless of frame rate.
        IsFixedTimeStep = true;
        TargetElapsedTime = Step;
    }

    protected override void LoadContent()
    {
        _spriteBatch = new SpriteBatch(GraphicsDevice);
        _assets = new Assets(GraphicsDevice);

        _fonts = new FontSystem();
        string font = Path.Combine(AppContext.BaseDirectory, "Content", "Fonts", "share-tech-mono", "ShareTechMono-Regular.ttf");
        if (File.Exists(font)) _fonts.AddFont(File.ReadAllBytes(font));

        _sim = new GameSimulation(new GameOptions(), new SystemRandomSource(new Random()));
        _fx = new Effects.EffectsDirector(GraphicsDevice, _assets, Path.Combine(AppContext.BaseDirectory, "Content"));
        _fx.OnNewGame();

        var rng = new Random(12345);
        for (int i = 0; i < _stars.Length; i++)
        {
            int layer = i < 120 ? 0 : i < 180 ? 1 : 2;
            _stars[i] = (rng.Next(GameConfig.ScreenWidth), rng.Next(GameConfig.ScreenHeight), layer);
        }
    }

    protected override void Update(GameTime gameTime)
    {
        var keys = Keyboard.GetState();
        bool Pressed(Keys k) => keys.IsKeyDown(k) && !_prevKeys.IsKeyDown(k);

        if (keys.IsKeyDown(Keys.Escape)) Exit();
        if (Pressed(Keys.F2)) _set = _set == SpriteSet.Modern ? SpriteSet.Classic : SpriteSet.Modern;

        if (_sim.IsGameOver)
        {
            if (Pressed(Keys.Enter)) { _sim.NewGame(); _fx.OnNewGame(); }
        }
        else
        {
            if (Pressed(Keys.P)) _sim.TogglePause();
            _fx.PreUpdate(_sim);
            var events = _sim.Update(Step, new InputState(keys.IsKeyDown(Keys.Left), keys.IsKeyDown(Keys.Right), keys.IsKeyDown(Keys.Space)));
            _fx.Handle(events, _sim, _set == SpriteSet.Classic);
        }
        _fx.Update((float)Step.TotalSeconds, _sim.IsPaused);

        if (!_sim.IsPaused)
        {
            float dt = (float)Step.TotalSeconds;
            _time += dt;
            for (int i = 0; i < _stars.Length; i++)
            {
                var (x, y, l) = _stars[i];
                y += StarSpeed[l] * dt;
                if (y >= GameConfig.ScreenHeight) y -= GameConfig.ScreenHeight;
                _stars[i] = (x, y, l);
            }
        }

        _prevKeys = keys;
        base.Update(gameTime);
    }

    protected override void Draw(GameTime gameTime)
    {
        GraphicsDevice.Clear(Color.Black);   // also paints the letterbox bars
        var canvas = LogicalToWindow();
        var sampler = _set == SpriteSet.Modern ? SamplerState.LinearClamp : SamplerState.PointClamp;

        // Background: gradient-ish fill plus stars, in canvas coordinates.
        _spriteBatch.Begin(samplerState: SamplerState.PointClamp, blendState: BlendState.AlphaBlend, transformMatrix: canvas);
        _spriteBatch.Draw(_assets.Pixel, new Rectangle(0, 0, GameConfig.ScreenWidth, GameConfig.ScreenHeight), new Color(5, 7, 15));
        foreach (var (x, y, l) in _stars)
            _spriteBatch.Draw(_assets.Pixel, new Rectangle((int)x, (int)y, StarSize[l], StarSize[l]), Color.White * StarAlpha[l]);
        _spriteBatch.End();

        // World: shifted below the HUD band.
        var shake = _fx.ShakeOffset;    // zero in classic mode: no shake effects are triggered there
        var world = Matrix.CreateTranslation(shake.X, GameConfig.PlayfieldTopOffset + shake.Y, 0) * canvas;
        _spriteBatch.Begin(samplerState: sampler, blendState: BlendState.NonPremultiplied, transformMatrix: world);
        DrawWorld();
        _spriteBatch.End();
        _fx.DrawWorld(_spriteBatch, world, sampler, _sim);

        // HUD and overlays (canvas coordinates; text on its own batch).
        _spriteBatch.Begin(samplerState: sampler, blendState: BlendState.NonPremultiplied, transformMatrix: canvas);
        DrawHud();
        _spriteBatch.End();

        base.Draw(gameTime);
    }

    private void DrawWorld()
    {
        // Cargo ship: x = cx/2 - 200 (Guardian.cpp:235), all 70 rows.
        Sprite("cargo_ship", GameConfig.PlayfieldWidth / 2 - 200, GameConfig.CargoTopY, 400, 70, Color.White);

        foreach (var e in _sim.Enemies)
        {
            string name = e.Definition.Type switch
            {
                EnemyType.BigRock => "enemy_rock_big",
                EnemyType.Comet => "enemy_comet",
                EnemyType.Alien => "enemy_alien",
                _ => "enemy_rock_small",
            };
            Sprite(name, e.X, e.Y, e.Definition.Width, e.Definition.Height, Color.White);
        }

        foreach (var s in _sim.Shots)
            Sprite("shot", s.X, s.Y, GameConfig.ShotWidth, GameConfig.ShotHeight, Color.White);

        var ship = _sim.Ship;
        if (ship.IsAlive)
        {
            bool blinkOff = ship.IsInvulnerable && ((int)(_time * 16) % 2 == 0);   // ~8 Hz blink
            Sprite("ship", ship.Left, ship.Top, GameConfig.ShipWidth, GameConfig.ShipHeight,
                blinkOff ? Color.White * 0.4f : Color.White);
        }
    }

    /// <summary>Draws a texture cropped to its logical size (source rect (0,0,w*s,h*s)) into a w x h destination.</summary>
    private void Sprite(string name, int x, int y, int w, int h, Color color)
    {
        int s = Assets.Scale(_set);
        _spriteBatch.Draw(_assets.Get(_set, name), new Rectangle(x, y, w, h), new Rectangle(0, 0, w * s, h * s), color);
    }

    private void DrawHud()
    {
        var p = _sim.Progress;
        var small = _fonts.GetFont(18);
        var big = _fonts.GetFont(40);
        var panel = new Color(6, 10, 26) * 0.7f;
        _spriteBatch.Draw(_assets.Pixel, new Rectangle(0, 0, GameConfig.ScreenWidth, GameConfig.PlayfieldTopOffset), panel);

        // Text uses FontStashSharp's own batching; draw in this same batch.
        DrawScaledText(small, $"SCORE {p.Score,6}", 16, 20, new Color(232, 244, 255), _fx.ScorePopScale);
        DrawText(small, $"LEVEL {p.Level,2}{(p.Level >= GameConfig.MaxLevel ? " MAX" : "")}", 220, 20, new Color(232, 244, 255));
        DrawText(small, "LIVES", 380, 20, new Color(127, 147, 181));
        for (int i = 0; i < Math.Min(p.Lives, 7); i++)
        {
            int size = (int)(28 * _fx.LifePopScale);
            _spriteBatch.Draw(_assets.Get(SpriteSet.Modern, "hud_ship_icon"), new Rectangle(450 + i * 32 + (28 - size) / 2, 16 + (28 - size) / 2, size, size), _fx.LifeTint);
        }
        DrawText(small, $"ACC {(_sim.ShotsFired == 0 ? "--" : _sim.Accuracy + "%")}", 690, 20, new Color(232, 244, 255));
        _fx.DrawHud(_spriteBatch, small, big);

        if (_sim.IsPaused) Center(big, "PAUSED", 280);
        if (_sim.IsGameOver)
        {
            _spriteBatch.Draw(_assets.Pixel, new Rectangle(0, 0, GameConfig.ScreenWidth, GameConfig.ScreenHeight), Color.Black * 0.55f);
            Center(big, "GAME OVER", 220);
            Center(small, $"Final score {p.Score}   Level {p.Level}   Accuracy {_sim.Accuracy}%", 290);
            Center(small, "Press Enter to play again", 330);
        }
    }

    private void DrawScaledText(SpriteFontBase font, string text, float x, float y, Color color, float scale) =>
        font.DrawText(_spriteBatch, text, new Vector2(x, y - (scale - 1f) * 10f), color, scale: new Vector2(scale, scale));

    private void DrawText(SpriteFontBase font, string text, float x, float y, Color color) =>
        font.DrawText(_spriteBatch, text, new Vector2(x, y), color);

    private void Center(SpriteFontBase font, string text, float y)
    {
        var size = font.MeasureString(text);
        DrawText(font, text, (GameConfig.ScreenWidth - size.X) / 2f, y, Color.White);
    }

    private Matrix LogicalToWindow()
    {
        int w = GraphicsDevice.PresentationParameters.BackBufferWidth;
        int h = GraphicsDevice.PresentationParameters.BackBufferHeight;
        float scale = Math.Min(w / (float)GameConfig.ScreenWidth, h / (float)GameConfig.ScreenHeight);
        float offsetX = (w - GameConfig.ScreenWidth * scale) / 2f;
        float offsetY = (h - GameConfig.ScreenHeight * scale) / 2f;
        return Matrix.CreateScale(scale, scale, 1f) * Matrix.CreateTranslation(offsetX, offsetY, 0f);
    }
}
