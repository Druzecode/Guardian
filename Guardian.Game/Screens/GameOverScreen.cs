using Guardian.Core;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

/// <summary>
/// Game over overlay. Records the score in the high-score table if it qualifies. A qualifying score shows the
/// table first (with the new row highlighted) after the first key press.
/// </summary>
public sealed class GameOverScreen : Screen
{
    private const float CountUpSeconds = 0.7f;
    private const int PlayAgain = 0, Scores = 1, Menu = 2, ButtonCount = 3;
    private static readonly string[] ButtonLabels = ["PLAY AGAIN", "HIGH SCORES", "MENU"];

    private readonly string _pilot;
    private readonly int _score, _level, _accuracy, _hits, _shots, _rank;
    private float _time;
    private int _button;
    private bool _scoresShown;

    public GameOverScreen(GameServices services, string pilot, int score, int level, int accuracy, int hits, int shots)
        : base(services)
    {
        _pilot = pilot;
        _score = score;
        _level = level;
        _accuracy = accuracy;
        _hits = hits;
        _shots = shots;

        _rank = services.Scores.Add(pilot, score);   // 0 when the score does not qualify
        if (_rank > 0)
        {
            try
            {
                services.Scores.Save();
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // The table stays in memory for this session if the file cannot be written.
            }
        }
    }

    public override bool IsOverlay => true;

    public override void Update(float dt)
    {
        _time += dt;
        var input = Services.Input;
        bool anyKey = input.AnyPressed();

        if (_time < CountUpSeconds)
        {
            if (anyKey) _time = CountUpSeconds;   // any key skips the score count-up
            return;
        }

        // The first key shows a new high score's table. Arrow keys are not that key: they move the selection.
        bool navigating = input.Pressed(Keys.Left) || input.Pressed(Keys.Right) || input.Pressed(Keys.Up) || input.Pressed(Keys.Down);
        if (_rank > 0 && !_scoresShown && anyKey && !navigating)
        {
            ShowScores();
            return;
        }

        if (input.Pressed(Keys.Left) || input.Pressed(Keys.Up)) _button = (_button + ButtonCount - 1) % ButtonCount;
        if (input.Pressed(Keys.Right) || input.Pressed(Keys.Down)) _button = (_button + 1) % ButtonCount;
        if (input.Pressed(Keys.Escape))
        {
            Manager.ReturnToTitle();
            return;
        }
        if (input.Pressed(Keys.Enter)) Activate();
    }

    private void Activate()
    {
        switch (_button)
        {
            case PlayAgain:
                Manager.Pop();   // drop this overlay, then replace the frozen game with a new one
                Manager.Replace(new GameplayScreen(Services, _pilot));
                break;
            case Scores:
                ShowScores();
                break;
            case Menu:
                Manager.ReturnToTitle();
                break;
        }
    }

    private void ShowScores()
    {
        _scoresShown = true;
        Manager.Push(new HighScoresScreen(Services, _rank));
    }

    public override void Draw(Ui ui)
    {
        var fonts = Services.Fonts;
        var mono12 = fonts.Mono(12);
        var mono20 = fonts.Mono(20);
        bool isNewHighScore = _rank > 0;

        ui.Begin(SpriteSet.Modern);
        ui.Fill(Ui.FullScreen, new Color(0, 0, 0, 171));   // 67% over the frozen game

        int banner = isNewHighScore ? 40 : 0;               // extra height and offset for the banner
        int top = (GameConfig.ScreenHeight - (340 + banner)) / 2;
        ui.Panel(new Rectangle(165, top, 460, 340 + banner));

        ui.Text(fonts.Display(32), "GAME OVER", 395, top + 38, Ui.DangerInk, Align.Center);
        ui.Rule(195, 595, top + 66, Ui.A(Ui.Danger, 0.43f));

        if (isNewHighScore)
        {
            var pill = new Rectangle(245, top + 80, 300, 30);
            ui.Fill(pill, Ui.A(Ui.Gold, 0.14f));
            ui.Border(pill, Ui.A(Ui.Gold, 0.78f));
            ui.Text(fonts.Mono(14), $"NEW HIGH SCORE!   RANK {_rank}", 395, top + 95, Ui.Gold, Align.Center);
        }

        ui.Text(mono12, "FINAL SCORE", 395, top + 88 + banner, Ui.Dim, Align.Center);
        float countUp = Math.Clamp(_time / CountUpSeconds, 0f, 1f);
        int shown = (int)(_score * countUp);
        ui.Spaced(fonts.Mono(44), Ui.Thousands(shown), 395, top + 124 + banner, 0, Ui.Ink,
            isNewHighScore ? Ui.A(Ui.Gold, 0.15f) : null);

        var stats = new (int X, string Label, string Value)[]
        {
            (242, "LEVEL", _level.ToString()),
            (395, "ACCURACY", $"{_accuracy}%"),
            (548, "HITS / SHOTS", $"{_hits} / {_shots}"),
        };
        foreach (var (x, label, value) in stats)
        {
            ui.Text(mono12, label, x, top + 168 + banner, Ui.Dim, Align.Center);
            ui.Text(mono20, value, x, top + 190 + banner, Ui.Ink, Align.Center);
        }

        for (int i = 0; i < ButtonCount; i++)
        {
            var r = new Rectangle(188 + i * 144, top + 230 + banner, 130, 36);
            bool selected = i == _button;
            if (selected)
            {
                ui.Fill(r, Ui.A(Ui.Teal, 0.25f));
                ui.Border(r, Ui.Glow);
            }
            else
            {
                ui.Fill(r, Ui.Field);
                ui.Border(r, Ui.A(Ui.Teal, 0.35f));
            }
            ui.Text(fonts.Display(13), ButtonLabels[i], r.Center.X, r.Center.Y, selected ? Ui.Ink : Ui.Dim, Align.Center);
        }

        ui.Text(mono12, "LEFT / RIGHT  SELECT      ENTER  CONFIRM", 395, top + 288 + banner, Ui.Dim, Align.Center);
        ui.End();
    }
}
