using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

/// <summary>Pause overlay over the frozen game. RESUME, or QUIT TO MENU (which records no score).</summary>
public sealed class PauseScreen(GameServices services, GameplayScreen game) : Screen(services)
{
    private bool _quitSelected;

    public override bool IsOverlay => true;

    public override void Update(float dt)
    {
        Services.Backdrop.Update(dt, 0.1f);   // starfield keeps drifting at 10% speed
        var input = Services.Input;

        if (input.Pressed(Keys.P) || input.Pressed(Keys.Escape))
        {
            Resume();
            return;
        }
        if (input.Pressed(Keys.Up) || input.Pressed(Keys.Down)) _quitSelected = !_quitSelected;
        if (input.Pressed(Keys.Enter))
        {
            if (_quitSelected) Manager.ReturnToTitle();
            else Resume();
        }
    }

    private void Resume()
    {
        Manager.Pop();
        game.StartResumeGrace();
    }

    public override void Draw(Ui ui)
    {
        var fonts = Services.Fonts;
        ui.Begin(SpriteSet.Modern);
        ui.Fill(Ui.FullScreen, new Color(0, 0, 0, 128));   // 50% over the frozen game
        ui.Panel(new Rectangle(235, 190, 320, 190));
        ui.Text(fonts.Display(32), "PAUSED", 395, 232, Ui.Ink, Align.Center);
        ui.MenuRow(fonts.Display(18), "RESUME", 395, 292, 240, !_quitSelected);
        ui.MenuRow(fonts.Display(18), "QUIT TO MENU", 395, 332, 240, _quitSelected);
        ui.Text(fonts.Mono(12), "P / ESC  RESUME", 395, 362, Ui.Dim, Align.Center);
        ui.End();
    }
}
