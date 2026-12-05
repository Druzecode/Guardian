(function () {
'use strict';
// Audio for the web build. Port of Guardian.Game/Effects/AudioPlayer.cs plus the sound/music parts of
// EffectsDirector.Apply: plays the sounds declared in G.EffectsData (effects.json) in response to sim events.
//   SFX:   Web Audio (fetch + decodeAudioData) when available, which needs http(s). On file:// the fetch is blocked,
//          so each sound falls back to a fresh <audio> element per play.
//   Music: one looping <audio> element. The file is chosen with canPlayType, so an MP3/M4A can be added later.
//          Over http it is routed through a GainNode (duck-on-pause; iOS ignores element.volume). On file:// the
//          element volume is used instead, because a MediaElementSource on a file:// page outputs silence.
// Browsers block audio until a user gesture: call unlock() from the first input. Every failure is silent.
const G = (globalThis.Guardian ??= {});

// Music container types by extension, for canPlayType.
const MUSIC_TYPES = Object.freeze({
  '.ogg': 'audio/ogg; codecs="vorbis"',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4; codecs="mp4a.40.2"',
});
// Extra music encodings to try after the declared file, best first. Add 'mp3' once tools produce it.
const MUSIC_ALTERNATES = Object.freeze([]);

const ext = (file) => (file.match(/\.[a-z0-9]+$/i)?.[0] ?? '').toLowerCase();
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const silent = (fn) => { try { return fn(); } catch { return undefined; } };

class GameAudio {
  // data: G.EffectsData. base: URL prefix for the sound files (paths in the data are relative to web/).
  constructor(data, { base = '' } = {}) {
    this.data = data ?? { sounds: {}, events: {} };
    this.base = base;
    this.effects = new Map();   // id -> { def, buffer, mode: 'loading' | 'web-audio' | 'html-audio', voices }
    this.music = null;          // { id, def, el, gain }
    this.musicWanted = false;   // ensureMusic() was asked before the unlock; start it on unlock
    this.paused = false;
    this.muted = false;

    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    this.ctx = AC ? silent(() => new AC()) ?? null : null;   // starts 'suspended' until a gesture
    this.httpOrigin = /^https?:$/.test(globalThis.location?.protocol ?? '');

    for (const [id, def] of Object.entries(this.data.sounds ?? {})) {
      if (String(def.kind).toLowerCase() === 'music') this.loadMusic(id, def);
      else this.loadEffect(id, def);
    }
  }

  // 'web-audio' when every effect decoded, 'html-audio' when any fell back, 'loading' while pending. For the debug line.
  get mode() {
    const modes = [...this.effects.values()].map((e) => e.mode);
    if (modes.includes('loading')) return 'loading';
    return modes.includes('html-audio') ? 'html-audio' : 'web-audio';
  }

  loadEffect(id, def) {
    const fx = { def, url: this.base + def.file, buffer: null, mode: 'loading', voices: [] };
    this.effects.set(id, fx);
    if (!this.ctx || typeof fetch !== 'function') { fx.mode = 'html-audio'; return; }
    fetch(fx.url)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
      .then((bytes) => new Promise((resolve, reject) => this.ctx.decodeAudioData(bytes, resolve, reject)))
      .then((buffer) => { fx.buffer = buffer; fx.mode = 'web-audio'; })
      .catch(() => { fx.mode = 'html-audio'; });   // file:// lands here
  }

  loadMusic(id, def) {
    if (typeof Audio !== 'function') return;
    const el = silent(() => new Audio());
    if (!el) return;
    const base = def.file.replace(/\.[a-z0-9]+$/i, '');
    const candidates = [def.file, ...MUSIC_ALTERNATES.map((e) => `${base}.${e}`)];
    const file = candidates.find((f) => el.canPlayType(MUSIC_TYPES[ext(f)] ?? '') !== '');
    if (!file) return;   // no playable encoding: run without music, as the .NET build does when the OGG is missing
    el.src = this.base + file;
    el.loop = def.loop !== false;
    el.preload = 'auto';
    let gain = null;
    if (this.ctx && this.httpOrigin) {
      gain = silent(() => {
        const g = this.ctx.createGain();
        this.ctx.createMediaElementSource(el).connect(g).connect(this.ctx.destination);
        return g;
      }) ?? null;
    }
    this.music = { id, def, el, gain };
    this.applyMusicVolume();
  }

  // Call from the first user gesture (key or pointer). Resumes Web Audio and starts music that was asked for.
  // resume() can take a while to settle (audio device start-up), so music asked for meanwhile is retried once it has.
  unlock() {
    // Already running (a later gesture): only re-try the music, which is a no-op while it plays.
    if (this.ctx?.state === 'running') { if (this.musicWanted) this.ensureMusic(); return; }
    const retry = () => { if (this.musicWanted) this.ensureMusic(); };
    if (this.ctx && this.ctx.state === 'suspended') {
      if (!this.listening) {
        this.listening = true;
        silent(() => this.ctx.addEventListener('statechange', retry));
      }
      this.ctx.resume().then(retry, () => {});
    }
    retry();
  }

  // Plays one effect (AudioPlayer.Play). volume: per-event multiplier; pitchJitter: +-fraction of playback rate.
  play(id, volume = 1, pitchJitter = 0) {
    const fx = this.effects.get(id);
    if (!fx || fx.mode === 'loading' || this.muted) return;
    fx.voices = fx.voices.filter((v) => !v.done);
    if (fx.voices.length >= (fx.def.maxVoices ?? 4)) return;
    const vol = clamp01((volume ?? 1) * (fx.def.volume ?? 1));
    const rate = pitchJitter > 0 ? 1 + (Math.random() * 2 - 1) * pitchJitter : 1;
    const voice = { done: false };
    silent(() => {
      if (fx.mode === 'web-audio') {
        if (this.ctx.state !== 'running') return;   // locked: drop the sound rather than queue a burst for later
        const src = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();
        src.buffer = fx.buffer;
        src.playbackRate.value = rate;
        gain.gain.value = vol;
        src.connect(gain).connect(this.ctx.destination);
        src.onended = () => { voice.done = true; };
        src.start();
      } else {
        const el = new Audio(fx.url);
        el.volume = vol;
        el.preservesPitch = false;
        el.playbackRate = rate;
        el.onended = el.onerror = () => { voice.done = true; };
        el.play().catch(() => { voice.done = true; });   // autoplay refusal stays silent
      }
      fx.voices.push(voice);
    });
  }

  // Starts the music if it is not playing (AudioPlayer.EnsureMusic). Before the unlock it is remembered instead.
  ensureMusic() {
    this.musicWanted = true;
    const m = this.music;
    if (!m || !m.el.paused) return;
    if (this.ctx && this.ctx.state === 'suspended' && m.gain) return;   // routed through a locked context: wait
    silent(() => m.el.play()?.catch(() => {}));
  }

  stopMusic() {
    this.musicWanted = false;
    const m = this.music;
    if (!m) return;
    silent(() => { m.el.pause(); m.el.currentTime = 0; });
  }

  // Ducks the music while paused (per-sound duckOnPause).
  setPaused(paused) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.applyMusicVolume();
  }

  // SOUND off (touch-design §4, §7): silences effects and music. The music keeps its place and comes back on unmute.
  setMuted(muted) {
    this.muted = !!muted;
    this.applyMusicVolume();
  }

  // True once a user gesture has let audio play (the title's SOUND chip draws muted until then).
  get unlocked() {
    return this.ctx ? this.ctx.state === 'running' : this.musicWanted && this.music !== null && !this.music.el.paused;
  }

  applyMusicVolume() {
    const m = this.music;
    if (!m) return;
    const v = this.muted ? 0 : clamp01((m.def.volume ?? 1) * (this.paused ? (m.def.duckOnPause ?? 1) : 1));
    silent(() => {
      if (m.gain) m.gain.gain.value = v;
      else m.el.volume = v;
    });
  }

  // Sound and music responses for one update's events (EffectsDirector.Handle/Apply, the audio parts).
  // classic: use the classic responses (single voice is not modelled yet).
  handle(events, classic = false) {
    if (!events.length) return;
    const kinds = new Set(events.map((e) => e.kind));   // for skipIfSameTick
    for (const e of events) {
      const r = this.data.events?.[e.kind]?.[classic ? 'classic' : 'modern'];
      if (e.kind === 'GameOver') this.stopMusic();
      if (!r) continue;
      const snd = r.sound;
      if (snd && !(snd.skipIfSameTick ?? []).some((k) => kinds.has(k))) this.play(snd.id, snd.volume, classic ? 0 : snd.pitchJitter);
      if (r.music === 'stop') this.stopMusic();
    }
  }
}

G.GameAudio = GameAudio;
})();
