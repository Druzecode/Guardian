using System.Globalization;
using FontStashSharp;
using Guardian.Core;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;

namespace Guardian.Game;

public enum Align { Left, Center, Right }

/// <summary>
/// Immediate-mode drawing in logical canvas coordinates (790x570, top-left origin), colours and layout from docs/ui-spec.md.
/// Everything except <see cref="SetCanvas"/> must run between <see cref="Begin"/> and <see cref="End"/>.
/// </summary>
public sealed class Ui(SpriteBatch batch, Assets assets)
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

    private Matrix _canvas = Matrix.Identity;

    /// <summary>Logical-to-window transform, set by the game every frame.</summary>
    public void SetCanvas(Matrix canvas) => _canvas = canvas;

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

    public void Begin(SpriteSet set, Matrix? offset = null)
    {
        var sampler = set == SpriteSet.Modern ? SamplerState.LinearClamp : SamplerState.PointClamp;
        batch.Begin(samplerState: sampler, blendState: BlendState.NonPremultiplied,
            transformMatrix: (offset ?? Matrix.Identity) * _canvas);
    }

    public void End() => batch.End();

    public void Fill(Rectangle r, Color c) => batch.Draw(assets.Pixel, r, c);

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

    /// <summary>Text with its vertical centre on y (the spec's anchor convention).</summary>
    public void Text(SpriteFontBase font, string s, float x, float y, Color c, Align align = Align.Left)
    {
        Vector2 size = font.MeasureString(s);
        float left = align switch
        {
            Align.Center => x - size.X / 2f,
            Align.Right => x - size.X,
            _ => x,
        };
        font.DrawText(batch, s, new Vector2(left, y - size.Y / 2f), c);
    }

    /// <summary>Centred text with extra space between glyphs and an optional glow colour drawn behind it.</summary>
    public void Spaced(SpriteFontBase font, string s, float cx, float cy, float spacing, Color c, Color? glow = null)
    {
        float total = spacing * Math.Max(0, s.Length - 1);
        foreach (char ch in s) total += font.MeasureString(ch.ToString()).X;
        float left = cx - total / 2f;
        if (glow is Color g)
            foreach (var (dx, dy) in Halo) DrawSpaced(font, s, left + dx, cy + dy, spacing, g);
        DrawSpaced(font, s, left, cy, spacing, c);
    }

    private void DrawSpaced(SpriteFontBase font, string s, float left, float cy, float spacing, Color c)
    {
        float x = left;
        foreach (char ch in s)
        {
            string one = ch.ToString();
            Text(font, one, x, cy, c);
            x += font.MeasureString(one).X + spacing;
        }
    }

    /// <summary>Draws a sprite cropped from its logical size (texture is 2x for the modern set) into <paramref name="dest"/>.</summary>
    public void Sprite(SpriteSet set, string name, int w, int h, Rectangle dest, Color c)
    {
        int s = Assets.Scale(set);
        batch.Draw(assets.Get(set, name), dest, new Rectangle(0, 0, w * s, h * s), c);
    }

    public void Sprite(SpriteSet set, string name, int x, int y, int w, int h, Color c) =>
        Sprite(set, name, w, h, new Rectangle(x, y, w, h), c);

    /// <summary>Whole texture scaled into <paramref name="dest"/> (for art that is not cropped to a logical size).</summary>
    public void Image(SpriteSet set, string name, Rectangle dest, Color c) =>
        batch.Draw(assets.Get(set, name), dest, c);
}
