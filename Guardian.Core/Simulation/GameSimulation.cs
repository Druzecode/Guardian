namespace Guardian.Core;

/// <summary>Held-key state for one update. Edge handling (e.g. pause toggle) is the caller's job: use <see cref="GameSimulation.TogglePause"/>.</summary>
public readonly record struct InputState(bool Left, bool Right, bool Fire);

/// <summary>Source of all randomness, so tests are deterministic. Original: <c>randnum(lo, hi)</c> (RANDOM.CPP).</summary>
public interface IRandomSource
{
    /// <summary>Uniform integer in [<paramref name="minInclusive"/>, <paramref name="maxInclusive"/>].</summary>
    int Next(int minInclusive, int maxInclusive);
}

/// <summary>Which hit-test the simulation uses.</summary>
public enum CollisionMode
{
    /// <summary>Faithful original tests (<see cref="OriginalCollision"/>): coarse, one-sided shot test.</summary>
    Original,

    /// <summary>Axis-aligned rectangle overlap of real hitboxes (sprite size shrunk by <see cref="EnemyDefinition.Inset"/>).</summary>
    PreciseAabb,
}

/// <summary>Tunable behaviour of one simulation. Defaults are the "modern" settings.</summary>
public sealed record GameOptions
{
    /// <summary>Single switch between faithful and precise hit-testing. Modern default: precise.</summary>
    public CollisionMode Collision { get; init; } = CollisionMode.PreciseAabb;

    /// <summary>Seconds between the ship being hit and respawning (art spec: 1.2). The game keeps running meanwhile.</summary>
    public double RespawnDelaySeconds { get; init; } = 1.2;

    /// <summary>Seconds of invulnerability after respawn (art spec: 1.5).</summary>
    public double InvulnerabilitySeconds { get; init; } = 1.5;

    /// <summary>Requested name of the player, for the high-score table.</summary>
    public string PlayerName { get; init; } = "";
}

/// <summary>
/// The whole game, with no rendering, audio or MonoGame dependency. Positions are integer world pixels
/// (0..<see cref="GameConfig.PlayfieldWidth"/> x 0..<see cref="GameConfig.PlayfieldHeight"/>).
/// <para>
/// Timing: the original runs independent Win32 timers. The simulation keeps one accumulator per timer
/// (ship step, shot move, rock move, spawn, fire repeat, fire cooldown), each firing every
/// <see cref="GameConfig.EffectiveTimerMs"/> of its requested period, so it is deterministic for any caller dt.
/// A timer that is (re)started by an input edge (ship direction change, fire press) begins counting on the
/// NEXT update, so a key pressed in update N first acts after the full period has elapsed over updates N+1...
/// See docs/port-design.md for the per-tick order.
/// </para>
/// </summary>
public sealed class GameSimulation
{
    private const double Ms = 1000.0;

    private readonly IRandomSource _random;
    private readonly List<Enemy> _enemies = [];
    private readonly List<Shot> _shots = [];
    private readonly List<GameEvent> _events = [];

    private Ship _ship = new();
    private PlayerProgress _progress = new();
    private int _nextId;
    private int _shotsFired, _hits;
    private bool _paused, _gameOver;

    // Timer accumulators (ms).
    private double _shipAcc, _shotAcc, _rockAcc, _spawnAcc, _cooldownAcc, _repeatAcc;
    private int _shipDir;
    private double _shipX;   // Precise mode: exact ship offset in sub-pixels; Ship.Move is its rounded value
    private double _holdMs;  // Precise mode: time the current direction has been held (acceleration timer)
    private bool _prevFire, _waiting, _repeating;

    /// <summary>Creates a new game (equivalent of NewGame: level 1, 3 lives, one rock spawned immediately).</summary>
    public GameSimulation(GameOptions options, IRandomSource random)
    {
        Options = options;
        _random = random;
        NewGame();
    }

    public GameOptions Options { get; }

    // --- State (read-only views for the renderer) -----------------------------
    public Ship Ship => _ship;
    public IReadOnlyList<Enemy> Enemies => _enemies;
    public IReadOnlyList<Shot> Shots => _shots;

