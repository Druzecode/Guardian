(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Port of Guardian.Core/PlayerProgress.cs: score, level, lives and miss counter with the original's rules
// (Player.cpp:67-88, Guardian.cpp:593-598). The level is a HIGH-WATER MARK: it never decreases.
const { GameConfig } = G;

// PlayerProgress.cs LevelUp record: what happened when one level was reached.
G.LevelUp = (newLevel, extraLife, rockSpeedUp) => Object.freeze({ newLevel, extraLife, rockSpeedUp });

G.PlayerProgress = class PlayerProgress {
  constructor() {
    this.score = 0;
    this.level = 1;
    this.lives = GameConfig.startingLives;
    this.misses = 0;
  }

  // Adds (or subtracts) points. Returns one LevelUp for EVERY level crossed, in order (Player.cpp:78-85).
  // Empty array when the level did not rise.
  addScore(points) {
    this.score += points;                                   // Player.cpp:70, may go negative
    const target = GameConfig.levelForScore(this.score);
    if (target <= this.level) return [];                    // Player.cpp:78

    const ups = [];
    while (this.level < target) {
      this.level++;                                         // Player.cpp:80
      const speedUp = this.level % GameConfig.speedUpEveryLevels === 0;   // Player.cpp:82
      const extra = GameConfig.grantsExtraLife(this.level);               // Player.cpp:84
      if (extra) this.lives++;
      ups.push(G.LevelUp(this.level, extra, speedUp));
    }
    return ups;
  }

  // Records one missed rock: deducts 2x its points (Rocks.cpp:72) and counts it (Rocks.cpp:80).
  // Does NOT lose a life; call resolveTick once per rock-move tick (Guardian.cpp:593).
  registerMiss(rockPoints) {
    this.misses++;
    return this.addScore(-rockPoints * GameConfig.missPenaltyMultiplier);
  }

  // Once-per-rock-tick life check (Guardian.cpp:593-598). Returns true when a life was lost.
  resolveTick(shipHit) {
    if (!shipHit && this.misses < GameConfig.missesPerLife) return false;
    this.lives--;
    this.misses = 0;
    return true;
  }

  get isGameOver() {
    return this.lives <= 0;   // Guardian.cpp:602
  }
};
})();
