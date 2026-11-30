using Guardian.Core;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

public class GuardianGame : Microsoft.Xna.Framework.Game
{
    private readonly GraphicsDeviceManager _graphics;
    private SpriteBatch _spriteBatch = null!;
    private RenderTarget2D _target = null!;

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
        TargetElapsedTime = TimeSpan.FromSeconds(1.0 / 60.0);
    }

    protected override void LoadContent()
    {
        _spriteBatch = new SpriteBatch(GraphicsDevice);
        // All drawing happens at the original logical resolution, then is scaled to the window.
        _target = new RenderTarget2D(GraphicsDevice, GameConfig.ScreenWidth, GameConfig.ScreenHeight);
    }

    protected override void Update(GameTime gameTime)
    {
        if (Keyboard.GetState().IsKeyDown(Keys.Escape))
            Exit();

        // Game logic goes here, driven by gameTime.ElapsedGameTime (constant 1/60 s).
        base.Update(gameTime);
    }

    protected override void Draw(GameTime gameTime)
    {
        // 1. Render the scene at logical resolution.
        GraphicsDevice.SetRenderTarget(_target);
        GraphicsDevice.Clear(Color.Black);
        // (scene drawing goes here)

        // 2. Scale to the window, letterboxed to preserve aspect ratio.
        GraphicsDevice.SetRenderTarget(null);
        GraphicsDevice.Clear(Color.Black);
        _spriteBatch.Begin(samplerState: SamplerState.PointClamp);
        _spriteBatch.Draw(_target, LetterboxDestination(), Color.White);
        _spriteBatch.End();

        base.Draw(gameTime);
    }

    private Rectangle LetterboxDestination()
    {
        int w = GraphicsDevice.PresentationParameters.BackBufferWidth;
        int h = GraphicsDevice.PresentationParameters.BackBufferHeight;
        float scale = Math.Min(w / (float)GameConfig.ScreenWidth, h / (float)GameConfig.ScreenHeight);
        int dw = (int)(GameConfig.ScreenWidth * scale);
        int dh = (int)(GameConfig.ScreenHeight * scale);
        return new Rectangle((w - dw) / 2, (h - dh) / 2, dw, dh);
    }
}
