# Guardian – Gameplay Reference (original Win32 / VC6 code)

This is the spec for unit tests of the C# port. It describes what the **original C++ code does**, not what it was meant to do. Every rule cites `File:line` in the repo at commit `9a65f0c`. Where the original behaviour is buggy or unclear, it is marked **[BUG]** or **[AMBIGUOUS]**; the final section lists what to preserve.

## Conventions

- `cx` = `cxClient`, `cy` = `cyClient`. These are the **client area size at runtime**, not constants. The window is created at 790×570 (`Guardian.cpp:104-105`) but the client size is whatever Windows gives and changes on `WM_SIZE` (`Guardian.cpp:416-421`). Every vertical threshold below depends on `cy`. Tests should parameterise on `cx`/`cy`.
- `L` = current level (`Player.cpp:20`, `GetLevel`).
- `S` = rock step, `Rocks::speed` (`Rocks.cpp:17`). `S = 1 + floor(L/3)` (see §2.3).
- "Tick" = one firing of the named timer. All motion is per tick, not per wall-clock second.
- Integer division is C integer division (truncating). `cx/2` is `floor(cx/2)` for positive `cx`.
- Timer intervals are the values passed to `SetTimer`. The real period is OS-dependent (see §11).

---

## 1. Constants

| Name | Value | Where |
|---|---|---|
| `SHIP_MOVE` | 15 px per ship step | `Globals.h:8` |
| `TIMER_UPDATE` | 3000 (custom message, sent on level-up) | `Globals.h:9`, `Player.cpp:81` |
| `NEW_ROCK` | timer id 10 | `Globals.h:12` |
| `MOVE_ROCK` | timer id 20 | `Globals.h:13` |
| `MOVE_LEFT` | timer id 30 | `Globals.h:14` |
| `MOVE_RIGHT` | timer id 40 | `Globals.h:15` |
| `SHOOT` | timer id 50 | `Globals.h:16` |
| `WAIT_FIRE` | timer id 60 | `Globals.h:17` |
| `MOVE_SHOTS` | timer id 70 | `Globals.h:18` |
| Ship bitmap | 74 × 74 | `Player.cpp:60`, `Rock.cpp:177` (`shipx + 74`) |
| Shot draw size | 8 × 29 (hit box: 8 wide) | `Shot.cpp:48`, `Shot.cpp:43` |
| Explosion bitmap | 48 × 48 | `Rocks.cpp:219` (`BitBlt(…,48,48,…)`) |
| Starting lives | 3 | `Player.cpp:19`, `Guardian.cpp:688` |
| Starting level | 1 | `Player.cpp:20`, `Guardian.cpp:689` |
| Starting score | 0 | `Player.cpp:18` |
| Level-up step | 500 points | `Player.cpp:73` |
| Max level | 12 | `Player.cpp:74-75` |
| Misses that cost a life | 3 | `Guardian.cpp:593` |
| Initial rock speed `rockSpeed` | 20 ms | `Guardian.cpp:215` |
| Initial spawn interval `newSpeed` | 3000 ms | `Guardian.cpp:216` |
| Cargo ship draw | at `(cx/2 − 200, cy − 70)`, 400 × 50 (visual only) | `Guardian.cpp:235` |

---

## 2. Timers

All timers route to `TimerProc` (`Guardian.cpp:548-626`).

### 2.1 Timer intervals

| Timer | Interval (ms) | Started / reset at | Killed at | Gated by pause? |
|---|---|---|---|---|
| `NEW_ROCK` | `newSpeed` (3000 at start) | `Guardian.cpp:217` (WM_CREATE), `:696` (NewGame), `:264` (TIMER_UPDATE) | `:261` (TIMER_UPDATE), `:721` (EndGame) | yes (`:615`) |
| `MOVE_ROCK` | `rockSpeed` (20 at start) | `Guardian.cpp:218`, `:697`, `:269` | `:267` (TIMER_UPDATE), `:722` (EndGame) | yes (`:588`) |
| `MOVE_SHOTS` | **10** | `Guardian.cpp:219` (WM_CREATE only) | never | **no** [BUG, §12] |
| `MOVE_LEFT` | **35** | `Guardian.cpp:288` (VK_LEFT keydown) | `:330` (keyup), `:299` (right pressed), `:717` (EndGame) | **no** |
| `MOVE_RIGHT` | **35** | `Guardian.cpp:301` (VK_RIGHT keydown) | `:338` (keyup), `:286` (left pressed), `:718` (EndGame) | **no** |
| `SHOOT` | **400** (repeat) | `Guardian.cpp:312` (Space keydown) | `:344` (Space keyup), `:719` (EndGame) | n/a (not started while paused) |
| `WAIT_FIRE` | **300** (one-shot) | `Guardian.cpp:313` (Space keydown) | `:569` (fires once, then killed) | n/a |

Note: `EndGame` does **not** kill `MOVE_SHOTS` or `WAIT_FIRE` (`Guardian.cpp:717-722`). `NewGame` does not kill anything; it re-arms `NEW_ROCK` and `MOVE_ROCK`, which replaces any running timer with the same id.

### 2.2 Spawn interval `NEW_ROCK` by level

Start: `newSpeed = 3000` (`Guardian.cpp:216`). On every level-up, `TimerProc`'s `TIMER_UPDATE` handler runs (`Guardian.cpp:260-264`):

```
if ((newSpeed - 250) > 300)  newSpeed -= 250;     // Guardian.cpp:262-263
SetTimer(NEW_ROCK, newSpeed)                       // Guardian.cpp:264
```

Equivalent closed form for level `L` (1..12):

```
newSpeed(L) = max(500, 3000 − 250·(L − 1))
```

