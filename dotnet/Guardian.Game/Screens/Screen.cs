namespace Guardian.Game;

/// <summary>
/// One full-screen state. Only the top screen gets <see cref="Update"/>. <see cref="Draw"/> paints from the lowest
/// screen that is not an overlay up to the top, so a pause or game-over overlay is drawn over the frozen game.
/// </summary>
public abstract class Screen(GameServices services)
{
    protected GameServices Services { get; } = services;

    protected ScreenManager Manager { get; private set; } = null!;

    /// <summary>Overlays are drawn over the screen below them instead of replacing it.</summary>
    public virtual bool IsOverlay => false;

    internal void Attach(ScreenManager manager) => Manager = manager;

    public abstract void Update(float dt);

    public abstract void Draw(Ui ui);
}

/// <summary>Stack of screens. The bottom screen is the title menu; the stack is never empty while the game runs.</summary>
public sealed class ScreenManager
{
    private readonly List<Screen> _stack = [];

    public Screen? Top => _stack.Count > 0 ? _stack[^1] : null;

    public void Push(Screen screen)
    {
        screen.Attach(this);
        _stack.Add(screen);
    }

    public void Pop()
    {
        if (_stack.Count > 0) _stack.RemoveAt(_stack.Count - 1);
    }

    public void Replace(Screen screen)
    {
        Pop();
        Push(screen);
    }

    /// <summary>Drops every screen above the title.</summary>
    public void ReturnToTitle()
    {
        while (_stack.Count > 1) Pop();
    }

    public void Update(float dt)
    {
        if (_stack.Count > 0) _stack[^1].Update(dt);
    }

    public void Draw(Ui ui)
    {
        if (_stack.Count == 0) return;
        int first = _stack.Count - 1;
        while (first > 0 && _stack[first].IsOverlay) first--;
        for (int i = first; i < _stack.Count; i++) _stack[i].Draw(ui);
    }
}
