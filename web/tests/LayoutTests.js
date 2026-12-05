(function () {
'use strict';
// Tests for web/src/layout.js (docs/web/touch-design.md §2): which layout each form factor gets, button sizes,
// margins, safe areas, the swapped side, hit zones and the menu chips. All sizes are CSS px.
const G = (globalThis.Guardian ??= {});
const H = G.harness;
const L = () => G.Layout;

const compute = (width, height, over = {}) => L().compute({ width, height, touchDevice: true, ...over });
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const visuals = (layout) => Object.values(layout.controls).map((c) => c.visual);

H.test('Layout_DesktopIsThePlainLetterboxWithNoControls', () => {
  const l = L().compute({ width: 1600, height: 900 });
  H.eq(l.kind, 'plain');
  H.eq(l.controls, null);
  H.eq(l.chips, null);
  H.near(l.canvas.scale, 900 / 570, 1e-9);
  H.near(l.canvas.x, (1600 - 790 * 900 / 570) / 2, 1e-9);
});

H.test('Layout_PhonePortraitIsTheRotatePrompt', () => {
  H.eq(compute(390, 844).kind, 'rotate');
  H.eq(compute(412, 915).kind, 'rotate');
  H.eq(L().compute({ width: 390, height: 844 }).kind, 'plain', 'not on a mouse-only window');
});

H.test('Layout_PhoneLandscapeUsesTheSideColumns', () => {
  const l = compute(844, 390);
  H.eq(l.kind, 'columns');
  // Spec: height-bound, scale 0.68 -> 540x390 at x = 152. The 152 px columns cost 0.3 px, so it is a hair under the fit.
  H.near(l.canvas.scale, 0.68, 0.005);
  H.near(l.canvas.w, 540, 1);
  H.near(l.canvas.x, 152, 0.5);
  const c = l.controls;
  H.eq([c.left.visual.w, c.left.visual.h, c.right.visual.w, c.fire.visual.w, c.fire.visual.h, c.pause.visual.w], [64, 96, 64, 128, 96, 48]);
  H.eq(c.right.visual.x - (c.left.visual.x + c.left.visual.w), 8, '8 apart');
  H.eq(c.left.visual.x, 12, '12 from the edge');
  H.eq(390 - (c.left.visual.y + c.left.visual.h), 32, 'bottom edge 32 above the screen bottom');
});

H.test('Layout_ColumnControlsCoverNoneOfTheField', () => {
  for (const l of [compute(844, 390), compute(915, 412), compute(844, 390, { swap: true }), compute(1180, 820)]) {
    for (const v of visuals(l)) H.eq(overlaps(v, l.canvas), false, `${l.width}x${l.height}`);
  }
});

H.test('Layout_NothingWithinTheEdgeGutter', () => {
  for (const l of [compute(844, 390), compute(844, 390, { swap: true }), compute(820, 1180), compute(1180, 820)]) {
    for (const v of visuals(l)) {
      H.eq(v.x >= L().GUTTER && v.x + v.w <= l.width - L().GUTTER, true, `${l.kind} ${l.width}x${l.height}`);
    }
  }
});

H.test('Layout_SafeAreaInsetsPushTheButtonsIn', () => {
  const l = compute(844, 390, { insets: { top: 0, right: 47, bottom: 21, left: 47 } });
  for (const c of Object.values(l.controls)) H.eq(c.visual.y + c.visual.h <= 390 - 21, true, c.action);
  H.eq(l.controls.pause.visual.y >= 12, true);
  H.eq(l.chips.back.x >= 47, true, 'BACK chip clears the left inset');
  H.eq(l.chips.sound.x + l.chips.sound.w <= 844 - 47, true, 'SOUND chip clears the right inset');
});

H.test('Layout_SwapPutsFireOnTheLeft', () => {
  const n = compute(844, 390).controls, s = compute(844, 390, { swap: true }).controls;
  H.eq(n.fire.visual.x > n.left.visual.x, true);
  H.eq(s.fire.visual.x < s.left.visual.x, true);
  H.eq(s.left.visual.x < s.right.visual.x, true, '◀ stays left of ▶');
  H.eq(s.pause.visual.x, n.pause.visual.x, 'PAUSE stays top-right');
});

H.test('Layout_IpadPortraitUsesTheDeck', () => {
  const l = compute(820, 1180);
  H.eq(l.kind, 'deck');
  H.near(l.canvas.w, 820, 1e-9);                  // full width
  H.eq(l.canvas.y + l.canvas.h <= l.deck.y, true, 'canvas above the deck');
  H.eq(l.deck.h, L().DECK_H);
  const c = l.controls;
  H.eq([c.left.visual.w, c.left.visual.h, c.fire.visual.w, c.fire.visual.h, c.pause.visual.w], [112, 112, 200, 112, 56]);
  for (const id of ['left', 'right', 'fire']) H.eq(c[id].visual.y >= l.deck.y, true, id);
});

H.test('Layout_IpadLandscapeUsesTheColumnsWith112pxButtons', () => {
  const l = compute(1180, 820);
  H.eq(l.kind, 'columns');
  H.eq(l.controls.left.visual.h, 112);
  H.eq(l.canvas.scale >= 0.75 * (820 / 570), true, 'shrinks the canvas by at most 25%');
});

H.test('Layout_OddAspectFallsBackToTheOverlay', () => {
  const l = compute(800, 700);
  H.eq(l.kind, 'overlay');
  for (const v of visuals(l)) H.eq(overlaps(v, l.canvas), true, 'over the canvas corners');
});

H.test('Layout_HitZonesSplitTheColumnBetweenLeftAndRight', () => {
  const { left, right, fire } = compute(844, 390).controls;
  H.eq(left.hit.x + left.hit.w, right.hit.x, 'adjacent: a slide crosses straight from one to the other');
  H.eq(left.hit.h > left.visual.h, true, 'taller than the button');
  H.eq(fire.hit.w > fire.visual.w, true, 'the whole column');
});

H.test('Layout_ChipsSitInTheColumnsOrTheCanvasCorners', () => {
  const cols = compute(844, 390);
  H.eq(cols.chips.back.x + cols.chips.back.w <= cols.canvas.x, true, 'BACK in the left column');
  H.eq(cols.chips.sound.x >= cols.canvas.x + cols.canvas.w, true, 'SOUND in the right column');
  const deck = compute(820, 1180);
  H.eq(deck.chips.back.x, deck.canvas.x + 12, 'BACK in the canvas top-left corner');
  H.eq(deck.chips.back.y, deck.canvas.y + 12);
  H.eq([cols.chips.back.w, cols.chips.back.h], [116, 44]);
});

H.test('Layout_ToLogicalRectMapsThroughTheCanvas', () => {
  const l = compute(844, 390);
  const s = l.canvas.scale;
  const r = L().toLogicalRect(l, { x: l.canvas.x + 79 * s, y: l.canvas.y + 57 * s, w: 116, h: 44 });
  H.near(r.x, 79, 1e-9);
  H.near(r.y, 57, 1e-9);
  H.near(r.w, 116 / s, 1e-9);
  H.eq(L().toLogicalRect(l, l.chips.back).x < 0, true, 'a column chip is left of the field');
});

H.test('Layout_WatcherHoldsWhileTheKeyboardIsUp', () => {
  const listeners = {};
  const win = { innerWidth: 844, innerHeight: 390, addEventListener(t, fn) { listeners[t] = fn; } };
  const seen = [];
  const w = new G.LayoutWatcher({ win, doc: null, touchDevice: () => true, onChange: (l) => seen.push(l) });
  H.eq(seen.length, 1);
  w.hold(true);
  win.innerHeight = 174;                          // the soft keyboard takes most of the height
  listeners.resize();
  H.eq(seen.length, 1, 'no change while held');
  win.innerHeight = 390;
  w.hold(false);
  H.eq(seen.length, 1, 'same size after the keyboard: nothing to do');
  win.innerWidth = 915;
  listeners.resize();
  H.eq(seen.length, 2);
});
})();