    /// <summary>Score, level, lives and miss counter.</summary>
    public PlayerProgress Progress => _progress;

    public int ShotsFired => _shotsFired;
    public int Hits => _hits;

    /// <summary>Integer percent, hits*100/shots, or 0 before the first shot (Guardian.cpp:245). Unlike the original it is always current and reset by <see cref="NewGame"/>.</summary>
    public int Accuracy => _shotsFired > 0 ? _hits * 100 / _shotsFired : 0;

    public bool IsPaused => _paused;
    public bool IsGameOver => _gameOver;

    // --- Control --------------------------------------------------------------

    /// <summary>Toggles pause. While paused, <see cref="Update"/> advances nothing (shots, ship, timers and invulnerability all freeze) and returns no events.</summary>
    public void TogglePause() => _paused = !_paused;

    /// <summary>Resets everything for a new game (score 0, level 1, lives 3, accuracy counters 0, field empty plus one spawned rock). Keeps pause state false.</summary>
    public void NewGame()
    {
        _enemies.Clear();
        _shots.Clear();
        _events.Clear();
        _ship = new Ship();
        _progress = new PlayerProgress();
        _shotsFired = _hits = 0;
        _paused = _gameOver = false;
        _shipAcc = _shotAcc = _rockAcc = _spawnAcc = _cooldownAcc = _repeatAcc = 0;
        _shipDir = 0;
        _shipX = _holdMs = 0;
        _prevFire = _waiting = _repeating = false;
        SpawnEnemy();   // WM_CREATE / NewGame create one rock at once (Guardian.cpp:203, :702)
    }

    /// <summary>
    /// Advances the game by <paramref name="dt"/>, firing each internal timer as many times as its effective period fits,
    /// and returns the events raised (empty when paused or game over). The returned list is reused/replaced on the next call.
    /// </summary>
    /// <summary>
    /// Ends the run now, as if the last life had been lost (issue #21: QUIT TO MENU and other mid-game quits).
    /// Returns the normal <see cref="GameOver"/> event with the score, level and accuracy so far, so the caller shows
    /// the game-over screen and the score can reach the high-score table. Works while paused. Does nothing (no events)
    /// if the game is already over. Nothing else changes: the field and the ship stay as they were.
    /// </summary>
    public IReadOnlyList<GameEvent> EndRun()
    {
        _events.Clear();
        if (_gameOver) return _events;
        _gameOver = true;
        _events.Add(new GameOver(_progress.Score, _progress.Level, Accuracy));
        return _events;
    }

    public IReadOnlyList<GameEvent> Update(TimeSpan dt, InputState input)
    {
        _events.Clear();
        if (_paused || _gameOver || dt <= TimeSpan.Zero) return _events;
        double ms = dt.TotalMilliseconds;

        // Respawn/invulnerability first, so a hit raised later in this update is not counted down by this update's dt.
        TickShipTimers(dt.TotalSeconds);
        StepShip(ms, input);
        Fire(ms, input);
        MoveShots(ms);
        if (!MoveRocks(ms)) return _events;     // game over
        Spawn(ms);
        return _events;
    }

    // ===== 1. Ship step =========================================================