| Level | newSpeed (ms) |
|---|---|
| 1 | 3000 |
| 2 | 2750 |
| 3 | 2500 |
| 4 | 2250 |
| 5 | 2000 |
| 6 | 1750 |
| 7 | 1500 |
| 8 | 1250 |
| 9 | 1000 |
| 10 | 750 |
| 11 | 500 (floor) |
| 12 | 500 (floor) |

The floor is 500 because the guard is `(newSpeed − 250) > 300`: from 500 it would need `250 > 300`, which is false. Level 11 is reached at 5000 points, so the floor is hit at level 11.

Also: the `NEW_ROCK` timer is re-armed on each level-up, so the next spawn occurs `newSpeed` ms after the level-up, not on the old phase. [AMBIGUOUS: phase reset; port should reproduce it.]

### 2.3 Rock step `Rocks::speed` by level

`speed` starts at 1 (`Rocks.cpp:17`, `Guardian.cpp:687` in NewGame). `Player::AddScore` increments it when a level-up lands on a multiple of 3 (`Player.cpp:82-83`). Closed form:

```
S(L) = 1 + floor(L / 3)
```

| Level | S |
|---|---|
| 1–2 | 1 |
| 3–5 | 2 |
| 6–8 | 3 |
| 9–11 | 4 |
| 12 | 5 |

### 2.4 Rock timer `MOVE_ROCK` by level

`rockSpeed` starts at 20 (`Guardian.cpp:215`). On each level-up that lands on a multiple of 3, `rockSpeed += 5` and `MOVE_ROCK` is re-armed (`Guardian.cpp:265-269`). Closed form:

```
rockSpeed(L) = 20 + 5 · floor(L / 3)
```

| Level | rockSpeed (ms) |
|---|---|
| 1–2 | 20 |
| 3–5 | 25 |
| 6–8 | 30 |
| 9–11 | 35 |
| 12 | 40 |

Derived rock speed in px per second (`S / rockSpeed · 1000`), for reference: L1 = 50, L3 = 80, L6 = 100, L9 ≈ 114.3, L12 = 125. Comets move `S+1` px per tick (§4.4), so L12 comets ≈ 150 px/s.

### 2.5 Shot and ship timers

- `MOVE_SHOTS` is 10 ms and never changes (`Guardian.cpp:219`).
- `SHOOT` 400 ms, `WAIT_FIRE` 300 ms (`Guardian.cpp:312-313`).
- `MOVE_LEFT` / `MOVE_RIGHT` 35 ms (`Guardian.cpp:288`, `:301`).

---

## 3. Score, level, lives

### 3.1 Level formula (high-water mark)

`Player::AddScore` (`Player.cpp:67-88`):

```
level2 = (Score < 500) ? 1 : floor(Score / 500) + 1     // Player.cpp:73
if (level2 > 12) level2 = 12                             // Player.cpp:74-75
if (level2 > level) {                                    // Player.cpp:78
    level = level2                                       // Player.cpp:80
    SendMessage(TIMER_UPDATE)                            // Player.cpp:81  (timer changes, §2)
    if (level % 3 == 0) GameRocks.speed++               // Player.cpp:82-83
    if (level % 4 == 0) lives++                         // Player.cpp:84-85
}
```

- Level never decreases during a game. A drop in score does not lower it; it is a high-water mark (`Player.cpp:77`). Negative scores are clamped to level 1 by the formula but the level is not reduced.
- Level-ups fire only from `AddScore` calls. Calls come from `MOVE_SHOTS` (hit points, `Guardian.cpp:582`) and `MOVE_ROCK` (negative miss penalties, `Guardian.cpp:591`; these can never raise the level).
- A single hit is at most 30 points (comet) and the thresholds are 500 apart, so one hit raises the level by at most one. [Derived.]

### 3.2 Level thresholds and per-level effects

| Level | Score reached at | Lives gained | speed `S` gained | Notes |
|---|---|---|---|---|
| 1 | 0 | — | — | start |
| 2 | 500 | — | — | comets enabled (§4.2) |
| 3 | 1000 | — | S → 2 | |
| 4 | 1500 | +1 | — | aliens enabled (§4.2) |
| 5 | 2000 | — | — | |
| 6 | 2500 | — | S → 3 | |
| 7 | 3000 | — | — | |
| 8 | 3500 | +1 | — | |
| 9 | 4000 | — | S → 4 | |
| 10 | 4500 | — | — | |
| 11 | 5000 | — | — | newSpeed floor (500 ms) reached |
| 12 | 5500 | +1 | S → 5 | cap; no further level-ups |

The level-12 cap (`Player.cpp:74-75`) means nothing changes above 5500 except the score. Extra lives come only from levels 4, 8, 12 (`Player.cpp:84-85`).

### 3.3 Points

| Type | Hit points | Miss penalty (reaches bottom) | Source |
|---|---|---|---|
| Small rock | +10 | −20 (`−2 × pointval`) | `Rock.cpp:51`, `Rocks.cpp:72` |
| Big rock | +15 (then splits, §4.5) | −30 | `Rock.cpp:41` |
| Split half (small) | +10 | −20 | `Rock.cpp:80` |
| Comet | +30 | −60 | `Rock.cpp:29` |
| Alien | +25 | **0** (never misses, §4.6) | `Rock.cpp:19` |

- Score is an `int` and can go negative (`Player.cpp:70`); no floor is applied. [AMBIGUOUS: intended? Preserve as-is.]
- Ship collisions award and remove no points (§7.1).

### 3.4 Lives

- Lives start at 3 (`Player.cpp:19`, `Guardian.cpp:688`).
- A life is lost on a ship collision or on the third cumulative miss since the last life lost (§7).
- Game over when `lives <= 0` after decrement (`Guardian.cpp:602`).
- Extra lives at levels 4, 8, 12 (§3.2). No other source; no cap.

