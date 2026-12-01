namespace Guardian.Core;

/// <summary>What happened when one level was reached.</summary>
public readonly record struct LevelUp(int NewLevel, bool ExtraLife, bool RockSpeedUp);

/// <summary>
/// Score, level, lives and miss counter with the original's rules (Player.cpp:67-88, Guardian.cpp:593-598).
/// The level is a HIGH-WATER MARK: it never decreases, and level-up effects fire only on a rise.
/// </summary>
public sealed class PlayerProgress
{
    public int Score { get; private set; }
    public int Level { get; private set; } = 1;
    public int Lives { get; private set; } = GameConfig.StartingLives;
    public int Misses { get; private set; }

    /// <summary>
    /// Adds (or subtracts) points. Returns one <see cref="LevelUp"/> for EVERY level crossed, in order
    /// (Player.cpp:78-85 treats each level as its own event: speed-up at multiples of 3, extra life at multiples of 4).
    /// Empty when the level did not rise.
    /// </summary>
    public IReadOnlyList<LevelUp> AddScore(int points)
    {
        Score += points;                                    // Player.cpp:70, may go negative
        int target = GameConfig.LevelForScore(Score);
        if (target <= Level) return [];                     // Player.cpp:78

        var ups = new List<LevelUp>(target - Level);
        while (Level < target)
        {
            Level++;                                        // Player.cpp:80
            bool speedUp = Level % GameConfig.SpeedUpEveryLevels == 0;   // Player.cpp:82
            bool extra = GameConfig.GrantsExtraLife(Level);              // Player.cpp:84
            if (extra) Lives++;
            ups.Add(new LevelUp(Level, extra, speedUp));
        }
        return ups;
    }

    /// <summary>
    /// Records one missed rock: deducts 2x its points (Rocks.cpp:72) and counts it (Rocks.cpp:80).
    /// Does NOT lose a life; call <see cref="ResolveTick"/> once per rock-move tick (Guardian.cpp:593).
    /// </summary>
    public IReadOnlyList<LevelUp> RegisterMiss(int rockPoints)
    {
        Misses++;
        return AddScore(-rockPoints * GameConfig.MissPenaltyMultiplier);
    }

    /// <summary>
    /// The once-per-rock-tick life check: if the ship was hit OR 3+ misses have accumulated, exactly ONE life is lost
    /// and the counter resets (Guardian.cpp:593-598). Returns true when a life was lost.
    /// </summary>
    public bool ResolveTick(bool shipHit)
    {
        if (!shipHit && Misses < GameConfig.MissesPerLife) return false;
        Lives--;
        Misses = 0;
        return true;
    }

    public bool IsGameOver => Lives <= 0;   // Guardian.cpp:602
}
