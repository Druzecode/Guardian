using System.Globalization;
using FontStashSharp;
using Guardian.Core;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;

namespace Guardian.Game;

public enum Align { Left, Center, Right }

/// <summary>
/// Immediate-mode drawing in logical coordinates (790x570, top-left origin), colours and layout from docs/ui-spec.md.
/// Shapes and sprites are converted to window pixels, and text is drawn at window resolution (fonts are sized by
/// <see cref="UiFonts.Scale"/>) in a final pass at the end of each <see cref="Begin"/>/<see cref="End"/> block, so it
/// stays crisp at any window size. Text is drawn on top of the shapes in its block.
/// </summary>
public sealed class Ui(SpriteBatch batch, Assets assets, UiFonts fonts)
{
    public static readonly Color Ink = new(232, 244, 255);
    public static readonly Color Dim = new(127, 147, 181);
    public static readonly Color Teal = new(18, 163, 163);
    public static readonly Color Glow = new(79, 232, 224);
    public static readonly Color Gold = new(255, 228, 92);
    public static readonly Color Danger = new(255, 59, 48);
    public static readonly Color DangerInk = new(255, 107, 94);
    public static readonly Color Field = new(10, 18, 40);
    public static readonly Rectangle FullScreen = new(0, 0, GameConfig.ScreenWidth, GameConfig.ScreenHeight);

    private static readonly Color PanelFill = new(6, 10, 26);
    private static readonly (int X, int Y)[] Halo = [(-2, 0), (2, 0), (0, -2), (0, 2), (-2, -2), (2, 2), (-2, 2), (2, -2)];

    private Matrix _canvas = Matrix.Identity;   // logical -> window
    private Matrix _current = Matrix.Identity;  // offset * canvas for the open block
    private readonly List<(SpriteFontBase Font, string Text, Vector2 Pos, Color Color)> _text = [];

    /// <summary>Logical-to-window transform, set by the game every frame. Also sizes the fonts.</summary>
    public void SetCanvas(Matrix canvas)
    {
        _canvas = canvas;
        fonts.Scale = Scale;
    }

    /// <summary>Window pixels per logical pixel.</summary>
    public float Scale => _canvas.M11;

    /// <summary>The underlying batch and canvas transform, for code (effects) that draws with its own blend states.</summary>
    public SpriteBatch Batch => batch;
    public Matrix Canvas => _canvas;

    /// <summary>Same colour with the given alpha (0..1). Not Color * alpha, which would also darken the colour.</summary>
    public static Color A(Color c, float alpha) => new((int)c.R, (int)c.G, (int)c.B, (int)(alpha * 255));

    public static string Thousands(int n) => n.ToString("N0", CultureInfo.InvariantCulture);

    /// <summary>Texture name for an enemy type (the names used by the classic and modern sets).</summary>
    public static string EnemySprite(EnemyType type) => type switch
    {
        EnemyType.BigRock => "enemy_rock_big",
        EnemyType.Comet => "enemy_comet",
        EnemyType.Alien => "enemy_alien",
        _ => "enemy_rock_small",
    };

    /// <summary>Opens a block. <paramref name="offset"/> is a logical-space translation (e.g. the playfield offset or screen shake).</summary>
    public void Begin(SpriteSet set, Matrix? offset = null)
    {
        _current = (offset ?? Matrix.Identity) * _canvas;
        _text.Clear();
        var sampler = set == SpriteSet.Modern ? SamplerState.LinearClamp : SamplerState.PointClamp;
        batch.Begin(samplerState: sampler, blendState: BlendState.NonPremultiplied);
    }

    /// <summary>Closes a block and draws its text on top at window resolution.</summary>
    public void End()
    {
        batch.End();
        if (_text.Count == 0) return;
        batch.Begin(samplerState: SamplerState.LinearClamp, blendState: BlendState.NonPremultiplied);
        foreach (var t in _text) t.Font.DrawText(batch, t.Text, t.Pos, t.Color);
        batch.End();
        _text.Clear();
    }

    /// <summary>
    /// Like <see cref="Begin"/>, but everything (including text) is scaled by the canvas matrix. For code that
    /// draws in logical units with fonts from <see cref="UiFonts.LogicalMono"/>; text drawn this way is bitmap-scaled.
    /// </summary>
    public void BeginLogical(SpriteSet set, Matrix? offset = null)
    {
        var sampler = set == SpriteSet.Modern ? SamplerState.LinearClamp : SamplerState.PointClamp;
        batch.Begin(samplerState: sampler, blendState: BlendState.NonPremultiplied,
            transformMatrix: (offset ?? Matrix.Identity) * _canvas);
    }

    private Vector2 ToWindow(float x, float y) => Vector2.Transform(new Vector2(x, y), _current);

    private Rectangle ToWindow(Rectangle r)
    {
        var a = ToWindow(r.X, r.Y);
        var b = ToWindow(r.Right, r.Bottom);
        int x = (int)MathF.Round(a.X), y = (int)MathF.Round(a.Y);
        return new Rectangle(x, y, Math.Max(1, (int)MathF.Round(b.X) - x), Math.Max(1, (int)MathF.Round(b.Y) - y));
    }

    public void Fill(Rectangle r, Color c) => batch.Draw(assets.Pixel, ToWindow(r), c);

