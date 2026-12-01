using Guardian.Core;
using Microsoft.Xna.Framework;

namespace Guardian.Game;

/// <summary>Top-5 table. <paramref name="freshPlace"/> (1-based, 0 for none) highlights and pulses a new entry. Any key returns.</summary>
public sealed class HighScoresScreen(GameServices services, int freshPlace = 0) : Screen(services)
{
    private const float PulseSeconds = 1f;
    private const int PulseCount = 3;

    private float _time;

    public override void Update(float dt)
    {
        _time += dt;
        Services.Backdrop.Update(dt);
        if (Services.Input.AnyPressed()) Manager.Pop();
    }

    public override void Draw(Ui ui)
    {
        var fonts = Services.Fonts;
        var mono12 = fonts.Mono(12);
        var mono22 = fonts.Mono(22);
        var entries = Services.Scores.Entries;

        ui.Begin(SpriteSet.Modern);
        Services.Backdrop.DrawMenu(ui);

        int rows = IHighScoreTable.Size;
        int height = 140 + 40 * rows;
        int top = (GameConfig.ScreenHeight - height) / 2;
        ui.Panel(new Rectangle(145, top, 500, height));
        ui.Text(fonts.Display(24), "HIGH SCORES", 395, top + 34, Ui.Ink, Align.Center);
        ui.Rule(175, 615, top + 58, Ui.A(Ui.Teal, 0.35f));
        ui.Text(mono12, "RANK", 185, top + 76, Ui.Dim);
        ui.Text(mono12, "PILOT", 265, top + 76, Ui.Dim);
        ui.Text(mono12, "SCORE", 605, top + 76, Ui.Dim, Align.Right);

        for (int i = 0; i < rows; i++)
        {
            int cy = top + 112 + 40 * i;
            var entry = entries[i];
            bool empty = entry.Name.Length == 0 && entry.Score == 0;
            bool fresh = freshPlace == i + 1;

            if (fresh)
            {
                // Pulses 28% <-> 45% three times, then rests at 28%.
                float pulse = _time < PulseSeconds * PulseCount
                    ? 0.28f + 0.17f * (0.5f + 0.5f * MathF.Sin(MathF.Tau * _time / PulseSeconds))
                    : 0.28f;
                var band = new Rectangle(169, cy - 18, 452, 36);
                ui.Fill(band, Ui.A(Ui.Teal, pulse));
                ui.Border(band, Ui.A(Ui.Glow, 0.8f));
            }

            if (empty)
            {
                ui.Text(mono22, (i + 1).ToString(), 185, cy, Ui.Dim);
                ui.Text(mono22, "---", 265, cy, Ui.Dim);
                ui.Text(mono22, "0", 605, cy, Ui.Dim, Align.Right);
            }
            else
            {
                ui.Text(mono22, (i + 1).ToString(), 185, cy, i == 0 ? Ui.Gold : Ui.Ink);
                // The name runs from x=265 up to the measured score column (right edge 605, 20 px gap),
                // minus the "NEW" tag for the fresh row. Legacy names can be long.
                string score = Ui.Thousands(entry.Score);
                float tagWidth = fresh ? 14 + ui.Width(mono12, "NEW") : 0;
                float maxName = 605 - ui.Width(mono22, score) - 20 - 265 - tagWidth;
                string name = ui.Clip(mono22, entry.Name, maxName);
                ui.Text(mono22, name, 265, cy, fresh ? Ui.Glow : Ui.Ink);
                if (fresh)
                    ui.Text(mono12, "NEW", 265 + ui.Width(mono22, name) + 14, cy, Ui.Glow);
                ui.Text(mono22, score, 605, cy, fresh ? Ui.Glow : Ui.Ink, Align.Right);
            }

            ui.Rule(175, 615, cy + 20, Ui.A(Ui.Teal, 0.14f));
        }

        ui.Text(mono12, "ANY KEY  BACK", 395, top + height - 20, Ui.Dim, Align.Center);
        ui.End();
    }
}
