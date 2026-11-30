using Guardian.Core;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

public class GuardianGame : Microsoft.Xna.Framework.Game
{
    private readonly GraphicsDeviceManager _graphics;
    private SpriteBatch _spriteBatch = null!;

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
        GraphicsDevice.Clear(Color.Black);   // also paints the letterbox bars

        // Draw straight to the backbuffer through a logical->window transform (no low-res render target),
        // so 2x textures stay sharp. The 790x570 canvas is letterboxed; world y 0 sits at canvas y
        // GameConfig.PlayfieldTopOffset (HUD band above it).
        // Window-resolution text (HUD) should be drawn in a second Begin() without this transform.
        _spriteBatch.Begin(samplerState: SamplerState.LinearClamp, transformMatrix: LogicalToWindow());
        // (scene drawing goes here)
        _spriteBatch.End();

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
