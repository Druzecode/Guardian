using Guardian.Core.Effects;
using Microsoft.Xna.Framework.Audio;

namespace Guardian.Game.Effects;

/// <summary>
/// Plays the sounds declared in effects.json. WAVs are loaded with <see cref="SoundEffect.FromStream"/>; music is a
/// looping <see cref="SoundEffectInstance"/> (DesktopGL's Song type does not play WAV). Any audio failure (no device,
/// bad file) is swallowed so the game still runs silently.
/// </summary>
public sealed class AudioPlayer : IDisposable
{
    private readonly EffectsConfig _config;
    private readonly Dictionary<string, SoundEffect> _effects = [];
    private readonly Dictionary<string, List<SoundEffectInstance>> _voices = [];
    private readonly Dictionary<string, SoundEffectInstance> _music = [];
    private readonly Random _rng = new();

    public AudioPlayer(EffectsConfig config, string contentDir)
    {
        _config = config;
        foreach (var (id, def) in config.Sounds)
        {
            try
            {
                string path = Path.Combine(contentDir, def.File);
                if (!File.Exists(path)) continue;
                using var stream = File.OpenRead(path);
                var fx = SoundEffect.FromStream(stream);
                _effects[id] = fx;
                if (def.IsMusic)
                {
                    var inst = fx.CreateInstance();
                    inst.IsLooped = def.Loop;
                    inst.Volume = def.Volume;
                    _music[id] = inst;
                }
            }
            catch (Exception) { /* silent */ }
        }
    }

    /// <summary>Plays an effect. In classic mode a new sound cuts the previous one (like the original's single PlaySound channel).</summary>
    public void Play(string id, float? volume, float? pitchJitter, bool classic)
    {
        try
        {
            if (!_effects.TryGetValue(id, out var fx) || !_config.Sounds.TryGetValue(id, out var def)) return;

            if (classic && _config.ClassicAudio.SingleVoice)
                foreach (var list in _voices.Values) StopAll(list);

            if (!_voices.TryGetValue(id, out var voices)) _voices[id] = voices = [];
            Prune(voices);
            if (voices.Count >= def.MaxVoices) return;

            float vol = (volume ?? 1f) * def.Volume * (classic ? _config.ClassicAudio.VolumeScale : 1f);
            float pitch = classic || pitchJitter is null or <= 0f
                ? 0f
                : MathF.Log2(1f + (_rng.NextSingle() * 2f - 1f) * pitchJitter.Value);   // +-jitter as a frequency ratio
            var inst = fx.CreateInstance();
            inst.Volume = Math.Clamp(vol, 0f, 1f);
            inst.Pitch = Math.Clamp(pitch, -1f, 1f);
            inst.Play();
            voices.Add(inst);
        }
        catch (Exception) { /* silent */ }
    }

    /// <summary>Starts every music entry whose <c>startOn</c> matches (e.g. "NewGame").</summary>
    public void StartMusic(string trigger)
    {
        foreach (var (id, def) in _config.Sounds)
            if (def.IsMusic && def.StartOn == trigger && _music.TryGetValue(id, out var m))
                Safe(() => { m.Stop(); m.Play(); });
    }

    /// <summary>Starts startOn="NewGame" music that is not already playing.</summary>
    public void EnsureMusic()
    {
        foreach (var (id, def) in _config.Sounds)
            if (def.IsMusic && def.StartOn == "NewGame" && _music.TryGetValue(id, out var m))
                Safe(() => { if (m.State != SoundState.Playing) m.Play(); });
    }

    /// <summary>Stops music whose <c>stopOn</c> matches the trigger.</summary>
    public void StopMusic(string trigger)
    {
        foreach (var (id, def) in _config.Sounds)
            if (def.IsMusic && def.StopOn == trigger && _music.TryGetValue(id, out var m))
                Safe(m.Stop);
    }

    public void StopAllMusic()
    {
        foreach (var m in _music.Values) Safe(m.Stop);
    }

    /// <summary>Ducks music while paused (per-sound <c>duckOnPause</c> multiplier).</summary>
    public void SetPaused(bool paused)
    {
        foreach (var (id, def) in _config.Sounds)
            if (def.IsMusic && _music.TryGetValue(id, out var m))
                Safe(() => m.Volume = Math.Clamp(def.Volume * (paused ? def.DuckOnPause : 1f), 0f, 1f));
    }

    /// <summary>Releases the native source of every finished voice. Call every frame so none linger.</summary>
    public void Update()
    {
        foreach (var list in _voices.Values) Prune(list);
    }

    private static void Prune(List<SoundEffectInstance> voices) =>
        voices.RemoveAll(v =>
        {
            if (v.State != SoundState.Stopped) return false;
            Safe(v.Dispose);
            return true;
        });

    private static void StopAll(List<SoundEffectInstance> list)
    {
        foreach (var v in list) Safe(() => { v.Stop(); v.Dispose(); });
        list.Clear();
    }

    public void Dispose()
    {
        foreach (var list in _voices.Values) StopAll(list);
        foreach (var m in _music.Values) Safe(() => { m.Stop(); m.Dispose(); });
        foreach (var fx in _effects.Values) Safe(fx.Dispose);
        _voices.Clear(); _music.Clear(); _effects.Clear();
    }

    private static void Safe(Action a)
    {
        try { a(); } catch (Exception) { /* silent */ }
    }
}
