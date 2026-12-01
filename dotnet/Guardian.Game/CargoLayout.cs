using Guardian.Core;
using Microsoft.Xna.Framework;

namespace Guardian.Game;

/// <summary>
/// The cargo ship rectangle, the single source for every place that draws or flashes it. Modern art spans the whole
/// playfield (790x70 at the field's left edge); classic is the original 400-wide ship, centred. Coordinates are world
/// coordinates (the playfield is drawn 60 px down).
/// </summary>
public static class CargoLayout
{
    public const int Height = 70;
    public const int ClassicWidth = 400;

    public static int Width(bool classic) => classic ? ClassicWidth : GameConfig.PlayfieldWidth;

    public static Rectangle Dest(bool classic)
    {
        int width = Width(classic);
        return new Rectangle((GameConfig.PlayfieldWidth - width) / 2, GameConfig.CargoTopY, width, Height);
    }
}
