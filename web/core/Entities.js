(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core/Simulation/Entities.cs: Ship, Enemy, Shot and SplitSide (HitInset lives in EnemyCatalog.js).
// World coordinates, integer pixels as in the original. The simulation is the only writer of these fields;
// renderers and effects read them.
const { GameConfig } = G;

// Entities.cs SplitSide: which side of a split big rock an enemy is (they drift diagonally, Rock.cpp:121-142).
// String values, like G.EnemyType, so failing tests print readable names.
G.SplitSide = Object.freeze({ None: 'None', Left: 'Left', Right: 'Right' });

// Player ship.
G.Ship = class Ship {
  constructor() {
    // Offset from centre (original `move`). Original mode: a multiple of shipStepPx. Precise mode: the
    // sub-pixel position rounded.
    this.move = 0;
    this.isAlive = true;               // false while destroyed and waiting to respawn (not drawn, not collidable)
    this.respawnRemaining = 0;         // seconds until respawn while not alive
    this.invulnerableRemaining = 0;    // seconds of invulnerability left after a respawn
  }

  get left() { return GameConfig.shipLeft(this.move); }
  get top() { return GameConfig.shipTopY; }
  get isInvulnerable() { return this.invulnerableRemaining > 0; }
};

// A falling rock, comet, split half or alien. `definition` is an EnemyCatalog entry (split halves use
// EnemyCatalog.SplitHalf). x, y are the top-left.
G.Enemy = class Enemy {
  constructor({ id, definition, split = G.SplitSide.None, x = 0, y = 0 }) {
    this.id = id;
    this.definition = definition;
    this.split = split;
    this.x = x;
    this.y = y;
  }

  get width() { return this.definition.width; }
  get hitHeight() { return this.definition.hitHeight; }
};

// A player shot. Top-left position; drawn 8x29 (GameConfig.shotHeight).
G.Shot = class Shot {
  constructor({ id, x, y }) {
    this.id = id;
    this.x = x;
    this.y = y;
  }
};
})();
