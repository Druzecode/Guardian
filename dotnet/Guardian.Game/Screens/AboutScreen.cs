using System.Reflection;
using Microsoft.Xna.Framework;

namespace Guardian.Game;

/// <summary>About panel. Any key or Esc returns to the title.</summary>
public sealed class AboutScreen(GameServices services) : Screen(services)
{
    // TODO(designer): GitHub repository URL. Shown under the credits when set.
    private static readonly string? RepositoryUrl = null;

    // TODO(designer): avatar texture. Draw it above the logo once the asset exists (Content/Textures/modern/).

    private static readonly string Version =
        typeof(AboutScreen).Assembly.GetName().Version?.ToString(3) ?? "0.0.0";

    public override void Update(float dt)
    {
        Services.Backdrop.Update(dt);
        if (Services.Input.AnyPressed()) Manager.Pop();
    }

    public override void Draw(Ui ui)
    {
        var fonts = Services.Fonts;
        var mono12 = fonts.Mono(12);
        var mono14 = fonts.Mono(14);

        ui.Begin(SpriteSet.Modern);
        Services.Backdrop.DrawMenu(ui);
        ui.Panel(new Rectangle(165, 135, 460, 300));
        ui.Spaced(fonts.Display(34), "GUARDIAN", 395, 179, 6, Ui.Ink, Ui.A(Ui.Glow, 0.14f));
        ui.Rule(195, 595, 213, Ui.A(Ui.Teal, 0.35f));
        ui.Text(mono14, "ORIGINAL 2001 - CST 238 FINAL PROJECT", 395, 243, Ui.Ink, Align.Center);
        ui.Text(mono14, "MODERNIZED IN .NET / MONOGAME", 395, 269, Ui.Ink, Align.Center);
        ui.Text(mono14, $"VERSION {Version}", 395, 295, Ui.Dim, Align.Center);
        ui.Text(mono12, "CREDITS", 395, 337, Ui.Dim, Align.Center);
        ui.Text(mono14, "[ names supplied by the project owner ]", 395, 359, new Color(200, 214, 235), Align.Center);
        ui.Text(mono12, "FONTS  ORBITRON + SHARE TECH MONO (SIL OFL 1.1)", 395, 393, Ui.Dim, Align.Center);
        if (RepositoryUrl is not null)
            ui.Text(mono12, RepositoryUrl, 395, 407, Ui.Dim, Align.Center);
        ui.Text(mono12, "ANY KEY / ESC  BACK", 395, 421, Ui.Dim, Align.Center);
        ui.End();
    }
}
