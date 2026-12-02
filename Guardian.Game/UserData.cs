namespace Guardian.Game;

/// <summary>
/// Per-user save folder: <c>%AppData%\Guardian</c> on Windows, <c>~/.config/Guardian</c> on Linux and macOS.
/// Saves that older builds wrote next to the exe are copied here once.
/// </summary>
public static class UserData
{
    /// <summary>
    /// The per-user folder. If the platform gives no ApplicationData folder, the exe folder is used so saves still work.
    /// </summary>
    public static string Folder { get; } = ResolveFolder();

    private static string ResolveFolder()
    {
        string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        return string.IsNullOrWhiteSpace(appData) ? AppContext.BaseDirectory : Path.Combine(appData, "Guardian");
    }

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
        string temp = target + ".migrating";
        try
        {
            // Copy under a temporary name, then rename, so a half-written copy never counts as migrated.
            Directory.CreateDirectory(Folder);
            File.Copy(old, temp, overwrite: true);
            File.Move(temp, target, overwrite: false);
        }
        catch (Exception)
        {
            // Migration is best effort: leave the old file where it is and start without it.
            try { if (File.Exists(temp)) File.Delete(temp); } catch (Exception) { /* ignore */ }
        }
    }
}
