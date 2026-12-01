using FontStashSharp;

namespace Guardian.Game;

/// <summary>Orbitron (display) and Share Tech Mono (body) from Content/Fonts, loaded once. Missing files are skipped.</summary>
public sealed class UiFonts
{
    private readonly FontSystem _display = new();
    private readonly FontSystem _mono = new();

    public UiFonts()
    {
        AddFont(_display, Path.Combine("orbitron", "Orbitron-Variable.ttf"));
        AddFont(_mono, Path.Combine("share-tech-mono", "ShareTechMono-Regular.ttf"));
    }

    public SpriteFontBase Display(int size) => _display.GetFont(size);

    public SpriteFontBase Mono(int size) => _mono.GetFont(size);

    private static void AddFont(FontSystem system, string relative)
    {
        string path = Path.Combine(AppContext.BaseDirectory, "Content", "Fonts", relative);
        if (File.Exists(path)) system.AddFont(File.ReadAllBytes(path));
    }
}
