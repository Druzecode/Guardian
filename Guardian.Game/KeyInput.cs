using System.Text;
using Microsoft.Xna.Framework.Input;

namespace Guardian.Game;

/// <summary>Keyboard state for one frame: edge detection ("pressed this frame") and the characters typed this frame.</summary>
public sealed class KeyInput
{
    private KeyboardState _previous, _current;
    private readonly StringBuilder _pendingText = new();

    /// <summary>Characters typed since the last frame (window text input, so letters respect the keyboard layout).</summary>
    public string Typed { get; private set; } = "";

    public void Update(KeyboardState now)
    {
        _previous = _current;
        _current = now;
        Typed = _pendingText.ToString();
        _pendingText.Clear();
    }

    public void AddTyped(char c) => _pendingText.Append(c);

    public bool Pressed(Keys key) => _current.IsKeyDown(key) && !_previous.IsKeyDown(key);

    public bool Held(Keys key) => _current.IsKeyDown(key);

    public bool AnyPressed() => _current.GetPressedKeys().Any(k => !_previous.IsKeyDown(k));
}
