using Guardian.Core;
using Guardian.Game.Effects;
using Microsoft.Xna.Framework;

namespace Guardian.Game;

/// <summary>
/// Gameplay HUD band (ui-spec section 1), laid out in logical pixels. <see cref="Ui"/> renders the text at window
/// resolution. Breach pips are drawn in the world by <see cref="EffectsDirector"/>, which also owns the reactions
/// (flashes, pulses, pops).
/// </summary>
public static class Hud
{
    private static readonly Color PanelFill = new(6, 10, 26);
    private static readonly Color Track = new(14, 23, 48);   // #0E1730

    public static void Draw(Ui ui, UiFonts fonts, EffectsDirector fx, GameSimulation sim, string pilot)
    {
        var p = sim.Progress;
        var mono12 = fonts.Mono(12);
        var mono14 = fonts.Mono(14);

        // Bar: 32 px panel with a 1 px teal bottom border, then a 28 px tail fading from 70% to 0%.
        ui.Fill(new Rectangle(0, 0, GameConfig.ScreenWidth, 32), Ui.A(PanelFill, 0.7f));
        ui.Rule(0, GameConfig.ScreenWidth, 31, Ui.A(Ui.Teal, 0.6f));
        for (int y = 32; y < GameConfig.PlayfieldTopOffset; y++)
        {
            float t = (y - 32) / (float)(GameConfig.PlayfieldTopOffset - 32);
            ui.Fill(new Rectangle(0, y, GameConfig.ScreenWidth, 1), Ui.A(PanelFill, 0.7f * (1 - t)));
        }

        // Pilot name (from name entry).
        ui.Text(mono12, "PILOT", 16, 16, Ui.Dim);
        ui.Text(mono14, pilot, 16 + ui.Width(mono12, "PILOT ") + 2, 16, Ui.Ink);

        // Score: 6 digits, zero padded; pops to 115% and tints teal after a gain.
        ui.Text(mono12, "SCORE", 184, 16, Ui.Dim);
        float pop = fx.ScorePopScale;
        var scoreFont = fonts.Mono((int)Math.Round(18 * pop));
        ui.Text(scoreFont, p.Score.ToString("D6"), 184 + ui.Width(mono12, "SCORE") + 4, 16,
            pop > 1f ? Ui.Glow : Ui.Ink);

        // Level text centred on x=395, then a 90x6 progress bar (score % 500 / 500; full at max level).
        string levelText = $"LEVEL {p.Level}{(p.Level >= GameConfig.MaxLevel ? " MAX" : "")}";
        float textWidth = ui.Width(mono14, levelText);
        float groupLeft = 395 - (textWidth + 10 + 90) / 2f;
        ui.Text(mono14, levelText, groupLeft, 16, Ui.Ink);
        int barX = (int)Math.Round(groupLeft + textWidth + 10);
        var bar = new Rectangle(barX, 13, 90, 6);
        ui.Fill(bar, Track);
        ui.Border(bar, Ui.A(Ui.Teal, 0.43f));
        float fraction = p.Level >= GameConfig.MaxLevel ? 1f : ((p.Score % 500) + 500) % 500 / 500f;
        int fill = Math.Max(2, (int)Math.Round(fraction * 88));   // inside the 1 px border
        ui.Fill(new Rectangle(barX + 1, 14, fill, 4), Ui.Glow);

        // Lives: up to 6 icons, 28 px on a 32 px pitch, right-aligned to x=702.
        int lives = Math.Min(p.Lives, 6);
        if (lives > 0)
        {
            float groupWidth = (lives - 1) * 32 + 28;
            float x0 = 702 - groupWidth;
            int size = (int)Math.Round(28 * fx.LifePopScale);
            for (int i = 0; i < lives; i++)
            {
                float cx = x0 + i * 32 + 14, cy = 2 + 14;
                ui.Image(SpriteSet.Modern, "hud_ship_icon",
                    new Rectangle((int)Math.Round(cx - size / 2f), (int)Math.Round(cy - size / 2f), size, size), fx.LifeTint);
            }
        }

        // Accuracy, right-aligned at x=774 with its label 6 px to the left of the value.
        string accuracy = sim.ShotsFired == 0 ? "--" : $"{Math.Round(100.0 * sim.Hits / sim.ShotsFired)}%";
        ui.Text(mono14, accuracy, 774, 16, Ui.Ink, Align.Right);
        ui.Text(mono12, "ACC", 774 - ui.Width(mono14, accuracy) - 6, 16, Ui.Dim, Align.Right);
    }
}
