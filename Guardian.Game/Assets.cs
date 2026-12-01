using Microsoft.Xna.Framework.Graphics;

namespace Guardian.Game;

/// <summary>Which sprite set is drawn. Modern textures are authored at 2x the logical size; classic are the 1x originals.</summary>
public enum SpriteSet { Modern, Classic }

/// <summary>
/// Loads PNGs at runtime with <see cref="Texture2D.FromStream"/> from <c>Content/Textures</c> next to the exe
/// (copied by the csproj). Chosen over MGCB: no content-builder tool or build step, and the art pipeline already
/// produces ready PNGs. PNGs are straight (non-premultiplied) alpha, so draw with <see cref="BlendState.NonPremultiplied"/>.
/// </summary>
public sealed class Assets
{
    private readonly Dictionary<(SpriteSet, string), Texture2D> _textures = [];
    private readonly Dictionary<string, Texture2D> _uiTextures = [];

    public Texture2D Pixel { get; }

    public Assets(GraphicsDevice device)
    {
        Pixel = new Texture2D(device, 1, 1);
        Pixel.SetData([Microsoft.Xna.Framework.Color.White]);

        foreach (var set in Enum.GetValues<SpriteSet>())
        {
            string dir = Path.Combine(AppContext.BaseDirectory, "Content", "Textures", set.ToString().ToLowerInvariant());
            if (!Directory.Exists(dir)) continue;
            foreach (string file in Directory.EnumerateFiles(dir, "*.png"))
            {
                using var stream = File.OpenRead(file);
                _textures[(set, Path.GetFileNameWithoutExtension(file))] = Texture2D.FromStream(device, stream);
            }
        }

        string uiDir = Path.Combine(AppContext.BaseDirectory, "Content", "Textures", "ui");
        if (Directory.Exists(uiDir))
        {
            foreach (string file in Directory.EnumerateFiles(uiDir, "*.png"))
            {
                using var stream = File.OpenRead(file);
                _uiTextures[Path.GetFileNameWithoutExtension(file)] = Texture2D.FromStream(device, stream);
            }
        }
    }

    /// <summary>UI texture from Content/Textures/ui (e.g. "avatar_192_round"), or null when it is not shipped.</summary>
    public Texture2D? UiTexture(string name) => _uiTextures.TryGetValue(name, out var t) ? t : null;

    /// <summary>Texture by name (e.g. "ship"); falls back to the other set if missing.</summary>
    public Texture2D Get(SpriteSet set, string name) =>
        _textures.TryGetValue((set, name), out var t) ? t
        : _textures.TryGetValue((set == SpriteSet.Modern ? SpriteSet.Classic : SpriteSet.Modern, name), out t) ? t
        : Pixel;

    /// <summary>Texture-pixels per logical pixel: 2 for modern, 1 for classic.</summary>
    public static int Scale(SpriteSet set) => set == SpriteSet.Modern ? 2 : 1;
}
