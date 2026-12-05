(function () {
'use strict';
// The settings rows shared by SETTINGS and the PAUSE menu, in the order SETTINGS shows them:
//   swap         BUTTON SIDE     NORMAL / SWAPPED   touch devices only (app.touchDevice)
//   reduce       REDUCE EFFECTS  ON / OFF           always
//   sound        SOUND           ON / OFF           always (settings.muted)
//   fullscreen   FULLSCREEN      ON / OFF           only where the browser supports it (app.fullscreen)
// Labels, values, toggles and the row drawing live here so the two screens stay identical. The app supplies the
// side effects, each applied at once (so the pause menu updates live): applyLayout() for BUTTON SIDE (re-lays out
// the touch controls), applyReduceEffects(), applyAudio(), and fullscreen.toggle().
const G = (globalThis.Guardian ??= {});

const TR = {
  // The row ids on this device, in order.
  rows(app) {
    const out = [];
    if (app.touchDevice) out.push('swap');
    out.push('reduce', 'sound');
    if (TR.fullscreenSupported(app)) out.push('fullscreen');
    return out;
  },

  fullscreenSupported(app) {
    return app.fullscreen?.supported === true;
  },

  // The stored choice, else the effective value (the system's motion preference).
  reduceOn(app) {
    return app.settings?.reduceEffects ?? app.reduceEffects === true;
  },

  // [name, value shown, on] for a row id.
  label(app, id) {
    const s = app.settings ?? {};
    switch (id) {
      case 'swap': return ['BUTTON SIDE', s.touchSwap ? 'SWAPPED' : 'NORMAL', !!s.touchSwap];
      case 'reduce': { const on = TR.reduceOn(app); return ['REDUCE EFFECTS', on ? 'ON' : 'OFF', on]; }
      case 'sound': { const muted = !!s.muted; return ['SOUND', muted ? 'OFF' : 'ON', !muted]; }
      case 'fullscreen': { const on = !!app.fullscreen?.active; return ['FULLSCREEN', on ? 'ON' : 'OFF', on]; }
      default: return [id, '', false];
    }
  },

  toggle(app, id) {
    const s = app.settings;
    switch (id) {
      case 'swap': s?.setFlag?.('touchSwap', !s.touchSwap); app.applyLayout?.(); break;
      case 'reduce': s?.setReduceEffects?.(!TR.reduceOn(app)); app.applyReduceEffects?.(); break;
      case 'sound': s?.setFlag?.('muted', !s.muted); app.applyAudio?.(); break;
      case 'fullscreen': app.fullscreen?.toggle?.(); break;
    }
  },

  // One row at (x, y), w x h: name on the left, value on the right. The selected or pressed row takes the highlight.
  // opts.outlined: unselected rows get the framed background too (SETTINGS and touch). opts.font: the name's font.
  drawRow(ui, x, y, w, h, [name, value, on], active, { outlined = true, font = ui.display(14) } = {}) {
    const { ink, dim, glow, teal } = ui.colors;
    if (active || outlined) {
      ui.fill(x, y, w, h, active ? G.Ui.rgba(teal, 0.25) : 'rgba(6,10,26,0.6)');
      ui.border(x, y, w, h, active ? G.Ui.rgba(glow, 0.8) : G.Ui.rgba(teal, 0.43));
    }
    ui.text(name, x + 16, y + h / 2, font, active ? ink : dim);
    ui.text(value, x + w - 16, y + h / 2, ui.mono(14), on ? glow : dim, 'right');
  },
};

G.ToggleRows = TR;
})();
