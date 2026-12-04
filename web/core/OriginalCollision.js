(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core/OriginalCollision.cs. The original's coarse hit tests, reproduced faithfully.
// All y values are world y; cy defaults to GameConfig.playfieldHeight.
const { GameConfig } = G;

G.OriginalCollision = Object.freeze({
  // Rock::HitRock (Rock.cpp:157-173). Only the shot's top y is tested vertically, against [y1-20, y2] inclusive;
  // horizontally either edge of the 8-px shot must lie strictly inside (x1, x2); rocks whose bottom is at or
  // below cy-155 cannot be hit.
  // rockHitHeight: sprite height, or 40 for split halves (Rock.cpp:78).
  shotHitsRock(shotX, shotY, rockX1, rockY1, rockWidth, rockHitHeight, cy = GameConfig.playfieldHeight) {
    const x1 = rockX1;
    const x2 = rockX1 + rockWidth;
    const y1 = rockY1;
    const y2 = rockY1 + rockHitHeight;
    const low = shotX;
    const high = shotX + GameConfig.shotWidth;

    if (!(shotY <= y2 && shotY >= y1 - 20)) return false;
    if (!((high > x1 && high < x2) || (low > x1 && low < x2))) return false;
    return y2 < cy - 155;
  },

  // Rocks::HitShip + Rock::HitShip (Rocks.cpp:247, Rock.cpp:177): vertical band (cy-154, cy-80) on the rock's
  // y1/y2, and strict x overlap with the 74-px ship.
  rockHitsShip(rockX1, rockY1, rockWidth, rockHitHeight, shipLeft, cy = GameConfig.playfieldHeight) {
    const x1 = rockX1;
    const x2 = rockX1 + rockWidth;
    const y1 = rockY1;
    const y2 = rockY1 + rockHitHeight;
    if (!(y2 > cy - 154 && y1 < cy - 80)) return false;
    return x2 > shipLeft && x1 < shipLeft + GameConfig.shipWidth;
  },

  // A rock is missed once its bottom reaches cy-30 (Rock.cpp:93).
  isMissed(rockY1, rockHitHeight, cy = GameConfig.playfieldHeight) {
    return rockY1 + rockHitHeight >= cy - 30;
  },
});
})();
