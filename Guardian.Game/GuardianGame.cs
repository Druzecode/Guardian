using Guardian.Core;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

public class GuardianGame : Microsoft.Xna.Framework.Game
{
    private static readonly TimeSpan Step = TimeSpan.FromSeconds(1.0 / 60.0);

    private readonly ScreenManager _screens = new();
    private SpriteBatch _spriteBatch = null!;
    private Ui _ui = null!;
    private GameServices _services = null!;

    public GuardianGame()
    {
        _ = new GraphicsDeviceManager(this)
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
        var assets = new Assets(GraphicsDevice);
        var fonts = new UiFonts();
        _ui = new Ui(_spriteBatch, assets, fonts);

        // scores.json lives next to the exe; the original scores.xml is imported once if the JSON is missing.
        // Saves live in the per-user folder; files from older builds next to the exe are copied there once.
        UserData.MigrateFromExeFolder("scores.json");
        UserData.MigrateFromExeFolder("settings.json");
        string legacyPath = Path.Combine(AppContext.BaseDirectory, "scores.xml");
        var effects = new Effects.EffectsDirector(GraphicsDevice, assets, Path.Combine(AppContext.BaseDirectory, "Content"));
        _services = new GameServices(assets, fonts, JsonHighScoreTable.Load(UserData.FileIn("scores.json"), legacyPath),
            PilotSettings.Load(UserData.FileIn("settings.json")), effects, Exit);

        Window.TextInput += OnTextInput;
        _screens.Push(new TitleScreen(_services));
    }

    protected override void UnloadContent()
    {
        _services?.Effects.Dispose();
        base.UnloadContent();
    }

    private void OnTextInput(object? sender, TextInputEventArgs e) => _services.Input.AddTyped(e.Character);

    protected override void Update(GameTime gameTime)
    {
        _services.Input.Update(Keyboard.GetState());
        _screens.Update((float)Step.TotalSeconds);

        // Effects run on every screen except pause (which freezes them and ducks the music).
        var fx = _services.Effects;
        fx.Update((float)Step.TotalSeconds, paused: _screens.Top is PauseScreen);
        if (_screens.Top is TitleScreen) fx.EnsureMusic();   // music plays on the menu and restarts after a game over
        base.Update(gameTime);
    }

    protected override void Draw(GameTime gameTime)
    {
        GraphicsDevice.Clear(Color.Black);   // also paints the letterbox bars
        _ui.SetCanvas(LogicalToWindow());
        _screens.Draw(_ui);
        base.Draw(gameTime);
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
