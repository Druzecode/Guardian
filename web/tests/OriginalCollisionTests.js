(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/OriginalCollisionTests.cs. Test names kept from the C# suite.
const H = G.harness;
const { OriginalCollision: OC, EnemyCatalog: Cat, GameConfig: C } = G;

const Small = Cat.SmallRock;

H.test('Shot_HitsWhenEitherEdgeIsStrictlyInsideRockX_AndTopYIsWithinWindow', () => {
  // rock x 100..150, y 100..145
  H.eq(OC.shotHitsRock(120, 100, 100, 100, 50, 45), true);
  H.eq(OC.shotHitsRock(93, 100, 100, 100, 50, 45), true);    // right edge (101) inside
  H.eq(OC.shotHitsRock(92, 100, 100, 100, 50, 45), false);   // right edge 100 not strictly inside
  H.eq(OC.shotHitsRock(150, 100, 100, 100, 50, 45), false);  // left edge 150 not strictly inside
});

H.test('Shot_VerticalWindowIsY1Minus20ToY2Inclusive', () => {
  H.eq(OC.shotHitsRock(120, 80, 100, 100, 50, 45), true);    // y1-20
  H.eq(OC.shotHitsRock(120, 79, 100, 100, 50, 45), false);
  H.eq(OC.shotHitsRock(120, 145, 100, 100, 50, 45), true);   // y2
  H.eq(OC.shotHitsRock(120, 146, 100, 100, 50, 45), false);
});

H.test('Shot_CannotHitRocksWhoseBottomIsAtOrBelowCyMinus155', () => {
  // y2 = y1 + 45; limit is y2 < 355
  H.eq(OC.shotHitsRock(120, 300, 100, 309, 50, 45), true);   // y2 = 354
  H.eq(OC.shotHitsRock(120, 300, 100, 310, 50, 45), false);  // y2 = 355
});

H.test('SplitHalf_UsesHitHeight40', () => {
  // y1 = 314: a half's y2 = 354 (< 355, shootable) but a small rock's y2 = 359 (not shootable).
  const half = Cat.SplitHalf;
  H.eq(OC.shotHitsRock(120, 300, 100, 314, half.width, half.hitHeight), true);
  H.eq(OC.shotHitsRock(120, 300, 100, 314, Small.width, Small.hitHeight), false);
});

H.test('RockHitsShip_RequiresShipBandAndStrictXOverlap', () => {
  const shipLeft = 356;   // 74 wide: x 356..430
  // band: y2 > 356 and y1 < 430
  H.eq(OC.rockHitsShip(380, 320, 50, 45, shipLeft), true);      // y2 = 365
  H.eq(OC.rockHitsShip(380, 311, 50, 45, shipLeft), false);     // y2 = 356, not >
  H.eq(OC.rockHitsShip(380, 430, 50, 45, shipLeft), false);     // y1 = 430, not <
  H.eq(OC.rockHitsShip(306, 380, 50, 45, shipLeft), false);     // x2 = 356, not >
  H.eq(OC.rockHitsShip(430, 380, 50, 45, shipLeft), false);     // x1 = 430, not <
  H.eq(OC.rockHitsShip(429, 380, 50, 45, shipLeft), true);
});

H.test('Aliens_NeverEnterTheShipBandOrMissLine', () => {
  const a = Cat.Alien;
  H.eq(OC.rockHitsShip(356, C.alienSpawnY, a.width, a.hitHeight, 356), false);
  H.eq(OC.isMissed(C.alienSpawnY, a.hitHeight), false);
});

H.test('Miss_WhenBottomReachesCyMinus30', () => {
  H.eq(OC.isMissed(434, 45), false);   // y2 = 479
  H.eq(OC.isMissed(435, 45), true);    // y2 = 480
});
})();