    public void Border(Rectangle r, Color c)
    {
        Fill(new Rectangle(r.X, r.Y, r.Width, 1), c);
        Fill(new Rectangle(r.X, r.Bottom - 1, r.Width, 1), c);
        Fill(new Rectangle(r.X, r.Y, 1, r.Height), c);
        Fill(new Rectangle(r.Right - 1, r.Y, 1, r.Height), c);
    }

    public void Rule(int x1, int x2, int y, Color c) => Fill(new Rectangle(x1, y, x2 - x1, 1), c);

    public void Panel(Rectangle r, float alpha = 0.88f)
    {
        Fill(r, A(PanelFill, alpha));
        Border(r, A(Teal, 0.6f));
    }

    /// <summary>Selected row: teal fill, glow border and, optionally, the chevron 14 px inside the left edge.</summary>
    public void Highlight(Rectangle r, bool chevron = true, float fill = 0.25f)
    {
        Fill(r, A(Teal, fill));
        Border(r, A(Glow, 0.8f));
        if (chevron) Chevron(r.X + 14, r.Center.Y - 7);
    }

    /// <summary>Menu row centred on cx: highlighted when selected, dim otherwise.</summary>
    public void MenuRow(SpriteFontBase font, string label, int cx, int cy, int width, bool selected)
    {
        if (selected) Highlight(new Rectangle(cx - width / 2, cy - 17, width, 34));
        Text(font, label, cx, cy, selected ? Ink : Dim, Align.Center);
    }

    /// <summary>9x14 right-pointing glow triangle drawn as one-pixel rows.</summary>
    public void Chevron(int x, int y)
    {
        for (int row = 0; row < 14; row++)
        {
            int w = (int)Math.Round(9 * (1 - Math.Abs(row - 6.5) / 6.5));
            if (w > 0) Fill(new Rectangle(x, y + row, w, 1), Glow);
        }
    }

    /// <summary>Width of <paramref name="s"/> in logical pixels.</summary>
    public float Width(SpriteFontBase font, string s) => font.MeasureString(s).X / Scale;

    /// <summary>Shortens <paramref name="s"/> with "..." so it is at most <paramref name="maxLogicalWidth"/> wide.</summary>
    public string Clip(SpriteFontBase font, string s, float maxLogicalWidth)
    {
        if (Width(font, s) <= maxLogicalWidth) return s;
        string t = s;
        while (t.Length > 0 && Width(font, t + "...") > maxLogicalWidth) t = t[..^1];
        return t + "...";
    }

    /// <summary>Text with its vertical centre on y (the spec's anchor convention).</summary>
    public void Text(SpriteFontBase font, string s, float x, float y, Color c, Align align = Align.Left)
    {
        Vector2 p = ToWindow(x, y);
        Vector2 size = font.MeasureString(s);
        float left = align switch
        {
            Align.Center => p.X - size.X / 2f,
            Align.Right => p.X - size.X,
            _ => p.X,
        };
        _text.Add((font, s, new Vector2(left, p.Y - size.Y / 2f), c));
    }

    /// <summary>Centred text with extra space between glyphs and an optional glow colour drawn behind it.</summary>
    public void Spaced(SpriteFontBase font, string s, float cx, float cy, float spacing, Color c, Color? glow = null)
    {
        Vector2 p = ToWindow(cx, cy);
        float sp = spacing * Scale;
        float total = sp * Math.Max(0, s.Length - 1);
        foreach (char ch in s) total += font.MeasureString(ch.ToString()).X;
        float left = p.X - total / 2f;
        if (glow is Color g)
            foreach (var (dx, dy) in Halo) AddSpaced(font, s, left + dx * Scale, p.Y + dy * Scale, sp, g);
        AddSpaced(font, s, left, p.Y, sp, c);
    }

    private void AddSpaced(SpriteFontBase font, string s, float left, float cyWindow, float spacingWindow, Color c)
    {
        float x = left;
        foreach (char ch in s)
        {
            string one = ch.ToString();
            var size = font.MeasureString(one);
            _text.Add((font, one, new Vector2(x, cyWindow - size.Y / 2f), c));
            x += size.X + spacingWindow;
        }
    }

    /// <summary>Draws a sprite cropped from its logical size (texture is 2x for the modern set) into <paramref name="dest"/>.</summary>
    public void Sprite(SpriteSet set, string name, int w, int h, Rectangle dest, Color c)
    {
        int s = Assets.Scale(set);
        batch.Draw(assets.Get(set, name), ToWindow(dest), new Rectangle(0, 0, w * s, h * s), c);
    }

    public void Sprite(SpriteSet set, string name, int x, int y, int w, int h, Color c) =>
        Sprite(set, name, w, h, new Rectangle(x, y, w, h), c);

    /// <summary>Whole texture scaled into <paramref name="dest"/> (for art that is not cropped to a logical size).</summary>
    public void Image(SpriteSet set, string name, Rectangle dest, Color c) =>
        batch.Draw(assets.Get(set, name), ToWindow(dest), c);

    /// <summary>Whole UI texture (e.g. the About avatar) scaled into <paramref name="dest"/>.</summary>
    public void Texture(Microsoft.Xna.Framework.Graphics.Texture2D texture, Rectangle dest, Color c) =>
        batch.Draw(texture, ToWindow(dest), c);
}