    private void StepShip(double ms, InputState input)
    {
        int dir = input.Left == input.Right ? 0 : input.Left ? -1 : 1;
        bool precise = Options.Collision == CollisionMode.PreciseAabb;
        if (dir != _shipDir)
        {
            _shipDir = dir;
            _shipAcc = 0;
            _holdMs = 0;
            // Precise: a press moves one step at once. Original: the timer starts counting next update.
            if (precise && dir != 0 && _ship.IsAlive) MoveShipPrecise(dir * GameConfig.PreciseShipStepPx);
            return;
        }
        if (dir == 0 || !_ship.IsAlive) return;

        if (precise)
        {
            // Per ship tick (15.625 ms), like the timer: the hold time advances and the multiplier is sampled once per tick,
            // so the result depends only on total time, not on how the caller splits it into updates.
            _shipAcc += ms;
            double tick = GameConfig.EffectiveTimerMs(GameConfig.PreciseShipTimerMs);
            while (_shipAcc >= tick)
            {
                _shipAcc -= tick;
                _holdMs += tick;
                double speed = GameConfig.PreciseShipSpeedPxPerSec * GameConfig.PreciseShipSpeedMultiplier(_holdMs);
                MoveShipPrecise(dir * speed * tick / 1000.0);
            }
            return;
        }

        _shipAcc += ms;
        double period = GameConfig.ShipTickMs;
        while (_shipAcc >= period)
        {
            _shipAcc -= period;
            if (dir < 0 && GameConfig.CanShipMoveLeft(_ship.Move)) _ship.Move -= GameConfig.ShipStepPx;
            else if (dir > 0 && GameConfig.CanShipMoveRight(_ship.Move)) _ship.Move += GameConfig.ShipStepPx;
        }
    }

    /// <summary>Precise mode: moves the ship by a sub-pixel delta, clamped; the integer <see cref="Ship.Move"/> is rounded from it.</summary>
    private void MoveShipPrecise(double delta)
    {
        _shipX = GameConfig.ClampPreciseShipMove(_shipX + delta);
        _ship.Move = (int)Math.Round(_shipX);
    }

    // ===== 2. Fire ==============================================================

    private void Fire(double ms, InputState input)
    {
        bool pressed = input.Fire && !_prevFire;
        _prevFire = input.Fire;
        if (!input.Fire) _repeating = false;

        if (pressed)
        {
            // Keydown: ignored during the cooldown flag (Guardian.cpp:310).
            if (!_waiting && _ship.IsAlive)
            {
                FireShot();
                _waiting = true;
                _cooldownAcc = 0;
                _repeating = true;
                _repeatAcc = 0;
            }
            return;                              // timers start counting next update
        }

        if (_waiting)
        {
            _cooldownAcc += ms;
            if (_cooldownAcc >= GameConfig.ShotCooldownTickMs) _waiting = false;   // WAIT_FIRE one-shot
        }

        if (_repeating && input.Fire)
        {
            _repeatAcc += ms;
            double period = GameConfig.ShotRepeatTickMs;
            while (_repeatAcc >= period)
            {
                _repeatAcc -= period;
                if (_ship.IsAlive) FireShot();
            }
        }
    }

    private void FireShot()
    {
        var shot = new Shot { Id = _nextId++, X = GameConfig.ShotX(_ship.Move), Y = GameConfig.ShotStartY };
        _shots.Add(shot);
        _shotsFired++;
        _events.Add(new ShotFired(shot.Id, shot.X, shot.Y));
    }

    // ===== 3. Shot move + hit test ============================================

    private void MoveShots(double ms)
    {
        _shotAcc += ms;
        double period = GameConfig.ShotTickMs;
        while (_shotAcc >= period)
        {
            _shotAcc -= period;
            for (int i = 0; i < _shots.Count; i++)
            {
                var s = _shots[i];
                if (s.Y > 0) s.Y -= GameConfig.ShotPxPerTick;     // Shot.cpp:34-38
                else { _shots.RemoveAt(i); i--; }
            }
            ShotHitTest();
        }
    }

    private void ShotHitTest()
    {
        bool original = Options.Collision == CollisionMode.Original;
        for (int i = 0; i < _shots.Count; i++)
        {
            var shot = _shots[i];
            int e = FindEnemyHitBy(shot, original);
            if (e < 0) continue;

            _shots.RemoveAt(i);
            i--;
            _hits++;
            DestroyEnemy(e);
            if (original) return;                                  // one scoring shot per tick (Shots.cpp:111)
        }
    }

    private int FindEnemyHitBy(Shot shot, bool original)
    {
        for (int e = 0; e < _enemies.Count; e++)
        {
            var en = _enemies[e];
            bool hit = original
                ? OriginalCollision.ShotHitsRock(shot.X, shot.Y, en.X, en.Y, en.Width, en.HitHeight)
                : Overlap(shot.X, shot.Y, GameConfig.ShotWidth, GameConfig.ShotHeight, PreciseRect(en));
            if (hit) return e;
        }
        return -1;
    }

