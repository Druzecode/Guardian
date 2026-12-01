using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

/// <summary>Pilot name before a new game. Pre-filled with the last pilot and fully selected, so typing replaces it.</summary>
public sealed class NameEntryScreen(GameServices services) : Screen(services)
{
    private const float FlashSeconds = 0.15f;
    private const float CursorPeriod = 1.06f;   // 530 ms on, 530 ms off

    private string _name = services.Settings.LastPilot;
    private bool _selectAll = services.Settings.LastPilot.Length > 0;
    private float _flash, _time;

    public override void Update(float dt)
    {
        _time += dt;
        _flash = Math.Max(0, _flash - dt);
        Services.Backdrop.Update(dt);
        var input = Services.Input;

        foreach (char c in input.Typed)
        {
            if (!PilotName.IsAllowed(c)) continue;
            if (_selectAll) { _name = ""; _selectAll = false; }
            if (_name.Length < PilotName.MaxLength) _name += c;
        }

        if (input.Pressed(Keys.Back))
        {
            if (_selectAll) _name = "";
            else if (_name.Length > 0) _name = _name[..^1];
            _selectAll = false;
        }

        if (input.Pressed(Keys.Escape))
        {
            Manager.Pop();
            return;
        }

        if (input.Pressed(Keys.Enter))
        {
            string pilot = _name.Trim();
            if (pilot.Length == 0)
            {
                _flash = FlashSeconds;   // empty or all spaces: red flash, stay here
                return;
            }
            Services.Settings.SetLastPilot(pilot);
            Manager.Replace(new GameplayScreen(Services, pilot));
        }
    }

    public override void Draw(Ui ui)
    {
        var fonts = Services.Fonts;
        var mono12 = fonts.Mono(12);
        var mono24 = fonts.Mono(24);

        ui.Begin(SpriteSet.Modern);
        Services.Backdrop.DrawMenu(ui);
        ui.Panel(new Rectangle(185, 185, 420, 200));
        ui.Text(fonts.Display(20), "ENTER PILOT NAME", 395, 217, Ui.Ink, Align.Center);
        ui.Rule(215, 575, 238, Ui.A(Ui.Teal, 0.35f));

        var field = new Rectangle(215, 252, 360, 44);
        ui.Fill(field, Ui.Field);
        ui.Border(field, _flash > 0 ? Ui.Danger : Ui.A(Ui.Glow, 0.86f));

        // Widths in logical pixels: Ui positions and sizes shapes in logical units, but MeasureString returns window pixels.
        float textWidth = ui.Width(mono24, _name);
        if (_selectAll && _name.Length > 0)
            ui.Fill(new Rectangle(229, 262, (int)MathF.Ceiling(textWidth), 24), Ui.A(Ui.Teal, 0.45f));
        ui.Text(mono24, _name, 229, 274, Ui.Ink);

        if (!_selectAll && _time % CursorPeriod < CursorPeriod / 2f)
            ui.Fill(new Rectangle((int)MathF.Round(229 + textWidth) + 1, 261, 2, 26), Ui.Glow);

        ui.Text(mono12, $"{_name.Length} / {PilotName.MaxLength}", 575, 310, Ui.Dim, Align.Right);
        ui.Text(mono12, "LETTERS, DIGITS, SPACE", 215, 310, Ui.Dim);
        ui.Text(mono12, "ENTER  START        ESC  BACK", 395, 350, Ui.Dim, Align.Center);
        ui.End();
    }
}
