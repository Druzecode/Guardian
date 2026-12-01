using FontStashSharp;

namespace Guardian.Game;

/// <summary>
/// Orbitron (display) and Share Tech Mono (body) from Content/Fonts. Orbitron Bold is used when present, else the
/// variable font at its regular weight. Sizes are logical; <see cref="Display"/> and <see cref="Mono"/> scale them by
/// <see cref="Scale"/> (the window scale) so text is rasterised at window resolution. Missing files are skipped.
/// </summary>
public sealed class UiFonts
{
    private readonly FontSystem _display = new();
    private readonly FontSystem _mono = new();

    public UiFonts()
    {
        AddFont(_display, Path.Combine("orbitron", "Orbitron-Bold.ttf"), Path.Combine("orbitron", "Orbitron-Variable.ttf"));
        AddFont(_mono, Path.Combine("share-tech-mono", "ShareTechMono-Regular.ttf"));
    }

    /// <summary>Window pixels per logical pixel; set by <see cref="Ui.SetCanvas"/>.</summary>
    public float Scale { get; set; } = 1f;

    public SpriteFontBase Display(int size) => _display.GetFont(WindowSize(size));

    public SpriteFontBase Mono(int size) => _mono.GetFont(WindowSize(size));

    /// <summary>Unscaled fonts for code that draws through <see cref="Ui.BeginLogical"/>.</summary>
    public SpriteFontBase LogicalDisplay(int size) => _display.GetFont(size);

    public SpriteFontBase LogicalMono(int size) => _mono.GetFont(size);

    private int WindowSize(int size) => Math.Max(1, (int)Math.Round(size * Scale));

    private static void AddFont(FontSystem system, params string[] candidates)
    {
        foreach (string relative in candidates)
        {
            string path = Path.Combine(AppContext.BaseDirectory, "Content", "Fonts", relative);
            if (!File.Exists(path)) continue;
            system.AddFont(File.ReadAllBytes(path));
            return;
        }
    }
}
