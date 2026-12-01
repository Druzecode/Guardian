namespace Guardian.Core;

/// <summary>
/// The original's hit tests, reproduced faithfully (they are coarse, not a generic AABB overlap).
/// The gameplay port may improve them later, deliberately and explicitly; these are the reference.
/// All y values are world y; <c>cy</c> defaults to <see cref="GameConfig.PlayfieldHeight"/>.
/// </summary>
public static class OriginalCollision
{
    /// <summary>
    /// Rock::HitRock (Rock.cpp:157-173). Only the shot's TOP y is tested vertically, against
    /// [y1-20, y2] inclusive; horizontally either edge of the 8-px shot must lie strictly inside (x1, x2);
    /// and rocks whose bottom is at or below cy-155 cannot be hit.
    /// </summary>
    /// <param name="rockHitHeight">Height used for y2: the sprite height, or 40 for split halves (Rock.cpp:78).</param>
    public static bool ShotHitsRock(int shotX, int shotY, int rockX1, int rockY1, int rockWidth, int rockHitHeight, int cy = GameConfig.PlayfieldHeight)
    {
        int x1 = rockX1, x2 = rockX1 + rockWidth;
        int y1 = rockY1, y2 = rockY1 + rockHitHeight;
        int low = shotX, high = shotX + GameConfig.ShotWidth;

        if (!(shotY <= y2 && shotY >= y1 - 20)) return false;
        if (!((high > x1 && high < x2) || (low > x1 && low < x2))) return false;
        return y2 < cy - 155;
    }

    /// <summary>
    /// Rocks::HitShip + Rock::HitShip (Rocks.cpp:247, Rock.cpp:177): vertical band (cy-154, cy-80) on the rock's
    /// y1/y2, and x overlap with the 74-px ship, both strict.
    /// </summary>
    public static bool RockHitsShip(int rockX1, int rockY1, int rockWidth, int rockHitHeight, int shipLeft, int cy = GameConfig.PlayfieldHeight)
    {
        int x1 = rockX1, x2 = rockX1 + rockWidth;
        int y1 = rockY1, y2 = rockY1 + rockHitHeight;
        if (!(y2 > cy - 154 && y1 < cy - 80)) return false;
        return x2 > shipLeft && x1 < shipLeft + GameConfig.ShipWidth;
    }

    /// <summary>A rock is missed once its bottom reaches cy-30 (Rock.cpp:93).</summary>
    public static bool IsMissed(int rockY1, int rockHitHeight, int cy = GameConfig.PlayfieldHeight) =>
        rockY1 + rockHitHeight >= cy - 30;
}
