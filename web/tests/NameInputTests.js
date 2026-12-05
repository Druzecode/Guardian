(function () {
'use strict';
// Tests for the pure parts of web/src/nameInput.js: PilotName filtering, caret keeping, IME composition,
// the 16 px font floor and the logical -> CSS rect mapping. The DOM overlay itself is checked in a browser.
const G = (globalThis.Guardian ??= {});
const H = G.harness;
const NI = G.NameInput;

H.test('NameInput_Filter_DropsDisallowedAndCutsToMaxLength', () => {
  H.eq(NI.filterName('Ace-1!'), 'Ace1');
  H.eq(NI.filterName('\u00e9\u00e9NOVA 7\u{1F600}'), 'NOVA 7');
  H.eq(NI.filterName('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKL');
  H.eq(NI.filterName(' A '), ' A ', 'not trimmed here: start() trims');
  H.eq(NI.filterName(null), '');
});

H.test('NameInput_FilterWithCaret_KeepsTheCaretAfterTheSameCharacters', () => {
  // "AC" + typed "!" at the caret (3) -> "AC", caret 2
  H.eq(NI.filterWithCaret('AC!', 3), { value: 'AC', caret: 2 });
  // Paste "x-y" in the middle of "AB": "Ax-yB", caret 4 -> "AxyB", caret 3
  H.eq(NI.filterWithCaret('Ax-yB', 4), { value: 'AxyB', caret: 3 });
  // Over the limit: caret capped at the result length
  H.eq(NI.filterWithCaret('ABCDEFGHIJKLMN', 14), { value: 'ABCDEFGHIJKL', caret: 12 });
});

H.test('NameInput_Model_LeavesTheValueAloneWhileComposing', () => {
  const m = new NI.Model();
  H.eq(m.input('Ac', 2), { value: 'Ac', caret: 2 });
  m.compositionStart();
  H.eq(m.input('Ace-', 4), null, 'no filtering mid-composition');
  H.eq(m.input('Ace-', 4, true), null);
  H.eq(m.compositionEnd('Ace-', 4), { value: 'Ace', caret: 3 });
  H.eq(m.input('Ace!', 4), { value: 'Ace', caret: 3 }, 'filters again after the composition');
  H.eq(new NI.Model().input('x', 1, true), null, 'event.isComposing alone also defers');
});

H.test('NameInput_FieldFont_NeverBelow16px', () => {
  H.eq(NI.fieldFontPx(0.5), 16);
  H.near(NI.fieldFontPx(0.684), 16.416, 1e-9);
  H.eq(NI.fieldFontPx(1.5), 36);
});

H.test('NameInput_RectMapping_PhoneLandscapeLetterbox', () => {
  // 844x390 window: height-bound, scale 390/570, canvas area centred horizontally.
  const area = NI.fitLogical({ left: 0, top: 0, width: 844, height: 390 });
  const s = 390 / 570;
  H.near(area.width, 790 * s, 1e-9);
  H.near(area.left, (844 - 790 * s) / 2, 1e-9);
  H.eq(area.top, 0);
  const r = NI.logicalToCss({ x: 215, y: 242, w: 360, h: 48 }, area);
  H.near(r.left, area.left + 215 * s, 1e-9);
  H.near(r.top, 242 * s, 1e-9);
  H.near(r.width, 360 * s, 1e-9);
  H.near(r.height, 48 * s, 1e-9);
  H.near(r.scale, s, 1e-12);
});

// --- DOM overlay, through a minimal fake document --------------------------------------------------------------

// Elements record how often they were moved: re-parenting a focused <input> blurs it in a real browser.
function fakeDom() {
  const make = (tag) => {
    const listeners = new Map();
    const classes = new Set();
    const e = {
      tagName: tag.toUpperCase(), children: [], parentNode: null, moves: 0, style: {}, attrs: {}, value: '',
      textContent: '', className: '', rect: { left: 0, top: 0, width: 0, height: 0 },
      classList: { add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)), contains: (c) => classes.has(c) },
      setAttribute(k, v) { e.attrs[k] = String(v); }, removeAttribute(k) { delete e.attrs[k]; },
      appendChild(c) { if (c.parentNode) { c.parentNode.children.splice(c.parentNode.children.indexOf(c), 1); c.moves++; } c.parentNode = e; e.children.push(c); return c; },
      append(...cs) { cs.forEach((c) => e.appendChild(c)); },
      remove() { e.parentNode?.children.splice(e.parentNode.children.indexOf(e), 1); e.parentNode = null; },
      addEventListener(t, fn) { listeners.set(t, [...(listeners.get(t) ?? []), fn]); },
      removeEventListener(t, fn) { listeners.set(t, (listeners.get(t) ?? []).filter((f) => f !== fn)); },
      dispatch(t, ev = {}) { for (const fn of listeners.get(t) ?? []) fn(ev); },
      getBoundingClientRect() { return e.rect; },
      setSelectionRange() {}, blur() { e.dispatch('blur'); },
    };
    return e;
  };
  const doc = { createElement: make, head: make('head'), body: make('body') };
  const win = { addEventListener() {}, removeEventListener() {}, scrollTo() {}, visualViewport: null };
  return { doc, win };
}

function overlay() {
  const { doc, win } = fakeDom();
  const events = [];
  // Manual timers: run() fires everything pending.
  const pending = new Map();
  let next = 1;
  const timers = {
    set: (fn, ms) => { pending.set(next, { fn, ms }); return next++; },
    clear: (id) => pending.delete(id),
    run: () => { const all = [...pending.values()]; pending.clear(); all.forEach((t) => t.fn()); },
    pending,
  };
  const ni = new NI({
    doc, win, timers,
    getCanvasRect: () => ({ left: 152, top: 0, width: 540, height: 390 }),
    onKeyboardOpen: () => events.push('open'), onKeyboardClosed: () => events.push('closed'),
  });
  ni.show({ value: 'NOVA', fieldRect: { x: 215, y: 242, w: 360, h: 48 } });
  return { ni, events, timers };
}

H.test('NameInput_Dom_StateAIsAVisibleTappableInputOverTheField', () => {
  const { ni } = overlay();
  const s = ni.input.style;
  H.eq(ni.root.classList.contains('gn-on'), true);
  H.eq(parseFloat(s.width) > 100 && parseFloat(s.height) >= 30, true, `${s.width} x ${s.height}`);
  H.eq(parseFloat(s.fontSize) >= 16, true);
  H.eq(ni.input.value, 'NOVA');
  for (const [k, v] of Object.entries({ type: 'text', maxlength: '12', enterkeyhint: 'go', autocapitalize: 'characters' })) H.eq(ni.input.attrs[k], v, k);
});

H.test('NameInput_Dom_FocusDoesNotMoveTheInput', () => {
  // Regression (phone test of the live build): enterCompact() moved the focused input into the bar's slot, which
  // blurs it in a browser, so the keyboard closed as it opened and long-press paste failed.
  const { ni, events } = overlay();
  const parent = ni.input.parentNode;
  ni.slot.rect = { left: 120, top: 38, width: 400, height: 48 };
  ni.input.dispatch('focus');
  H.eq(ni.focused, true);
  H.eq(ni.input.moves, 0, 'not re-parented');
  H.eq(ni.input.parentNode, parent);
  H.eq(ni.root.classList.contains('gn-compact'), true);
  H.eq([ni.input.style.left, ni.input.style.top, ni.input.style.width, ni.input.style.height], ['120px', '38px', '400px', '48px'], 'laid over the slot');
  H.eq(events, ['open']);
  ni.input.dispatch('blur');
  H.eq(ni.input.moves, 0);
  H.eq(ni.root.classList.contains('gn-compact'), false);
  H.eq(ni.input.style.left, `${152 + 215 * (540 / 790)}px`, 'back over the canvas field');
  H.eq(events, ['open', 'closed']);
});

H.test('NameInput_Dom_OneTouchOnBarStartSubmits', () => {
  // Regression (Android Chrome): START acted on click, which comes after the tap has blurred the input and the bar
  // has gone, so the first press did nothing. It now acts on the touch pointerup, once; the click echo is ignored.
  const { ni } = overlay();
  const submitted = [], backs = [];
  ni.opts.onSubmit = (v) => { submitted.push(v); return true; };
  ni.opts.onBack = () => backs.push(1);
  ni.input.dispatch('focus');
  ni.startBtn.dispatch('pointerdown', { pointerType: 'touch', preventDefault() {} });
  ni.startBtn.dispatch('pointerup', { pointerType: 'touch' });
  H.eq(submitted, ['NOVA'], 'submitted on the lift, while the bar is still up');
  ni.startBtn.dispatch('click', {});
  H.eq(submitted.length, 1, 'the click echo does not submit twice');
  ni.backBtn.dispatch('pointerup', { pointerType: 'touch' });
  ni.backBtn.dispatch('click', {});
  H.eq(backs.length, 1);
});

H.test('NameInput_Dom_MouseClickOnBarStartStillSubmits', () => {
  const { ni } = overlay();
  const submitted = [];
  ni.opts.onSubmit = (v) => { submitted.push(v); return true; };
  ni.startBtn.dispatch('pointerup', { pointerType: 'mouse' });
  H.eq(submitted.length, 0, 'mouse waits for the click');
  ni.startBtn.dispatch('click', {});
  H.eq(submitted.length, 1);
});

H.test('NameInput_Dom_TheOpeningTapCannotReachTheInput', () => {
  // Regression: the menu tap that opens name entry had its follow-up mousedown/click land on the new input and
  // focus it (seen in phone emulation). The input ignores pointers until that gesture is over.
  const { ni, timers } = overlay();
  H.eq(ni.input.style.pointerEvents, 'none', 'right after show()');
  H.eq([...timers.pending.values()].map((t) => t.ms), [400]);
  timers.run();
  H.eq(ni.input.style.pointerEvents, '', 'tappable once the opening gesture is over');
  ni.show({ value: 'ACE', fieldRect: { x: 215, y: 242, w: 360, h: 48 } });
  H.eq(ni.input.style.pointerEvents, 'none', 'again on every show');
  ni.hide();
  H.eq(timers.pending.size, 0, 'hide cancels the timer');
});

H.test('NameInput_Dom_PasteIsFiltered', () => {
  const { ni } = overlay();
  const changes = [];
  ni.opts.onChange = (v) => changes.push(v);
  ni.input.value = 'ACE-1!\u{1F600}';
  ni.input.selectionStart = ni.input.value.length;
  ni.input.dispatch('input', {});
  H.eq(ni.input.value, 'ACE1');
  H.eq(changes, ['ACE1']);
});
})();
