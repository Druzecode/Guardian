(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core/Simulation/GameEvents.cs. Something that happened during one GameSimulation.update call.
// The renderer, effects and audio consume these; the simulation never calls back into them. Positions are world
// coordinates of the enemy's top-left.
//
// Each event is a frozen plain object. `kind` is the C# record name (the effects.json key, replacing
// GetType().Name). It is not called `type` because EnemyDestroyed and EnemyMissed already have a `type` field
// (the EnemyType). Other fields are the C# positional parameters in camelCase.

const make = (kind, fields) => Object.freeze({ kind, ...fields });

G.GameEvents = Object.freeze({
  // A shot fired (play the shot sound, muzzle flash).
  ShotFired: (shotId, x, y) => make('ShotFired', { shotId, x, y }),

  // A shot destroyed an enemy; `points` were awarded. Always raised, including for a big rock, which ALSO
  // raises RockSplit right after it.
  EnemyDestroyed: (enemyId, type, x, y, points) => make('EnemyDestroyed', { enemyId, type, x, y, points }),

  // A big rock was hit and replaced by two halves.
  RockSplit: (enemyId, x, y, leftHalfId, rightHalfId) => make('RockSplit', { enemyId, x, y, leftHalfId, rightHalfId }),

  // An enemy reached the miss line; `penalty` (a positive number, 0 while invulnerable) was deducted.
  EnemyMissed: (enemyId, type, x, y, penalty) => make('EnemyMissed', { enemyId, type, x, y, penalty }),

  // An enemy left the side of the field and was removed (no penalty; deliberate change from the original).
  EnemyLeftField: (enemyId) => make('EnemyLeftField', { enemyId }),

  // Raised immediately BEFORE ShipHit when a life is lost: every enemy on the field is removed (Guardian.cpp:599),
  // including the one that hit the ship. `enemies` is a frozen array of ClearedEnemy.
  FieldCleared: (enemies) => make('FieldCleared', { enemies: Object.freeze(enemies) }),

  // The ship was destroyed by a collision or by the third miss. All enemies are cleared.
  ShipHit: (byMisses, livesRemaining) => make('ShipHit', { byMisses, livesRemaining }),

  // The ship finished its respawn delay and is back (invulnerable).
  ShipRespawned: () => make('ShipRespawned', {}),

  // The level rose (high-water mark). The enemy spawn interval changes with it.
  LevelReached: (newLevel) => make('LevelReached', { newLevel }),

  // An extra life was granted on reaching a level.
  ExtraLife: (level, lives) => make('ExtraLife', { level, lives }),

  // The rock step / timer sped up (every third level).
  RockSpeedUp: (level) => make('RockSpeedUp', { level }),

  // Lives reached zero. The simulation stops advancing until newGame().
  GameOver: (finalScore, level, accuracy) => make('GameOver', { finalScore, level, accuracy }),
});

// GameEvents.cs ClearedEnemy: one enemy removed by a field clear (type and top-left position at that moment).
G.ClearedEnemy = (enemyId, type, x, y) => Object.freeze({ enemyId, type, x, y });
})();
