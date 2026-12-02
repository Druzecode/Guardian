namespace Guardian.Game;

/// <summary>
/// Per-user save folder: <c>%AppData%\Guardian</c> on Windows, <c>~/.config/Guardian</c> on Linux and macOS.
/// Saves that older builds wrote next to the exe are copied here once.
/// </summary>
public static class UserData
{
    public static string Folder { get; } =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Guardian");

    public static string FileIn(string name) => Path.Combine(Folder, name);

    /// <summary>
    /// Copies <paramref name="name"/> from the exe folder when the per-user copy does not exist yet. Never overwrites.
    /// Failures are ignored: the game then starts with no saved data, as it does on a first run.
    /// </summary>
    public static void MigrateFromExeFolder(string name)
    {
        string old = Path.Combine(AppContext.BaseDirectory, name);
        string target = FileIn(name);
        if (File.Exists(target) || !File.Exists(old)) return;
        try
        {
            Directory.CreateDirectory(Folder);
            File.Copy(old, target);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // Leave the old file where it is.
        }
    }
}
