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
})();
