namespace Guardian.Core;

/// <summary>What changed when a score update raised the level.</summary>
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

    /// <summary>Adds (or subtracts) points. Returns the level-up if the level rose (Player.cpp:78-85), else null.</summary>
    public LevelUp? AddScore(int points)
    {
        Score += points;                                    // Player.cpp:70, may go negative
        int target = GameConfig.LevelForScore(Score);
        if (target <= Level) return null;                   // Player.cpp:78

        Level = target;                                     // Player.cpp:80
        bool speedUp = Level % GameConfig.SpeedUpEveryLevels == 0;   // Player.cpp:82
        bool extra = GameConfig.GrantsExtraLife(Level);              // Player.cpp:84
        if (extra) Lives++;
        return new LevelUp(Level, extra, speedUp);
    }

    /// <summary>Records a missed rock; true when it was the 3rd and a life is lost (Guardian.cpp:593).</summary>
    public bool RegisterMiss(int rockPoints)
    {
        AddScore(-rockPoints * GameConfig.MissPenaltyMultiplier);   // Rocks.cpp:72
        Misses++;
        if (Misses < GameConfig.MissesPerLife) return false;
        LoseLife();
        return true;
    }

    /// <summary>Loses a life (ship hit or 3rd miss) and resets the miss counter (Guardian.cpp:598).</summary>
    public void LoseLife()
    {
        Lives--;
        Misses = 0;
    }

    public bool IsGameOver => Lives <= 0;   // Guardian.cpp:602
}
