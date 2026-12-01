using Guardian.Core;
using Microsoft.Xna.Framework;

namespace Guardian.Game;

/// <summary>
/// Starfield (three parallax layers, speeds from art-direction 1.3) plus a few slow enemy sprites.
/// Shared by every screen; menus draw it dimmed, gameplay draws only the stars.
/// </summary>
public sealed class Backdrop
{
    private sealed class Drifter(EnemyDefinition def, float x, float y, float vx)
    {
        public EnemyDefinition Def { get; } = def;
        public float X { get; set; } = x;
        public float Y { get; } = y;
        public float Vx { get; } = vx;
    }

    private static readonly float[] StarSpeed = [6f, 16f, 38f];
    private static readonly float[] StarAlpha = [0.4f, 0.65f, 0.95f];
    private static readonly int[] StarSize = [1, 1, 2];
    private const float DrifterMargin = 120f;

    private readonly (float X, float Y, int Layer)[] _stars = new (float, float, int)[205];
    private readonly Drifter[] _drifters =
    [
        new(EnemyCatalog.BigRock, 70, 130, 10),
        new(EnemyCatalog.Comet, 700, 70, -8),
        new(EnemyCatalog.Alien, 40, 470, 14),
        new(EnemyCatalog.SmallRock, 740, 430, -12),
    ];

    public Backdrop()
    {
        var rng = new Random(12345);
        for (int i = 0; i < _stars.Length; i++)
        {
            int layer = i < 120 ? 0 : i < 180 ? 1 : 2;
            _stars[i] = (rng.Next(GameConfig.ScreenWidth), rng.Next(GameConfig.ScreenHeight), layer);
        }
    }

    /// <summary>Moves the stars and drifters. <paramref name="speed"/> 0.1 gives the pause screen's slow drift.</summary>
    public void Update(float dt, float speed = 1f)
    {
        for (int i = 0; i < _stars.Length; i++)
        {
            var (x, y, layer) = _stars[i];
            y += StarSpeed[layer] * dt * speed;
            if (y >= GameConfig.ScreenHeight) y -= GameConfig.ScreenHeight;
            _stars[i] = (x, y, layer);
        }

        float span = GameConfig.ScreenWidth + 2 * DrifterMargin;
        foreach (var d in _drifters)
        {
            d.X += d.Vx * dt * speed;
            d.X = ((d.X + DrifterMargin) % span + span) % span - DrifterMargin;   // wrap off either side
        }
    }

    /// <summary>Dark background fill and stars. Call inside an open batch.</summary>
    public void DrawStars(Ui ui)
    {
        ui.Fill(Ui.FullScreen, new Color(5, 7, 15));
        foreach (var (x, y, layer) in _stars)
            ui.Fill(new Rectangle((int)x, (int)y, StarSize[layer], StarSize[layer]), Ui.A(Color.White, StarAlpha[layer]));
    }

    /// <summary>Menu backdrop: stars, drifting enemies, then 59% black (ui-spec section 0).</summary>
    public void DrawMenu(Ui ui)
    {
        DrawStars(ui);
        foreach (var d in _drifters)
            ui.Sprite(SpriteSet.Modern, Ui.EnemySprite(d.Def.Type), d.Def.Width, d.Def.Height,
                new Rectangle((int)d.X, (int)d.Y, d.Def.Width, d.Def.Height), Color.White);
        ui.Fill(Ui.FullScreen, new Color(0, 0, 0, 150));
    }
}
