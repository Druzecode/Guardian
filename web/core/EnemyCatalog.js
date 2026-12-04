(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core/EnemyType.cs, EnemyDefinition.cs (record + EnemyCatalog) and HitInset
// (Guardian.Core/Simulation/Entities.cs:7). Citations refer to the C++ original in Original/.
const { GameConfig } = G;

// EnemyType.cs. String values (not C#'s 0..3 ints) so failing tests print readable names.
G.EnemyType = Object.freeze({
  SmallRock: 'SmallRock',
  BigRock: 'BigRock',
  Comet: 'Comet',
  Alien: 'Alien',
});

// EnemyType.cs EnemyBehavior [Flags]
G.EnemyBehavior = Object.freeze({
  None: 0,
  SplitsWhenHit: 1,        // replaced by two small rocks when shot (Rocks.cpp:171-209)
  MovesHorizontally: 2,    // moves sideways, never descends (Rock.cpp:110-119)
});

const NO_INSET = Object.freeze({ left: 0, top: 0, right: 0, bottom: 0 });

// EnemyDefinition.cs: a record. Positional arguments mirror the C# constructor order.
// Inset defaults to zero (full rectangle), as in the C# `HitInset Inset = default`.
function makeDefinition(type, width, height, hitHeight, points, unlockLevel, speedBonusPx, behavior, inset = NO_INSET) {
  return Object.freeze({
    type,
    width,
    height,
    hitHeight,
    points,
    unlockLevel,
    speedBonusPx,
    behavior,
    inset,
    get preciseWidth() {
      return this.width - this.inset.left - this.inset.right;
    },
    get preciseHeight() {
      return this.hitHeight - this.inset.top - this.inset.bottom;
    },
    get splitsWhenHit() {
      return (this.behavior & G.EnemyBehavior.SplitsWhenHit) !== 0;
    },
    get movesHorizontally() {
      return (this.behavior & G.EnemyBehavior.MovesHorizontally) !== 0;
    },
  });
}

const { EnemyType, EnemyBehavior } = G;

// Rock.cpp:46-55
const SmallRock = makeDefinition(EnemyType.SmallRock, 50, 45, 45, 10, 1, 0, EnemyBehavior.None);
// Rock.cpp:36-45; splits per Rocks::SplitRock (Rocks.cpp:171-209)
const BigRock = makeDefinition(EnemyType.BigRock, 95, 45, 45, 15, 1, 0, EnemyBehavior.SplitsWhenHit);
// Rock.cpp:26-35 (width 40, height 90)
const Comet = makeDefinition(EnemyType.Comet, 40, 90, 90, 30, 2, 1, EnemyBehavior.None);
// Rock.cpp:16-25; starts at x=0, y=10 and moves right
const Alien = makeDefinition(EnemyType.Alien, 98, 45, 45, 25, 4, 1, EnemyBehavior.MovesHorizontally);
// Rock.cpp:63-81: small-rock sprite, 10 points, logic height 40. Never rolled by pick().
const SplitHalf = makeDefinition(EnemyType.SmallRock, 50, 45, GameConfig.splitHalfHitHeight, 10, 1, 0, EnemyBehavior.None);

const All = Object.freeze([SmallRock, BigRock, Comet, Alien]);

const EnemyCatalog = {
  SmallRock,
  BigRock,
  Comet,
  Alien,
  SplitHalf,
  All,

  get(type) {
    switch (type) {
      case EnemyType.SmallRock: return SmallRock;
      case EnemyType.BigRock: return BigRock;
      case EnemyType.Comet: return Comet;
      case EnemyType.Alien: return Alien;
      default: throw new RangeError(`Unknown enemy type: ${type}`);
    }
  },

  // Rock.cpp:15-55: alien if level >= 4 and roll % 25 == 0, else comet if level >= 2 and roll % 17 == 0,
  // else big rock if roll is even, else small rock. roll can be 101 (RANDOM.CPP:16-19): a small rock.
  pick(level, roll) {
    if (level >= Alien.unlockLevel && roll % 25 === 0) return Alien;
    if (level >= Comet.unlockLevel && roll % 17 === 0) return Comet;
    if (roll % 2 === 0) return BigRock;
    return SmallRock;
  },
};

G.EnemyCatalog = Object.freeze(EnemyCatalog);
})();
