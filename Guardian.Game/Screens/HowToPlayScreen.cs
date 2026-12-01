using Guardian.Core;
using Microsoft.Xna.Framework;

namespace Guardian.Game;

/// <summary>Static controls, enemy and rules reference (replaces GuardianHelp.chm). Any key returns.</summary>
public sealed class HowToPlayScreen(GameServices services) : Screen(services)
{
    private static readonly (string[] Keys, string Label)[] Controls =
    [
        (["LEFT", "RIGHT"], "MOVE"),
        (["SPACE"], "FIRE"),
        (["P"], "PAUSE"),
        (["ESC"], "MENU"),
    ];

    private static readonly (EnemyDefinition Def, string Name, string Note)[] Enemies =
    [
        (EnemyCatalog.SmallRock, "SMALL ROCK", "falls straight down"),
        (EnemyCatalog.BigRock, "BIG ROCK", "splits into two small rocks"),
        (EnemyCatalog.Comet, "COMET", "falls straight down"),
        (EnemyCatalog.Alien, "ALIEN", "flies sideways, never descends"),
    ];

    public override void Update(float dt)
    {
        Services.Backdrop.Update(dt);
        if (Services.Input.AnyPressed()) Manager.Pop();
    }

    public override void Draw(Ui ui)
    {
        var fonts = Services.Fonts;
        var mono12 = fonts.Mono(12);
        var mono13 = fonts.Mono(13);
        var mono14 = fonts.Mono(14);
        var mono20 = fonts.Mono(20);

        ui.Begin(SpriteSet.Modern);
        Services.Backdrop.DrawMenu(ui);
        ui.Panel(new Rectangle(75, 40, 640, 500));
        ui.Text(fonts.Display(24), "HOW TO PLAY", 395, 72, Ui.Ink, Align.Center);
        ui.Rule(105, 685, 96, Ui.A(Ui.Teal, 0.35f));

        // Controls: key caps, then the label 14 px after the last cap.
        ui.Text(mono12, "CONTROLS", 107, 118, Ui.Dim);
        float x = 107;
        foreach (var (keys, label) in Controls)
        {
            foreach (string key in keys)
            {
                int w = (int)MathF.Ceiling(ui.Width(mono13, key)) + 20;   // logical px, like the layout
                var cap = new Rectangle((int)x, 132, w, 26);
                ui.Fill(cap, new Color(20, 32, 64));
                ui.Border(cap, Ui.Teal);
                ui.Text(mono13, key, cap.Center.X, cap.Center.Y, Ui.Ink, Align.Center);
                x += w + 6;
            }
            x -= 6;
            ui.Text(mono14, label, x + 14, 145, Ui.Ink);
            x += 14 + ui.Width(mono14, label) + 24;
        }

        ui.Text(mono12, "ENEMIES", 107, 188, Ui.Dim);
        ui.Text(mono12, "POINTS", 405, 188, Ui.Dim);
        ui.Text(mono12, "FROM LEVEL", 495, 188, Ui.Dim);
        for (int i = 0; i < Enemies.Length; i++)
        {
            var (def, name, note) = Enemies[i];
            int top = 202 + 52 * i;

            // Sprite fits a 96x50 box at x=107, scaled down if needed and centred.
            float scale = Math.Min(1f, Math.Min(96f / def.Width, 50f / def.Height));
            int dw = (int)Math.Round(def.Width * scale), dh = (int)Math.Round(def.Height * scale);
            var dest = new Rectangle(107 + (96 - dw) / 2, top + (50 - dh) / 2, dw, dh);
            ui.Sprite(SpriteSet.Modern, Ui.EnemySprite(def.Type), def.Width, def.Height, dest, Color.White);

            ui.Text(fonts.Display(14), name, 217, top + 17, Ui.Ink);
            ui.Text(mono12, note, 217, top + 38, Ui.Dim);
            ui.Text(mono20, def.Points.ToString(), 405, top + 25, Ui.Gold);
            ui.Text(mono20, def.UnlockLevel.ToString(), 495, top + 25, Ui.Ink);
        }

        ui.Rule(105, 685, 416, Ui.A(Ui.Teal, 0.24f));
        string[] keywords = ["LIVES", "BREACH", "LEVELS"];
        string[] rules =
        [
            $"You start with {GameConfig.StartingLives}. A rock hitting your ship costs a life.",
            "3 rocks past you also cost a life, and score loses double its points.",
            $"Level up every {GameConfig.PointsPerLevel} points (max {GameConfig.MaxLevel}). Every {GameConfig.ExtraLifeEveryLevels}th level gives an extra life.",
        ];
        for (int i = 0; i < rules.Length; i++)
        {
            int y = 438 + 24 * i;
            ui.Text(mono13, keywords[i], 107, y, Ui.Glow);
            ui.Text(mono13, rules[i], 185, y, Ui.Ink);
        }

        ui.Text(mono12, "ANY KEY / ESC  BACK", 395, 524, Ui.Dim, Align.Center);
        ui.End();
    }
}