---

## 4. Enemies

### 4.1 Spawn timing

- A rock is created on each `NEW_ROCK` tick when not paused (`Guardian.cpp:614-621`).
- One rock is also created immediately at `WM_CREATE` (`Guardian.cpp:203`) and in `NewGame` (`Guardian.cpp:702`), before the first timer tick.
- No maximum on the number of rocks on screen.

### 4.2 Type selection and probabilities

`Rock::Rock(plevel, cxClient, …)` (`Rock.cpp:13-61`) draws `x = randnum(1,100)` once (`Rock.cpp:15`), then tests in this order:

1. `plevel >= 4` and `x % 25 == 0` → **Alien** (`Rock.cpp:16`)
2. `plevel >= 2` and `x % 17 == 0` → **Comet** (`Rock.cpp:26`)
3. `plevel >= 1` and `x % 2 == 0` → **Big rock** (`Rock.cpp:36`)
4. otherwise → **Small rock** (`Rock.cpp:46`)

Counts over x ∈ [1,100] (computed; the uniform roll is `randnum(1,100)`, §11):

| Level | Small | Big | Comet | Alien |
|---|---|---|---|---|
| 1 | 50 % (odd x) | 50 % (even x) | 0 | 0 |
| 2–3 | 47 % | 48 % | 5 % (x ∈ {17,34,51,68,85}) | 0 |
| 4–12 | 45 % | 46 % | 5 % | 4 % (x ∈ {25,50,75,100}) |

Precedence matters: at level ≥4 the alien claims x ∈ {25,50,75,100} first, so 50 and 100 are not big rocks; the comet claims 34 and 68 before the big-rock test, so they are not big rocks either.

### 4.3 Spawn position (`x1`, `y1`)

| Type | width × height | x1 | y1 | y2 = y1 + height | Source |
|---|---|---|---|---|---|
| Small | 50 × 45 | `randnum(20, cx − 70)` | 0 | 45 | `Rock.cpp:49-54` |
| Big | 95 × 45 | `randnum(20, cx − 115)` | 0 | 45 | `Rock.cpp:39-44` |
| Comet | 40 × 90 | `randnum(20, cx − 60)` | 0 | 90 | `Rock.cpp:30-34` |
| Alien | 98 × 45 | **0** (fixed) | **10** (fixed) | 55 | `Rock.cpp:20-24` |

`randnum(lo, hi)` is inclusive on both ends (§11 for the edge case). The x draw for comet, big and small is consumed after the type roll (`Rock.cpp:33`, `:43`, `:53`).

### 4.4 Per-tick movement (`MOVE_ROCK`)

`MoveRocks` calls `DrawRock(hwnd, speed=S, cx, cy)` for every rock (`Rocks.cpp:61`). In `DrawRock` (`Rock.cpp:88-155`):

1. If `y2 >= cy − 30` → return **0** (missed; removed by caller, §7.2). `Rock.cpp:93`, `:154`.
2. Else if `x1 > cx` → return 1 (stays in list, not moved). `Rock.cpp:95-96`.
3. Else if `x2 < 0` → return 1 (stays in list, not moved). `Rock.cpp:97-98`.
4. Else move (table below), redraw, return 2.

Movement per tick, with `rspeed` = 0 for small/big/halves and 1 for comet and alien (`Rock.cpp:18`, `:28`, `:38`, `:48`):

| Type | Δy per tick | Δx per tick | Source |
|---|---|---|---|
| Small rock | +S | 0 | `Rock.cpp:102` (`y += move + rspeed`) |
| Big rock | +S | 0 | same |
| Comet | +(S+1) | 0 | same, `rspeed = 1` |
| Alien | 0 | **+(S+1)** | `Rock.cpp:112` (`x += move + rspeed`), `width == 98` |
| Split half (left) | +S | **−S** | `Rock.cpp:123` |
| Split half (right) | +S | **+S** | `Rock.cpp:134` |

Derived: small/big at L1 fall 1 px per 20 ms tick.

**Alien motion: no bounce.** The alien moves only in `+x` and never reverses (`Rock.cpp:112`). It spawns at x=0, y=10, traverses the window left to right, and then sits off-screen at `x1 > cx` forever (step 2 above returns 1 and it is never removed). It never descends and never collides with the ship (its y-band never overlaps the ship band, `Rocks.cpp:247`). See §12.

**Split-half drift.** Both halves fall at `S` px/tick. Left half moves `−S` in x, right half `+S` in x (diagonal 45°). Implementation: the generic y move at `Rock.cpp:102-103` applies, then the half block at `Rock.cpp:121-142` moves x. Halves have `width == 50`, so they are treated as small rocks for all type checks.

### 4.5 Big-rock split

When a big rock (`width == 95`) is hit by a shot, `Rocks::HitRocks` calls `SplitRock` instead of `RemoveRock` (`Rocks.cpp:133-134`). `SplitRock` (`Rocks.cpp:171-209`) replaces the big rock in the list with two halves, in list order left then right:

| Piece | x1 | y1 | width × height | y2 | pointval | Source |
|---|---|---|---|---|---|---|
| Left half (`half = 1`) | `bigX1 − 20` | `bigY1` | 50 × 45 | `bigY1 + 40` | 10 | `Rock.cpp:69-70`, `:78`, `:80` |
| Right half (`half = 2`) | `bigX1 + 20` | `bigY1` | 50 × 45 | `bigY1 + 40` | 10 | `Rock.cpp:71-72`, `:78`, `:80` |

`bigX1`, `bigY1` are the big rock's position at the moment of the hit. Halves start with `rspeed = 0` (`Rock.cpp:74`). Note `y2 = y1 + 40` while the stored `height` is 45 (§12).

