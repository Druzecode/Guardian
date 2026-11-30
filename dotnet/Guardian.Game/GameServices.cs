using Guardian.Core;

namespace Guardian.Game;

/// <summary>Objects shared by every screen. Created once by <see cref="GuardianGame"/>.</summary>
public sealed class GameServices(Assets assets, UiFonts fonts, IHighScoreTable scores, PilotSettings settings, Action quit)
{
    public Assets Assets { get; } = assets;
    public UiFonts Fonts { get; } = fonts;
    public IHighScoreTable Scores { get; } = scores;
    public PilotSettings Settings { get; } = settings;
    public Backdrop Backdrop { get; } = new();
    public KeyInput Input { get; } = new();
    public Action Quit { get; } = quit;
}
