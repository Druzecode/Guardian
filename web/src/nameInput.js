(function () {
'use strict';
// Name entry with the device's own keyboard (docs/web/touch-design.md section 5). A real <input> laid over the
// canvas name field (state A); while it has focus, the same input moves into a compact bar pinned to the top of
// the visual viewport, so the field, BACK and START stay above the OS keyboard (state B).
//
// The pure helpers (filter, caret, font size, rect mapping) load in node and are tested in NameInputTests.js.
// The DOM part (G.NameInput) is only constructed in the browser.
//
// Integration (main.js): getCanvasRect returns the layout's canvas area in CSS px; onKeyboardOpen / onKeyboardClosed
// hold and release the layout (G.LayoutWatcher.hold), so the canvas does not jump while the keyboard is up;
// app.nameInput is what NameEntryScreen uses on touch; applyLayout() calls updateRect().
//
// No auto-focus: iOS opens the keyboard only for a focus() inside a user gesture, so the player taps the field.
const G = (globalThis.Guardian ??= {});

const LOGICAL_W = 790, LOGICAL_H = 570;
const MIN_FONT_PX = 16;        // iOS zooms the page when a smaller input gets focus
const FIELD_FONT = 24;         // logical px, Mono 24 (ui-spec 3)
const FIELD_PAD = 14;          // logical px, text inset in the field
const FLASH_MS = 150;          // red border after an empty Go (ui-spec 3)
const ARM_MS = 400;            // after show(): the opening tap's follow-up mouse events are over by then
const CLICK_AFTER_TOUCH_MS = 800;   // a click this soon after a touch pointerup on the same button is that tap's echo

// --- Pure helpers -----------------------------------------------------------------------------------------

// Allowed characters only (PilotName), cut to the max length. Not trimmed: start() trims, as on desktop.
function filterName(raw) {
  return Array.from(raw ?? '').filter((ch) => G.PilotName.isAllowed(ch)).slice(0, G.PilotName.maxLength).join('');
}

// Filters and keeps the caret after the same characters it was after: the new caret is the number of kept
// characters left of the old caret (capped at the result length).
function filterWithCaret(raw, caret) {
  const value = filterName(raw);
  const before = filterName(Array.from(raw ?? '').slice(0, caret ?? 0).join(''));
  return { value, caret: Math.min(before.length, value.length) };
}

// The input/composition state machine. While an IME composes (Android keyboards compose whole words), the value
// is left alone; filtering then would break the composition. It filters once composition ends.
class NameFieldModel {
  constructor() { this.composing = false; }
  compositionStart() { this.composing = true; }
  // Returns { value, caret } to apply.
  compositionEnd(raw, caret) {
    this.composing = false;
    return filterWithCaret(raw, caret);
  }
  // Returns { value, caret } to apply, or null while composing.
  input(raw, caret, isComposing = false) {
    if (this.composing || isComposing) return null;
    return filterWithCaret(raw, caret);
  }
}

// CSS font size for the field: Mono 24 logical at the canvas scale, never below 16 px.
function fieldFontPx(scale) {
  return Math.max(MIN_FONT_PX, FIELD_FONT * scale);
}

// The letterboxed 790x570 area inside an element box { left, top, width, height } (same fit as main.js resize()).
function fitLogical(box) {
  const s = Math.min(box.width / LOGICAL_W, box.height / LOGICAL_H);
  return {
    left: box.left + (box.width - LOGICAL_W * s) / 2,
    top: box.top + (box.height - LOGICAL_H * s) / 2,
    width: LOGICAL_W * s,
    height: LOGICAL_H * s,
  };
}

// Logical rect { x, y, w, h } -> CSS px rect, given the canvas's logical area in CSS px.
function logicalToCss(rect, canvasRect) {
  const s = canvasRect.width / LOGICAL_W;
  return { left: canvasRect.left + rect.x * s, top: canvasRect.top + rect.y * s, width: rect.w * s, height: rect.h * s, scale: s };
}

// --- DOM overlay (browser only) ---------------------------------------------------------------------------

const CSS = `
.gn-root { position: fixed; inset: 0; pointer-events: none; z-index: 10; display: none; }
.gn-root.gn-on { display: block; }
.gn-input { position: fixed; z-index: 1; box-sizing: border-box; margin: 0; border: 0; outline: none; background: transparent;
  color: #E8F4FF; caret-color: #4FE8E0; font-family: "Share Tech Mono", monospace; pointer-events: auto;
  -webkit-appearance: none; appearance: none; border-radius: 0; padding: 0;
  -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; touch-action: manipulation; }
.gn-input::selection { background: rgba(18,163,163,0.45); color: #E8F4FF; }
.gn-bar { position: fixed; display: none; box-sizing: border-box; pointer-events: auto;
  left: calc(env(safe-area-inset-left, 0px) + 8px); right: calc(env(safe-area-inset-right, 0px) + 8px);
  padding: 8px 12px 6px; background: rgba(6,10,26,0.92); border: 1px solid rgba(18,163,163,0.63); border-radius: 8px;
  font-family: "Share Tech Mono", monospace; color: #E8F4FF; }
.gn-root.gn-compact .gn-bar { display: block; }
.gn-head { display: flex; justify-content: space-between; align-items: center; height: 22px; }
.gn-title { font: 700 14px "Orbitron", sans-serif; letter-spacing: 0.5px; }
.gn-count, .gn-hint { color: #7F93B5; font-size: 12px; }
.gn-row { display: flex; gap: 12px; align-items: stretch; height: 48px; margin: 6px 0; }
.gn-slot { flex: 1; position: relative; border: 1.5px solid rgba(79,232,224,0.92); border-radius: 6px; background: #0A1228; }
.gn-slot.gn-flash { border-color: #FF3B30; }
.gn-btn { box-sizing: border-box; border-radius: 8px; font: 700 15px "Orbitron", sans-serif; color: #E8F4FF;
  border: 1.5px solid rgba(18,163,163,0.65); background: rgba(6,10,26,0.6); padding: 0 14px; cursor: pointer;
  -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.gn-btn.gn-primary { background: rgba(18,163,163,0.28); border-color: rgba(79,232,224,0.86); min-width: 124px; }
.gn-btn.gn-back { min-width: 96px; }
.gn-btn:active { background: rgba(18,163,163,0.47); border-color: #4FE8E0; color: #4FE8E0; }
`;

function el(doc, tag, cls, text) {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

class NameInput {
  // timers: injectable for tests ({ set(fn, ms) -> id, clear(id) }).
  constructor({ getCanvasRect, onKeyboardOpen = null, onKeyboardClosed = null, doc = globalThis.document, win = globalThis,
    timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) } } = {}) {
    this.timers = timers;
    this.armTimer = null;
    this.doc = doc;
    this.win = win;
    this.getCanvasRect = getCanvasRect;
    this.onKeyboardOpen = onKeyboardOpen;
    this.onKeyboardClosed = onKeyboardClosed;
    this.model = new NameFieldModel();
    this.opts = null;          // { fieldRect, onChange, onSubmit, onBack } while shown
    this.focused = false;
    this.flashTimer = null;

    this.style = el(doc, 'style');
    this.style.textContent = CSS;
    doc.head.appendChild(this.style);

    this.root = el(doc, 'div', 'gn-root');
    const input = el(doc, 'input', 'gn-input');
    Object.entries({
      type: 'text', maxlength: String(G.PilotName.maxLength), autocapitalize: 'characters', autocomplete: 'off',
      autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', inputmode: 'text', 'aria-label': 'Pilot name',
      name: 'pilot',
    }).forEach(([k, v]) => input.setAttribute(k, v));
    this.input = input;

    // Compact bar (state B): title + counter, BACK | field slot | START, hint.
    this.bar = el(doc, 'div', 'gn-bar');
    const head = el(doc, 'div', 'gn-head');
    head.append(el(doc, 'span', 'gn-title', 'ENTER PILOT NAME'));
    this.count = el(doc, 'span', 'gn-count');
    head.append(this.count);
    const row = el(doc, 'div', 'gn-row');
    this.backBtn = el(doc, 'button', 'gn-btn gn-back', '\u2039 BACK');
    this.slot = el(doc, 'div', 'gn-slot');
    this.startBtn = el(doc, 'button', 'gn-btn gn-primary', 'START');
    this.backBtn.type = this.startBtn.type = 'button';
    row.append(this.backBtn, this.slot, this.startBtn);
    this.bar.append(head, row, el(doc, 'div', 'gn-hint', 'LETTERS, DIGITS, SPACE \u00b7 GO = START \u00b7 DONE = CLOSE KEYBOARD'));
    this.root.append(this.bar, input);
    doc.body.appendChild(this.root);

    this.listen();
  }

  listen() {
    const { input, win } = this;
    const on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); this.unlisteners.push(() => t.removeEventListener(type, fn, opt)); };
    this.unlisteners = [];

    on(input, 'compositionstart', () => this.model.compositionStart());
    on(input, 'compositionend', () => this.apply(this.model.compositionEnd(input.value, input.selectionStart)));
    on(input, 'input', (e) => this.apply(this.model.input(input.value, input.selectionStart, e.isComposing)));
    on(input, 'keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); this.submit(); }
      else if (e.key === 'Escape') { e.preventDefault(); this.opts?.onBack?.(); }
    });
    on(input, 'focus', () => this.enterCompact());
    on(input, 'blur', () => this.leaveCompact());

    // Bar buttons act on the finger's pointerup, not on click. On Android Chrome a tap on a button blurs the input
    // before the click (preventDefault on pointerdown doesn't stop it): the keyboard closes, leaveCompact() hides the
    // bar, and the click lands on the canvas, so the first START tap did nothing. pointerup comes before that blur,
    // while the bar is still there. The click is still handled for mouse and keyboard (Enter/Space on the button),
    // but not again right after a touch pointerup.
    const press = (b, fn) => {
      let touchedAt = -Infinity;
      on(b, 'pointerdown', (e) => e.preventDefault());
      on(b, 'mousedown', (e) => e.preventDefault());
      on(b, 'pointerup', (e) => {
        if (e.pointerType === 'mouse') return;
        touchedAt = Date.now();
        fn();
      });
      on(b, 'click', () => { if (Date.now() - touchedAt > CLICK_AFTER_TOUCH_MS) fn(); });
    };
    press(this.startBtn, () => this.submit());
    press(this.backBtn, () => this.opts?.onBack?.());

    const vv = win.visualViewport;
    const place = () => this.placeBar();
    if (vv) { on(vv, 'resize', place); on(vv, 'scroll', place); }
    on(win, 'resize', () => this.updateRect());
  }

  // Shows state A over the canvas field. fieldRect is logical { x, y, w, h }. Does not focus (see header).
  show({ value = '', fieldRect, onChange, onSubmit, onBack }) {
    this.opts = { fieldRect, onChange, onSubmit, onBack };
    this.setValue(value);
    this.root.classList.add('gn-on');
    this.updateRect();
    // Tap-through: the screen opens on the pointerup of a menu tap, and the browser's follow-up mouse events for
    // that tap (mousedown / click) are hit-tested again, so they landed on this new input when the menu row was under
    // the field, focusing it (and on a phone raising the keyboard) uninvited. The input ignores pointers until that
    // gesture is over. A timer, not "the next pointerdown": hit-testing happens before any handler could re-arm it.
    this.input.style.pointerEvents = 'none';
    this.timers.clear(this.armTimer);
    this.armTimer = this.timers.set(() => { this.input.style.pointerEvents = ''; }, ARM_MS);
  }

  hide() {
    if (!this.opts) return;
    this.timers.clear(this.armTimer);
    this.opts = null;
    if (this.focused) this.input.blur();
    this.root.classList.remove('gn-on', 'gn-compact');
  }

  get visible() { return this.opts !== null; }

  // From the screen while the input has no focus (hardware keyboard typing goes through the screen then).
  setValue(value) {
    if (this.input.value !== value) this.input.value = value;
    this.count.textContent = `${value.length} / ${G.PilotName.maxLength}`;
  }

  apply(result) {
    if (!result) return;
    const { input } = this;
    if (input.value !== result.value) {
      input.value = result.value;
      try { input.setSelectionRange(result.caret, result.caret); } catch { /* not focused */ }
    }
    this.count.textContent = `${result.value.length} / ${G.PilotName.maxLength}`;
    this.opts?.onChange?.(result.value);
  }

  // Go / Enter / START. onSubmit returns false when the name is rejected (empty): flash, keep the keyboard.
  submit() {
    if (!this.opts) return;
    const ok = this.opts.onSubmit?.(this.input.value);
    if (ok === false) {
      this.flash();
      return;
    }
    if (this.focused) this.input.blur();
  }

  flash() {
    // State B flashes the bar's field; in state A the canvas draws the red border (the screen's own flash).
    if (!this.focused) return;
    this.slot.classList.add('gn-flash');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.slot.classList.remove('gn-flash'), FLASH_MS);
  }

  // State A: the input sits on the canvas field.
  updateRect() {
    if (!this.opts || this.focused || !this.getCanvasRect) return;
    const r = logicalToCss(this.opts.fieldRect, this.getCanvasRect());
    this.setInputBox(r, `0 0 0 ${FIELD_PAD * r.scale}px`, fieldFontPx(r.scale));
  }

  // State B: the input is laid over the compact bar's field slot at the top of the visual viewport.
  // It is NOT moved into the slot: moving a focused element in the DOM blurs it, which closed the keyboard the
  // moment it opened (and broke long-press paste) on phones. It stays where it is and is only repositioned.
  enterCompact() {
    if (!this.opts) return;
    this.focused = true;
    this.onKeyboardOpen?.();
    this.root.classList.add('gn-compact');
    this.placeBar();
    // Pre-filled name selected, so typing replaces it (iOS ignores a select() inside focus; do it a tick later).
    this.selectTimer = setTimeout(() => { try { this.input.setSelectionRange(0, this.input.value.length); } catch { /* blurred */ } }, 0);
  }

  leaveCompact() {
    if (!this.focused) return;
    clearTimeout(this.selectTimer);
    this.focused = false;
    this.root.classList.remove('gn-compact');
    this.updateRect();
    this.win.scrollTo?.(0, 0);         // undo any pan Safari made for the keyboard
    this.onKeyboardClosed?.();
  }

  placeBar() {
    if (!this.focused) return;
    const vv = this.win.visualViewport;
    this.bar.style.top = `${(vv ? vv.offsetTop : 0) + 8}px`;
    // The input follows the slot (the bar is visible now, so the slot has its real box).
    const r = this.slot.getBoundingClientRect();
    this.setInputBox({ left: r.left, top: r.top, width: r.width, height: r.height }, '0 14px', 20);
  }

  setInputBox(r, padding, fontPx) {
    const s = this.input.style;
    s.left = `${r.left}px`;
    s.top = `${r.top}px`;
    s.width = `${r.width}px`;
    s.height = `${r.height}px`;
    s.padding = padding;
    s.fontSize = `${fontPx}px`;
  }

  // Not called anywhere: there is one NameInput per page, and it lives as long as the page. Don't call it on
  // pagehide: a page restored from the back/forward cache would come back without its input.
  destroy() {
    this.hide();
    clearTimeout(this.selectTimer);
    this.unlisteners.forEach((f) => f());
    this.root.remove();
    this.style.remove();
  }
}

NameInput.filterName = filterName;
NameInput.filterWithCaret = filterWithCaret;
NameInput.fieldFontPx = fieldFontPx;
NameInput.fitLogical = fitLogical;
NameInput.logicalToCss = logicalToCss;
NameInput.Model = NameFieldModel;
G.NameInput = NameInput;
})();