The big rock's own hit points (+15) are added (`Rocks.cpp:131`). Hitting both halves adds +10 each. A big rock is therefore worth up to 35 points if both halves are hit.

### 4.6 Alien

- Spawn: §4.3. Points: +25 on hit. Explosion on hit: `Rocks.cpp:115-116` (at `low − 20`, `y1`).
- Never misses: its only exit from the list is being hit (`RemoveRock`, `Rocks.cpp:136`) or the list being cleared (§7.1). Off-screen aliens are never removed.
- Never collides with the ship (§7.1).

### 4.7 Comet and small rock removal on miss

Missed rocks (returned 0 from `DrawRock`) are handled in `MoveRocks` (`Rocks.cpp:61-80`):

- Explosion at `(x1+24, y1)` for big rocks (`:66-67`), `(x1, y1+42)` for comets (`:68-69`), `(x1, y1)` otherwise (`:70-71`). Aliens never reach this branch.
- `points −= 2 × pointval` (`:72`).
- `InvalidateRect` over the rock (`:74-79`).
- `countLost++` (`:80`).
- The rock is removed via `RemoveRock` (`:84-90`).

Each missed half counts as one miss.

---

## 5. Ship

### 5.1 Position

- Ship left edge: `shipx = cx/2 − 39 + move` (`Player.cpp:34` for `cx/2 − 39`; `Player.cpp:60` draws at `shipx + move`).
- Ship top: `shipy = cy − 154` (`Player.cpp:36`). Ship occupies y ∈ [cy−154, cy−80).
- `move` = offset from centre, starts at 0 (`Guardian.cpp:690` in NewGame; `Guardian.cpp:597` after a life loss). It is always a multiple of 15.
- Window resize does not change `move`. Limits are checked only when the ship moves (§5.2). [AMBIGUOUS: a shrunken window can leave the ship off-screen; port should match.]

### 5.2 Movement

- Step: 15 px (`SHIP_MOVE`, `Globals.h:8`), once per `MOVE_LEFT` / `MOVE_RIGHT` tick (35 ms).
- The first step happens on the first tick after the key goes down, not immediately (`Guardian.cpp:286-289`, `:299-302`).
- Left move happens only if `cx/2 − 39 + move > 15` (`Guardian.cpp:556-557`). So the ship stops at the first left-edge value ≤ 15. Final left edge is in [1, 15] and depends on `cx` (for cx = 790 it is 11).
- Right move happens only if `cx/2 + 39 + move < cx − 15` (`Guardian.cpp:562-563`). Note the `+39`: the check uses `shipLeft + 78`. Final left edge is in [cx−93, cx−78). For cx = 790 the final left edge is 701 and the right edge 775 (15 px short of the edge).
- Key down starts the timer and cancels the other direction (`Guardian.cpp:281-302`). Auto-repeat keydowns are ignored while the `waitl`/`waitr` flag is set. Key up kills the timer (`Guardian.cpp:327-341`).

### 5.3 Ship draw

- `DrawShip` erases the old ship region when moved (`Player.cpp:40-55`) and draws at `(shipx + move, shipy)` (`Player.cpp:60`).

---

## 6. Shots

### 6.1 Firing

- Key: Space (`Guardian.cpp:307`). Ignored while paused (`:308`).
- Gated by `wait` (`:310`). If not waiting:
  - `SetTimer(SHOOT, 400)` (`:312`)
  - `SetTimer(WAIT_FIRE, 300)` (`:313`)
  - play `Shot.wav` (`:314`)
  - `countShots++` (`:315`)
  - `Fire(...)` (`:316`) creates a shot immediately
  - `wait = true` (`:317`)
- `WAIT_FIRE` tick: `wait = false` and kill `WAIT_FIRE` (`:567-570`). This is the 300 ms cooldown.
- `SHOOT` tick: play sound, `countShots++`, `Fire` (`:572-576`). It is **not** gated by `wait`.
- Space keyup: kills `SHOOT` (`:343-345`).

So, while Space is held: one shot at key-down, then one every 400 ms (`SHOOT`). An OS auto-repeat keydown that arrives after `wait` has cleared (300 ms) fires an extra shot and restarts the 400 ms `SHOOT` period (`SetTimer` on an existing id replaces it). See §11 for the timing dependency.

**There is no "one shot at a time" rule.** Multiple shots can be on screen; the only limits are the cadence above and the 300 ms `wait` gate. [AMBIGUOUS: the task brief assumed one-shot-at-a-time; the code does not enforce it.]

### 6.2 Spawn position

`Fire` (`Guardian.cpp:634-644`):

- `shotx = cx/2 + move − 6` (`:636`). Equals ship left + 33 (`cx/2 − 39 + move + 33`). Shot centre (x+4) = ship centre (ship left + 37).
- `shoty = cy − 175` (`:637`, unused).
- `Shot` constructor sets `yPos = cy − 175` (`Shot.cpp:19`), `xPos = shotx` (`:18`). That is 21 px above the ship top (`cy−154`).

### 6.3 Motion

`MOVE_SHOTS` runs every 10 ms (`Guardian.cpp:219`). Each tick (`Guardian.cpp:578-585`):

1. `DrawShots`: for each shot in list order (`Shots.cpp:71-85`):
   - If `yPos > 0` (`Shot.cpp:34`): `yPos −= 20` (`:38`), draw 8×29 at `(xPos, yPos)` (`:48`), keep.
   - Else: erase and **remove** (`Shot.cpp:54-62`, `Shots.cpp:77-78`).
2. `HitTest` on the surviving shots (§6.4).

A shot therefore moves 20 px per tick. The first draw is at `cy − 195`. A shot is removed on the first tick where its entry `yPos ≤ 0`. A shot can therefore be hit-tested at `yPos` down to −19 (it moves from >0 to ≥ −19 in one step). [Derived.]