    private void DestroyEnemy(int index)
    {
        var en = _enemies[index];
        int points = en.Definition.Points;
        _events.Add(new EnemyDestroyed(en.Id, en.Definition.Type, en.X, en.Y, points));

        if (en.Definition.SplitsWhenHit)
        {
            var left = new Enemy { Id = _nextId++, Definition = EnemyCatalog.SplitHalf, Split = SplitSide.Left, X = en.X - GameConfig.SplitHalfOffsetX, Y = en.Y };
            var right = new Enemy { Id = _nextId++, Definition = EnemyCatalog.SplitHalf, Split = SplitSide.Right, X = en.X + GameConfig.SplitHalfOffsetX, Y = en.Y };
            _enemies.RemoveAt(index);
            _enemies.Insert(index, left);
            _enemies.Insert(index + 1, right);
            _events.Add(new RockSplit(en.Id, en.X, en.Y, left.Id, right.Id));
        }
        else
        {
            _enemies.RemoveAt(index);
        }
        Score(_progress.AddScore(points));
    }

    // ===== 4. Rock move, misses, ship collision, life check ===================

    /// <returns>False if the game ended.</returns>
    private bool MoveRocks(double ms)
    {
        _rockAcc += ms;
        while (true)
        {
            double period = GameConfig.MoveTickMsAtLevel(_progress.Level);
            if (_rockAcc < period) return true;
            _rockAcc -= period;
            if (!RockTick()) return false;
        }
    }

    private bool RockTick()
    {
        int step = GameConfig.MovePxAtLevel(_progress.Level);
        bool vulnerable = _ship.IsAlive && !_ship.IsInvulnerable;

        for (int i = 0; i < _enemies.Count; i++)
        {
            var en = _enemies[i];

            if (OriginalCollision.IsMissed(en.Y, en.HitHeight))          // Rock.cpp:93
            {
                int penalty = 0;
                if (vulnerable)
                {
                    penalty = en.Definition.Points * GameConfig.MissPenaltyMultiplier;
                    Score(_progress.RegisterMiss(en.Definition.Points));
                }
                _events.Add(new EnemyMissed(en.Id, en.Definition.Type, en.X, en.Y, penalty));
                _enemies.RemoveAt(i--);
                continue;
            }

            int move = step + en.Definition.SpeedBonusPx;
            if (en.Definition.MovesHorizontally) en.X += move;            // aliens: left to right only
            else
            {
                en.Y += move;
                if (en.Split == SplitSide.Left) en.X -= move;             // Rock.cpp:121-142
                else if (en.Split == SplitSide.Right) en.X += move;
            }

            if (en.X > GameConfig.PlayfieldWidth || en.X + en.Width < 0)
            {
                _events.Add(new EnemyLeftField(en.Id));
                _enemies.RemoveAt(i--);
            }
        }

        bool shipHit = false;
        if (vulnerable)
        {
            int hit = FindEnemyHittingShip();
            shipHit = hit >= 0;     // the colliding enemy stays until the clear so FieldCleared lists it
        }

        bool byMisses = !shipHit;
        if (!vulnerable || !_progress.ResolveTick(shipHit)) return true;   // one life check per tick (Guardian.cpp:593)

        _events.Add(new FieldCleared([.. _enemies.Select(e => new ClearedEnemy(e.Id, e.Definition.Type, e.X, e.Y))]));
        _enemies.Clear();                                                   // Guardian.cpp:599
        _ship.IsAlive = false;
        _ship.Move = 0;
        _shipX = _holdMs = 0;   // the acceleration multiplier resets on death
        _ship.RespawnRemaining = Options.RespawnDelaySeconds;
        _events.Add(new ShipHit(byMisses, _progress.Lives));
        if (_progress.IsGameOver)
        {
            _gameOver = true;
            _events.Add(new GameOver(_progress.Score, _progress.Level, Accuracy));
            return false;
        }
        return true;
    }

