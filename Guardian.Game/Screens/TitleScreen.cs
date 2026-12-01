using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

/// <summary>Main menu: NEW GAME, HIGH SCORES, HOW TO PLAY, ABOUT, QUIT.</summary>
public sealed class TitleScreen(GameServices services) : Screen(services)
{
    private const int Quit = 4;
    private static readonly string[] Labels = ["NEW GAME", "HIGH SCORES", "HOW TO PLAY", "ABOUT", "QUIT"];

    private int _selected;
    private float _time;

    public override void Update(float dt)
    {
        _time += dt;
        Services.Backdrop.Update(dt);
        var input = Services.Input;

        if (input.Pressed(Keys.Down)) _selected = (_selected + 1) % Labels.Length;
        if (input.Pressed(Keys.Up)) _selected = (_selected + Labels.Length - 1) % Labels.Length;

        // Esc moves to QUIT; a second Esc (or Enter) on QUIT exits. No confirmation, as in the original.
        if (input.Pressed(Keys.Escape))
        {
            if (_selected == Quit) Services.Quit();
            else _selected = Quit;
            return;
        }
        if (input.Pressed(Keys.Enter)) Activate(_selected);
    }

    private void Activate(int index)
    {
        switch (index)
        {
            case 0: Manager.Push(new NameEntryScreen(Services)); break;
            case 1: Manager.Push(new HighScoresScreen(Services)); break;
            case 2: Manager.Push(new HowToPlayScreen(Services)); break;
            case 3: Manager.Push(new AboutScreen(Services)); break;
            case Quit: Services.Quit(); break;
        }
    }

    public override void Draw(Ui ui)
    {
        var fonts = Services.Fonts;
        float breathe = 1f + 0.15f * MathF.Sin(MathF.Tau * _time / 3f);   // logo glow, +-15% over 3 s

        ui.Begin(SpriteSet.Modern);
        Services.Backdrop.DrawMenu(ui);
        ui.Spaced(fonts.Display(56), "GUARDIAN", 395, 120, 8, Ui.Ink, Ui.A(Ui.Glow, 0.14f * breathe));
        ui.Rule(225, 565, 168, Ui.A(Ui.Glow, 0.78f));
        ui.Text(fonts.Mono(14), "ORIGINAL 2001 // MODERNIZED 2026", 395, 190, Ui.Dim, Align.Center);

        for (int i = 0; i < Labels.Length; i++)
            ui.MenuRow(fonts.Display(18), Labels[i], 395, 262 + 44 * i, 320, i == _selected);

        // Ship decoration drifts +-6 px over 6 s.
        int drift = (int)MathF.Round(6f * MathF.Sin(MathF.Tau * _time / 6f));
        ui.Sprite(SpriteSet.Modern, "ship", 74, 74, new Rectangle(358 + drift, 458, 74, 74), Color.White);

        var mono12 = fonts.Mono(12);
        string pilot = Services.Settings.LastPilot;
        ui.Text(mono12, "PILOT ", 16, 548, Ui.Dim);
        if (pilot.Length > 0) ui.Text(mono12, pilot, 16 + mono12.MeasureString("PILOT ").X, 548, Ui.Ink);
        ui.Text(mono12, "UP / DOWN  SELECT      ENTER  CONFIRM", 395, 548, Ui.Dim, Align.Center);
        ui.End();
    }
}