### 6.4 Hit test

`Shots::HitTest` (`Shots.cpp:87-115`) walks shots in list order (oldest first, since `CreateShot` appends, `Shots.cpp:29`). For each shot it calls `Rocks::HitRocks(xPos, xPos+8, yPos, cy)` (`Shots.cpp:97`).

`HitRocks` (`Rocks.cpp:105-137`) walks rocks in list order (oldest first) and calls `Rock::HitRock` (`Rock.cpp:157-173`). For a shot with left `X = xPos` and right `X+8`, and rock `(x1, x2, y1, y2)`, a hit requires **all** of:

- Vertical: `y1 − 20 ≤ yPos ≤ y2` (inclusive both ends) — `Rock.cpp:159`.
- Horizontal: `(X+8) ∈ (x1, x2)` **or** `X ∈ (x1, x2)`, both exclusive — `Rock.cpp:161`.
- Lower limit: `y2 < cy − 155` — `Rock.cpp:163`. Rocks whose bottom is at or below `cy−155` cannot be shot.

On a hit (`Rocks.cpp:113-137`):

- Explosion: alien or big at `(low−20, y1)`; comet at `(x1, y1+42)`; otherwise `(x1, y1)` (`:115-122`).
- `points = pointval` (`:131`).
- Big rock (`width == 95`) → `SplitRock` (§4.5); otherwise `RemoveRock`.
- Returns after the first rock hit; later rocks are not tested for that shot.

Back in `Shots::HitTest` (`Shots.cpp:97-111`): if points > 0 the shot is removed, `countHits++` (`:110`), and **the function returns immediately**. So **at most one shot-to-rock hit is processed per `MOVE_SHOTS` tick**, across all shots. Other shots keep their position and are tested next tick. [Derived from `Shots.cpp:111`.]

The return value is added to the score via `AddScore` (`Guardian.cpp:582`).

### 6.5 Shot-related counters

- `countShots`: +1 per Space keydown fire and per `SHOOT` tick (`Guardian.cpp:315`, `:574`).
- `countHits`: +1 per shot that hits a rock (`Shots.cpp:110`). A shot can hit at most one rock, so `countHits ≤ countShots`.

---

## 7. Collisions, misses and lives

Both checks run in the `MOVE_ROCK` tick, after `MoveRocks` (`Guardian.cpp:587-612`):

```
if (!pause) {
    AddScore(MoveRocks(...))                                         // :591
    if (HitShip(hwnd, Getx()+move, cy) || countLost >= 3) {          // :593
        ShipHit(); Sleep(80); move = 0; countLost = 0;              // :595-598
        GameRocks.~Rocks();                                          // :599  deletes ALL rocks
        InvalidateRect(all);                                         // :600
        if (lives <= 0) { pause=true; EndGame(); NewGame(); }        // :602-607
    }
}
```

### 7.1 Ship collision

`Rocks::HitShip(hwnd, shipx, cy)` (`Rocks.cpp:238-269`):

- Iterates rocks in list order. A rock is tested only if `y2 > cy − 154` **and** `y1 < cy − 80` (`Rocks.cpp:247`). That is the ship's vertical band.
- Then `Rock::HitShip(shipx)` (`Rock.cpp:175-182`): `x2 > shipx && x1 < shipx + 74` (strict, `Rock.cpp:177`).
- First match: explosion (big at `x1+24`; comet at `(x1, y1+42)`; other non-alien at `(x1, y1)`; alien none) (`Rocks.cpp:251-256`), `RemoveRock`, `InvalidateRect`, return true (`:258-262`).
- No points are added or subtracted for a ship collision. The colliding rock is removed without penalty.

A ship collision triggers the life-loss path (§7.3). **All** rocks are then deleted, not just the one that hit.

Aliens cannot collide because their y-band (10 to 55) is never in the ship band (`cy−154` to `cy−80`) for any realistic `cy`. [Derived from `Rocks.cpp:247`.]

### 7.2 Missed rocks

- A rock is a **miss** when, at the start of a `MOVE_ROCK` tick, `y2 ≥ cy − 30` (`Rock.cpp:93`, `:154`). It is removed and `countLost++` (`Rocks.cpp:80`).
- Penalty: `−2 × pointval` (§3.3, `Rocks.cpp:72`).
- Aliens are never misses (§4.6).
- Halves that reach the bottom count as misses (§4.7).
- Rocks that leave the side of the window are **not** misses. They stay in the list, unmoved and unpenalised (`Rock.cpp:95-98`). [BUG, §12.]

### 7.3 Life loss

Triggered by either:

- a ship collision (`HitShip` returns true), or
- `countLost >= 3`, where `countLost` is cumulative misses since the last life loss.

Effects (`Guardian.cpp:595-600`):

1. `ShipHit`: plays `Hit.wav`, 4-frame explosion with `Sleep(50)` between frames (150 ms total), `lives--` (`Player.cpp:121-159`, `:157`).
2. `Sleep(80)` (`Guardian.cpp:596`).
3. `move = 0` (ship re-centres), `countLost = 0`, all rocks deleted, full invalidate.
4. If `lives <= 0`: `pause = true`, `EndGame`, then `NewGame` (§8.3). The game does not stop at game over; it restarts.

### 7.4 Miss counter reset

`countLost` is reset only on a life loss (`Guardian.cpp:598`). Misses from before a hit carry over. Three misses in total since the last life loss cost a life, regardless of how they were spread out.

---

## 8. Game flow

### 8.1 Start (WM_CREATE)

`Guardian.cpp:152-225`:

- Zero the counters (`:154-157`), `wait = waitl = waitr = false` (`:158-160`).
- Load bitmaps (`:167-178`).
- Create status bar with 5 parts (`:183-191`).
- `GameRocks.CreateRock(1, ...)` (`:203`).
- Name dialog, `player.name` buffer 44 chars (`:205-207`). See §12 for overflow.
- `rockSpeed = 20`, `newSpeed = 3000` (`:215-216`), start `NEW_ROCK` (3000 ms), `MOVE_ROCK` (20 ms), `MOVE_SHOTS` (10 ms) (`:217-219`).
- Play music (`:221`).

### 8.2 Accuracy and status display

`WM_PAINT` (`Guardian.cpp:227-258`):

- `Accuracy = (countHits × 100) / countShots` if `countShots > 0` (`:245-246`). Otherwise unchanged.
- Status bar: `"Score:%5d"`, `"Level:%5d"`, `"Lives:%5d"`, `"Accuracy: %2lu%% (%d Shots/%d Hits)"` (`:239-248`).
- Accuracy is an integer floor in [0, 100]. `countHits ≤ countShots` (§6.5), so it cannot exceed 100.
- Accuracy is **only** recomputed in `WM_PAINT`. See §12.

### 8.3 New game (NewGame) and end game (EndGame)

`NewGame` (`Guardian.cpp:682-705`):

- `pause = true` (`:684`).
- Clear score through `AddScore(−score)` (`:685`).
- `GameRocks.~Rocks()` (`:686`), `speed = 1` (`:687`), `lives = 3` (`:688`), `level = 1` (`:689`), `move = 0` (`:690`).
- `rockSpeed = 20`, `newSpeed = 3000`, start `NEW_ROCK` and `MOVE_ROCK` (`:694-697`).
- `countHits = 0`, `countShots = 0` (`:698-699`). **`Accuracy` is not reset.**
- `PlayMusic` (`:700`), create one rock (`:702`), `pause = false` (`:704`).

`EndGame` (`Guardian.cpp:707-737`):

- Stop and close music (`:712-714`).
- `pause = true`, kill `MOVE_LEFT`, `MOVE_RIGHT`, `SHOOT`, `NEW_ROCK`, `MOVE_ROCK` (`:716-722`). Not `MOVE_SHOTS`, not `WAIT_FIRE`.
- Message box `"Game Over\nYour Final Score Was: %5d\nAccuracy: %5d%%"` (`:724-725`), using the stored `Accuracy`.
- High score: `isHigh(score)`; if >0, `AddHigh`, and if place > 0 show "You have gotten a new high score!" (`:728-734`). See §9.
- Show the score dialog (`:735`), then `SaveScore` (`:736`).

`EndGame` runs on:

- game over (`Guardian.cpp:605`), followed by `NewGame`;
- File → New Game (`Guardian.cpp:387-390`), followed by `NewGame`;
- window destroy (`Guardian.cpp:424-428`, via `WM_DESTROY`) and the `Ctrl+X` / `ID_FILE_EXIT` path (`:404-406`), with `Sleep(400)` then quit.

Note that File → New Game and game over both show the "Game Over" box and record the score.

---

## 9. High scores

### 9.1 File

- Name: `scores.xml`, opened by relative path from the current working directory (`HighScores.cpp:271`, `:349`, `:354`).
- Exactly 5 entries. Format (as written by `SaveScore`, `HighScores.cpp:126-134`):

```
<scorelist>
\t<info>
\t\t<name>NAME</name>
\t\t<score>N</score>
\t</info>
... (5 times) ...
</scorelist>
```

  Tabs are literal tab characters. Lines end in `\n` in the source; the repo's `scores.xml` uses CRLF (see `.gitattributes`, which sets `text=auto`).
- Entries sorted by score, descending. Index 0 is first place.
- Parsed line by line with `strtok` on the delimiters `"\t<>"` (`HighScores.cpp:275-308`). This is not an XML parser.
- Max line length read is 79 chars (`MAX_LENGTH = 80`, `HighScores.cpp:242`, `:275`).

### 9.2 Read (`HighScores::Open`, `HighScores.cpp:266-318`)

- Missing file: returns 0 and leaves `topNames` / `topScores` uninitialised (`:314-315`). [BUG, §12.]
- First line must tokenise to `scorelist` (`:277`). Then 5 `info` blocks, each with `name` then `score` (`:283-302`).
- `topNames[i]` = name token, `strcpy` into a 75-byte buffer (`:290`; buffers allocated at `:253`).
- `topScores[i] = atoi(score token)` (`:299`).

### 9.3 Qualify (`isHigh`, `HighScores.cpp:320-329`)

- Returns `i + 1` for the first `i` with `score > topScores[i]` (`:324-325`). That is the 1-based place.
- Otherwise 0.
- **Strict** `>`: a tie with an existing score does not qualify. Negative scores never qualify against non-negative stored scores.

### 9.4 Insert (`AddHigh`, `HighScores.cpp:331-345`)

- `temp = place − 1`. Shifts entries `[temp, 3]` down one (`:337-341`), dropping the old 5th place.
- Writes `topNames[temp] = name` (`:343`), `topScores[temp] = score` (`:344`).
- Ties go below existing equal scores (since `isHigh` is strict).

### 9.5 Write (`SaveScore`, `HighScores.cpp:347-367`)

- Only writes if `scores.xml` already exists (`:349-352`). It will not create the file. [Preserve.]
- Rewrites the whole file on every `EndGame`, even when there is no new high score (`EndGame` calls it unconditionally, `Guardian.cpp:736`).

### 9.6 Name entry

- Name prompted once at `WM_CREATE` (`Guardian.cpp:205-207`), stored in `player.name`. It is not re-prompted on New Game. The name is used for every future high score in that process.
- Edit control: `ES_AUTOHSCROLL`, no `ES_*` length limit (`Script1.rc:105`). Read with a limit of 50 chars (`Guardian.cpp:490`, `:494`), so up to 49 chars plus NUL.

