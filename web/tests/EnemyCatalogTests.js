(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core.Tests/EnemyCatalogTests.cs. Test names kept from the C# suite.
const H = G.harness;
const { EnemyCatalog: Cat, EnemyType: T } = G;

H.theory('Definitions_MatchOriginalValues', [
  [T.SmallRock, 50, 45, 10, 1],
  [T.BigRock, 95, 45, 15, 1],
  [T.Comet, 40, 90, 30, 2],
  [T.Alien, 98, 45, 25, 4],
], (type, w, h, points, unlock) => {
  const d = Cat.get(type);
  H.eq([d.width, d.height, d.hitHeight, d.points, d.unlockLevel], [w, h, h, points, unlock]);
});

H.test('SplitHalf_IsASmallRockWithHitHeight40', () => {
  const half = Cat.SplitHalf;
  H.eq([half.width, half.height, half.hitHeight, half.points], [50, 45, 40, 10]);   // Rock.cpp:63-81
  H.eq(Cat.All.includes(half), false, 'split half must never be rolled');
});

H.test('EveryEnemyTypeHasADefinition', () => {
  H.eq(new Set(Cat.All.map((d) => d.type)).size, Object.keys(T).length);
});

H.test('Behaviors_AreAssignedToTheRightEnemies', () => {
  H.eq(Cat.BigRock.splitsWhenHit, true);
  H.eq(Cat.Alien.movesHorizontally, true);
  H.eq(Cat.Comet.splitsWhenHit || Cat.Comet.movesHorizontally, false);
});

H.theory('Pick_FollowsOriginalRollRules', [
  [1, 50, T.BigRock],   // alien locked at level 1; 50 is even
  [1, 25, T.SmallRock],
  [1, 17, T.SmallRock],
  [2, 17, T.Comet],
  [2, 34, T.Comet],     // comet beats big on an even roll
  [2, 68, T.Comet],
  [2, 25, T.SmallRock], // alien still locked
  [2, 50, T.BigRock],
  [4, 25, T.Alien],
  [4, 50, T.Alien],     // alien beats big
  [4, 100, T.Alien],
  [4, 34, T.Comet],
  [4, 17, T.Comet],
  [4, 4, T.BigRock],
  [4, 3, T.SmallRock],
  [4, 101, T.SmallRock], // roll can be 101 (RANDOM.CPP:16-19)
], (level, roll, expected) => H.eq(Cat.pick(level, roll).type, expected));

// level, small, big, comet, alien (per 100 rolls, gameplay-reference section 4.2)
H.theory('Pick_DistributionOverRolls1To100', [
  [1, 50, 50, 0, 0],
  [2, 47, 48, 5, 0],
  [3, 47, 48, 5, 0],
  [4, 45, 46, 5, 4],
  [12, 45, 46, 5, 4],
], (level, small, big, comet, alien) => {
  const count = (type) => {
    let n = 0;
    for (let roll = 1; roll <= 100; roll++) if (Cat.pick(level, roll).type === type) n++;
    return n;
  };
  H.eq(
    [count(T.SmallRock), count(T.BigRock), count(T.Comet), count(T.Alien)],
    [small, big, comet, alien],
  );
});
})();
