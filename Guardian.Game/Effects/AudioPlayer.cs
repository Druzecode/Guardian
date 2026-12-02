using Guardian.Core.Effects;
using Microsoft.Xna.Framework.Audio;
using Microsoft.Xna.Framework.Media;

namespace Guardian.Game.Effects;

/// <summary>
/// Plays the sounds declared in effects.json. WAVs are loaded with <see cref="SoundEffect.FromStream"/>. Music is a
/// looping OGG played through <see cref="MediaPlayer"/> (a <see cref="Song"/>); if the OGG is not shipped, the WAV plays
/// as a looping <see cref="SoundEffectInstance"/> instead. Any audio failure (no device, bad file) is swallowed so the
/// game still runs silently.
/// </summary>
public sealed class AudioPlayer : IDisposable
{
    /// <summary>One looping background track: a Song (OGG) or a looping instance (WAV fallback).</summary>
    private sealed class MusicTrack(Song? song, SoundEffectInstance? instance) : IDisposable
    {
        public bool IsPlaying => song is not null
            ? MediaPlayer.State == MediaState.Playing && MediaPlayer.Queue.ActiveSong == song
            : instance!.State == SoundState.Playing;

        public void Play()
        {
            if (song is not null)
            {
                MediaPlayer.IsRepeating = true;
                MediaPlayer.Play(song);
            }
            else instance!.Play();
        }

        public void Stop()
        {
            if (song is not null)
            {
                if (MediaPlayer.Queue.ActiveSong == song) MediaPlayer.Stop();
            }
            else instance!.Stop();
        }

        public void SetVolume(float volume)
        {
            if (song is not null) MediaPlayer.Volume = volume;
            else instance!.Volume = volume;
        }

        public void Dispose()
        {
            instance?.Dispose();
            song?.Dispose();
        }
    }

    private readonly EffectsConfig _config;
    private readonly Dictionary<string, SoundEffect> _effects = [];
    private readonly Dictionary<string, List<SoundEffectInstance>> _voices = [];
    private readonly Dictionary<string, MusicTrack> _music = [];
    private readonly Random _rng = new();

    public AudioPlayer(EffectsConfig config, string contentDir)
    {
        _config = config;
        foreach (var (id, def) in config.Sounds)
        {
            try
            {
                if (def.IsMusic)
                {
                    var track = LoadMusic(contentDir, def.File, def.Volume, def.Loop);
                    if (track is not null) _music[id] = track;
                    continue;
                }

                string path = Path.Combine(contentDir, def.File);
                if (!File.Exists(path)) continue;
                using var stream = File.OpenRead(path);
                _effects[id] = SoundEffect.FromStream(stream);
            }
            catch (Exception) { /* silent */ }
        }
    }

    /// <summary>Music from the OGG next to the declared file, else the declared WAV as a looping instance; null if neither exists.</summary>
    private static MusicTrack? LoadMusic(string contentDir, string file, float volume, bool loop)
    {
        try
        {
            string ogg = Path.Combine(contentDir, Path.ChangeExtension(file, ".ogg"));
            if (File.Exists(ogg))
                return new MusicTrack(Song.FromUri(Path.GetFileNameWithoutExtension(ogg), new Uri(ogg)), null);

            string wav = Path.Combine(contentDir, file);
            if (!File.Exists(wav)) return null;
            using var stream = File.OpenRead(wav);
            var instance = SoundEffect.FromStream(stream).CreateInstance();
            instance.IsLooped = loop;
            instance.Volume = volume;
            return new MusicTrack(null, instance);
        }
        catch (Exception) { return null; }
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
                Safe(() => { if (!m.IsPlaying) m.Play(); });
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
                Safe(() => m.SetVolume(Math.Clamp(def.Volume * (paused ? def.DuckOnPause : 1f), 0f, 1f)));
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