---

## 10. Pause, menus and keys

- Keys (`Script1.rc:149-155`):
  - Left / Right arrow: ship (VK_LEFT / VK_RIGHT, `Guardian.cpp:281-305`)
  - Space: fire (`Guardian.cpp:307-320`)
  - `P`: toggle pause, via `ID_FILE_PAUSEGAME` (`Guardian.cpp:366-379`)
  - `Ctrl+H`: high score dialog (`ID_FILE_HIGHSCORES`, `Guardian.cpp:381-385`)
  - `Ctrl+N`: new game (`Guardian.cpp:387-390`)
  - `Ctrl+X`: exit (`Guardian.cpp:404-406`)
- Pause: `player.pause` is checked by `MOVE_ROCK` (`Guardian.cpp:588`), `NEW_ROCK` (`:615`), and the key-down handlers (`:282`, `:295`, `:308`). It is **not** checked by `MOVE_SHOTS`, `MOVE_LEFT`, `MOVE_RIGHT`, or `SHOOT`. See §12.
- High Scores and About set `pause = true`, then `pause = false` after closing (`Guardian.cpp:381-385`, `:392-396`), so they unpause a game that was paused with `P`. Help sets `pause = true` (`:398-402`) and never clears it, so the game stays paused until `P` is pressed. See §12.

---

## 11. Ambiguities and things that depend on the environment

1. **Timer period.** `SetTimer` intervals are minimums in practice. Windows' default resolution is about 15.6 ms, so 10 ms and 35 ms timers can run slower. Shot speed (20 px per `MOVE_SHOTS` tick) and ship speed (15 px per 35 ms tick) are in ticks, not px/s. The port needs a clock model; tests should count ticks.
2. **Keyboard auto-repeat** (OS setting, not in code). The shot cadence in §6.1 depends on when the first auto-repeat keydown arrives relative to the 300 ms `wait` gate.
3. **`randnum`** (`RANDOM.CPP:5-21`):
   - Seeded by `srand(time(0))` on first call (`RANDOM.CPP:11`). Non-deterministic. Tests must inject a source.
   - `rb = rand() / 32767.0` and `rnd = int(rb × range)` (`RANDOM.CPP:16-19`). With `rand() == 32767` (MSVC `RAND_MAX`), `rb == 1.0`, `rnd == range`, and the result is `high + 1`. So `randnum(1,100)` can return **101** (probability 1/32768 per call). A `101` is not alien/comet/big-eligible (101 is odd and not a multiple of 17 or 25), so it becomes a small rock. Spawn `x1` can likewise reach `high + 1`.
   - Draw order per spawn: type roll first, then position (`Rock.cpp:15`, then `:33`/`:43`/`:53`).
4. **`cy`/`cx` dependence.** Every `cy` threshold (miss at `cy−30`, ship band `cy−154..cy−80`, shot hit limit `cy−155`, shot start `cy−175`, ship top `cy−154`) depends on the runtime client height. The spec above is correct for any `cy`, but the numbers in tests need a chosen `cy`.
5. **Ship limits** use integer `cx/2`. For odd `cx` the ship is positioned on the floor of the half-width. §5.2 values are for `cx = 790`.
6. **Off-screen aliens and halves.** Their continued presence in the list matters for memory and for `HitShip` iteration, but not for gameplay as shown.
7. **Accuracy shown in EndGame** can be stale (§8.2, §12).
8. **Ship keyboard step timing.** The first step is 35 ms after keydown, not immediate (§5.2). A tap shorter than 35 ms moves nothing.

---

## 12. Behaviours to preserve vs. known bugs

### 12.1 Preserve (intentional or core rules)

- Ship step 15 px; shot step 20 px; shot hit box 8 px wide at `xPos`, `xPos+8`; hit rule as in §6.4.
- Strict inequalities in the shot-hit x-test (`Rock.cpp:161`) and in ship collision x-test (`Rock.cpp:177`).
- One shot-to-rock hit per `MOVE_SHOTS` tick (`Shots.cpp:111`).
- Big rock splits into two halves at `x1 ∓ 20` (`Rock.cpp:69-72`), each drifting diagonally at `S` px per tick.
- Miss penalty = 2 × pointval; halves count as misses; aliens never miss.
- Three cumulative misses cost a life (`Guardian.cpp:593`), and a life lost wipes all rocks (`Guardian.cpp:599`).
- Ship collision costs a life, does not change the score, and removes only the colliding rock before the wipe (`Rocks.cpp:258`). The wipe deletes everything.
- Level formula, cap at 12, high-water-mark behaviour, level-up thresholds (§3).
- Extra lives at levels 4, 8, 12 (`Player.cpp:84-85`).
- Speed and timer tables (§2).
- `SaveScore` only writes when `scores.xml` exists (`HighScores.cpp:349-352`).
- High score insertion order and strict-greater qualification (§9.3–9.4).
- Game over restarts the game immediately (`Guardian.cpp:602-607`), and `EndGame` shows the "Game Over" box and high-score dialog on File → New Game and on quit (§8.3).

### 12.2 Known bugs (decide per item whether to port, fix, or change)

