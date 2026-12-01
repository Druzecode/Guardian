using System.ComponentModel;
using System.Diagnostics;
using System.Reflection;
using Microsoft.Xna.Framework;

namespace Guardian.Game;

/// <summary>
/// About panel (ui-spec section 7). Enter opens the repository in the browser; Esc or any other key returns to the title.
/// </summary>
public sealed class AboutScreen(GameServices services) : Screen(services)
{
    private const string RepositoryUrl = "https://github.com/Druzecode/Guardian";

    private static readonly string Version =
        typeof(AboutScreen).Assembly.GetName().Version?.ToString(3) ?? "0.0.0";

    public override void Update(float dt)
    {
        Services.Backdrop.Update(dt);
        var input = Services.Input;

        if (input.Pressed(Microsoft.Xna.Framework.Input.Keys.Enter))
        {
            OpenRepository();
            return;
        }
        if (input.AnyPressed()) Manager.Pop();
    }

    private static void OpenRepository()
    {
        try
        {
            Process.Start(new ProcessStartInfo(RepositoryUrl) { UseShellExecute = true });
        }
        catch (Win32Exception)
        {
            // No browser available; the URL is shown on screen.
        }
    }

    public override void Draw(Ui ui)
    {
        var fonts = Services.Fonts;
        var mono12 = fonts.Mono(12);
        var mono14 = fonts.Mono(14);

        ui.Begin(SpriteSet.Modern);
        Services.Backdrop.DrawMenu(ui);
        ui.Panel(new Rectangle(165, 125, 460, 330));

        // Avatar 96x96 with a 2 px glow ring; a teal "D" disc if the texture is not shipped.
        var avatar = new Rectangle(195, 217, 96, 96);
        var texture = Services.Assets.UiTexture("avatar_192_round");
        if (texture is not null)
        {
            ui.Texture(texture, avatar, Color.White);
        }
        else
        {
            ui.Fill(avatar, Ui.A(Ui.Teal, 0.6f));
            ui.Text(fonts.Display(40), "D", avatar.Center.X, avatar.Center.Y, Ui.Ink, Align.Center);
        }
        var ring = Services.Assets.UiTexture("avatar_ring");
        if (ring is not null) ui.Texture(ring, new Rectangle(192, 214, 102, 102), Color.White);

        ui.Text(mono12, "CREDITS", 315, 233, Ui.Dim);
        ui.Text(fonts.Display(20), "Druzecode", 315, 259, Ui.Ink);
        ui.Text(mono12, RepositoryUrl, 315, 289, Ui.Glow);

        ui.Rule(195, 595, 331, Ui.A(Ui.Teal, 0.35f));
        ui.Text(mono14, "ORIGINAL 2001", 395, 353, Ui.Ink, Align.Center); // - CST 238 FINAL PROJECT
        ui.Text(mono14, "MODERNIZED IN .NET / MONOGAME 2026", 395, 377, Ui.Ink, Align.Center);
        ui.Text(mono14, $"VERSION {Version}", 395, 401, Ui.Dim, Align.Center);
        ui.Text(mono12, "FONTS  ORBITRON + SHARE TECH MONO (SIL OFL 1.1)", 395, 423, Ui.Dim, Align.Center);
        ui.Text(mono12, "Enter opens the repo in the browser      ESC  BACK", 395, 441, Ui.Dim, Align.Center);
        ui.End();
    }
}