    private int FindEnemyHittingShip()
    {
        bool original = Options.Collision == CollisionMode.Original;
        for (int i = 0; i < _enemies.Count; i++)
        {
            var en = _enemies[i];
            bool hit = original
                ? OriginalCollision.RockHitsShip(en.X, en.Y, en.Width, en.HitHeight, _ship.Left)
                : Overlap(_ship.Left, _ship.Top, GameConfig.ShipWidth, GameConfig.ShipHeight, PreciseRect(en));
            if (hit) return i;
        }
        return -1;
    }

    // ===== 5. Spawn ===========================================================

    private void Spawn(double ms)
    {
        _spawnAcc += ms;
        while (true)
        {
            double period = GameConfig.SpawnIntervalMs(_progress.Level);
            if (_spawnAcc < period) return;
            _spawnAcc -= period;
            SpawnEnemy();
        }
    }

    private void SpawnEnemy()
    {
        int roll = _random.Next(1, 100);                       // Rock.cpp:15
        var def = EnemyCatalog.Pick(_progress.Level, roll);
        int x, y;
        if (def.MovesHorizontally) { x = GameConfig.AlienSpawnX; y = GameConfig.AlienSpawnY; }
        else
        {
            var (min, max) = GameConfig.SpawnXRange(def.Width);
            x = _random.Next(min, max);
            y = 0;
        }
        _enemies.Add(new Enemy { Id = _nextId++, Definition = def, X = x, Y = y });
    }

    // ===== 6. Ship respawn / invulnerability ==================================

    private void TickShipTimers(double seconds)
    {
        if (!_ship.IsAlive)
        {
            _ship.RespawnRemaining -= seconds;
            if (_ship.RespawnRemaining <= 0)
            {
                _ship.IsAlive = true;
                _holdMs = 0;   // and on respawn
                _ship.RespawnRemaining = 0;
                _ship.InvulnerableRemaining = Options.InvulnerabilitySeconds;
                _events.Add(new ShipRespawned());
            }
        }
        else if (_ship.InvulnerableRemaining > 0)
        {
            _ship.InvulnerableRemaining = Math.Max(0, _ship.InvulnerableRemaining - seconds);
        }
    }

    // ===== test hooks (internal; visible to Guardian.Core.Tests only) ========

    /// <summary>Adds an enemy of <paramref name="type"/> at world (x, y) with no random roll. For tests only.</summary>
    internal Enemy AddEnemyForTest(EnemyType type, int x, int y)
    {
        var enemy = new Enemy { Id = _nextId++, Definition = EnemyCatalog.Get(type), X = x, Y = y };
        _enemies.Add(enemy);
        return enemy;
    }

    /// <summary>Adds points through the simulation's own scoring path, so level-up events are raised. For tests only.</summary>
    internal IReadOnlyList<GameEvent> AddScoreForTest(int points)
    {
        // A fresh list: must not touch _events, which the previous Update's returned list shares.
        var events = new List<GameEvent>();
        Score(_progress.AddScore(points), events);
        return events;
    }

    // ===== helpers ============================================================

    private void Score(IReadOnlyList<LevelUp> ups, List<GameEvent>? target = null)
    {
        var events = target ?? _events;
        foreach (var up in ups)
        {
            events.Add(new LevelReached(up.NewLevel));
            if (up.ExtraLife) events.Add(new ExtraLife(up.NewLevel, _progress.Lives));
            if (up.RockSpeedUp) events.Add(new RockSpeedUp(up.NewLevel));
        }
    }

    private static (int X, int Y, int W, int H) PreciseRect(Enemy e) =>
        (e.X + e.Definition.Inset.Left, e.Y + e.Definition.Inset.Top, e.Definition.PreciseWidth, e.Definition.PreciseHeight);

    private static bool Overlap(int ax, int ay, int aw, int ah, (int X, int Y, int W, int H) b) =>
        ax < b.X + b.W && ax + aw > b.X && ay < b.Y + b.H && ay + ah > b.Y;
}