1. **[BUG] Off-screen rocks stay in the list forever.** `Rock.cpp:95-98` returns 1 (not removed, not moved, not penalised) when `x1 > cx` or `x2 < 0`. Aliens exit on the right and are never removed. Split halves can exit either side. Memory and `HitShip` iteration cost grow until the next wipe/new game. Gameplay impact is nil: unreachable by shots and ship. Recommended: remove them or ignore them; do not add penalties.
2. **[BUG] Alien does not bounce.** Aliens move only `+x` (`Rock.cpp:112`), enter from x=0 and exit off the right edge. Any spec that says "bounces" is wrong.
3. **[BUG] Alien is not a miss and does not collide.** It has no penalty and never hits the ship (`Rocks.cpp:247` band). That is effectively a design property rather than a bug, but it means aliens are shoot-only.
4. **[BUG] Half height mismatch.** Halves have `height = 45` (`Rock.cpp:67`) but `y2 = y1 + 40` (`Rock.cpp:78`). Drawing uses 45; hit tests and miss checks use `y2`. Port should keep `y2 = y1 + 40` for logic.
5. **[BUG] Pause does not stop shots or ship movement.** `MOVE_SHOTS` (`Guardian.cpp:578-585`) has no pause check, so shots already fired keep moving and can hit (and score) during pause, against rocks that are stationary. `MOVE_LEFT`/`MOVE_RIGHT` (`:555-565`) keep moving the ship if the key was held when pause began. Keydown is blocked while paused (`:282`, `:295`, `:308`), so no new shots or new key-driven moves start.
6. **[BUG] Dialogs break the pause state.** `ID_FILE_HIGHSCORES` and `ID_HELP_ABOUT` set `pause = false` after their dialog closes (`Guardian.cpp:381-385`, `:392-396`), so they unpause a game paused with `P`. `ID_HELP_HELP` sets `pause = true` (`:398-402`) and never clears it, so after Help the game stays paused until `P` is pressed. The pause menu check mark (`:371`, `:377`) is only updated by the `P` item.
7. **[BUG] Accuracy only refreshes on paint.** `Accuracy` is computed only in `WM_PAINT` (`Guardian.cpp:245-246`). `EndGame` displays the last painted value (`:724`), which can lag by one paint. `NewGame` does not reset `Accuracy` (`:698-699`). The status bar keeps the previous game's accuracy until the first shot of the new game. [Preserve or fix? Decide.]
8. **[BUG] Name buffer overflow.** Player name buffer is `new char[44]` (`Guardian.cpp:205`) but the dialog reads up to 50 chars into it (`:490`, `:494`). Names of 44–49 chars overflow the heap buffer. The port should size the buffer to the read limit.
9. **[BUG] Empty name reloads as "/name".** `HighScores::Open` takes the token after `name` (`HighScores.cpp:287-292`). For `<name></name>` the tokeniser returns `/name` as the name. The stored name is then `/name` forever. [AMBIGUOUS: the port should decide whether to store "" and read it back as "".]
10. **[BUG] Missing `scores.xml` leaves high scores uninitialised.** `HighScores::Open` returns 0 without setting `topNames` or `topScores` (`HighScores.cpp:314-315`). The constructor allocates `topNames` but does not zero them (`:249-256`). `isHigh` then reads garbage. Port should default to empty names and 0 scores.
11. **[BUG] Fewer than 5 `info` blocks crashes.** `strtok` returns NULL and `strcmp(NULL, …)` / `atoi(NULL)` dereference it (`HighScores.cpp:283`, `:299`). Port should tolerate short files.
12. **[BUG] Names with `<`, `>` or tab break the file.** The writer does not escape them (`HighScores.cpp:130`). Names with a space are fine.
13. **[BUG] Token leak.** `HighScores::Open` allocates `token` (`HighScores.cpp:37`) and overwrites it. Not a gameplay issue.
14. **[BUG] Key-up falls through.** `WM_KEYUP` falls into `MM_MCINOTIFY` (`Guardian.cpp:324-361`), because `return 0` is inside the inner switch (`:347`). Harmless today (VK codes never equal `MCI_NOTIFY_SUCCESSFUL == 1` except VK_LBUTTON) but must not be copied as a pattern.
15. **[BUG] Rocks/shots lists are not locked.** `LockList` / `UnLockList` are no-ops. `ShotSema` is created and never stored (`Shots.cpp:16`). `RockSema` is never created (`Rocks.cpp:286-291`). Single-threaded, so harmless. Do not port the semaphores.
16. **[BUG] Phase reset on level-up.** `NEW_ROCK` and `MOVE_ROCK` are killed and re-armed on level-up (`Guardian.cpp:261-269`), so the next spawn/move happens a full interval later. Preserve or accept; mention in tests.
17. **[BUG] Explosions block the UI thread.** `Explode` sleeps 80 ms (`Rocks.cpp:220`, `:223`), `ShipHit` 150 ms (`Player.cpp:138-144`), plus `Sleep(80)` (`Guardian.cpp:596`). Game time stops during these. Port should not copy blocking; keep the durations if you want the feel.
18. **[AMBIGUOUS] "Game over" is not a stop.** After `lives <= 0` the game immediately starts a new game (`Guardian.cpp:602-607`). The high score is recorded first. Decide whether the port should stop at game over.
19. **[AMBIGUOUS] Negative scores.** Score can go below zero (`Player.cpp:70`). The status bar shows it. Preserve.
20. **[AMBIGUOUS] Off-screen-left stuck halves** (§4.4). Preserve the rule (not removed) for fidelity, or drop it; either way document.
21. **[AMBIGUOUS] Ship position on resize.** `move` is kept on `WM_SIZE`, so the ship can be left off-centre or off-screen (§5.1).
22. **[AMBIGUOUS] `breakpoint`** is stored (`Rock.cpp:57`, `:75`) and never read. No gameplay effect.
23. **[AMBIGUOUS] `MoveShots`** (`Shots.cpp:49-69`) is never called; `DrawShots` is used instead. Same logic apart from `temp` handling. Not gameplay.
24. **[AMBIGUOUS] `DrawRocks`** (`Rocks.cpp:94-102`) is never called from `WM_PAINT` (commented out, `Guardian.cpp:253`). Rocks are drawn only by `DrawRock` during movement. Repaints may leave ghost rocks until the next move; invalidation rects are used to cover this.
