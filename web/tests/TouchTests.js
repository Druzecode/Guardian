(function () {
'use strict';
// Tests for web/src/touch.js: region mapping, show/hide, pressed state, and the path into Input's pointer source.
const G = (globalThis.Guardian ??= {});
const H = G.harness;

// A canvas double that records fillRect with the fill colour in force at the time.
function recordingCtx() {
  const calls = [];
  const ctx = {
    calls,
    fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '', lineWidth: 1,
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, ctx.fillStyle]); },
    fillText(s) { calls.push(['fillText', String(s)]); },
    measureText: (s) => ({ width: String(s).length * 8 }),
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() { calls.push(['fill']); },
    stroke() {}, rect() {}, save() {}, restore() {},
  };
  return ctx;
}

// Minimal event target (addEventListener / removeEventListener / dispatch).
function fakeTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) ?? []), fn]); },
    removeEventListener(type, fn) { listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn)); },
    dispatch(type, event) { for (const fn of listeners.get(type) ?? []) fn(event); },
    count() { let n = 0; for (const l of listeners.values()) n += l.length; return n; },
  };
}

const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

// --- show / hide ---------------------------------------------------------------------------------------------------

H.theory('Show_OnlyForTouchFirstOrAfterATouch', [
  [false, false, false],
  [true, false, true],
  [false, true, true],
  [true, true, true],
], (coarse, touched, expected) => H.eq(G.touchShouldShow({ coarse, touched }), expected));

H.test('Show_HiddenOnADesktopMouseUntilATouch', () => {
  const touch = new G.TouchControls({ coarse: false });
  H.eq(touch.visible, false);
  touch.noteTouch();
  H.eq(touch.visible, true);
});

H.test('Show_TouchFirstDeviceShowsAtOnce', () => {
  H.eq(new G.TouchControls({ coarse: true }).visible, true);
});

H.test('Show_AttachRecordsOnlyTouchPointerDowns', () => {
  const target = fakeTarget();
  const touch = new G.TouchControls({ coarse: false });
  touch.attach(target);
  target.dispatch('pointerdown', { pointerType: 'mouse' });
  H.eq(touch.visible, false);
  target.dispatch('pointerdown', { pointerType: 'touch' });
  H.eq(touch.visible, true);
});

H.test('Show_DetachRemovesTheListener', () => {
  const target = fakeTarget();
  const touch = new G.TouchControls({ coarse: false });
  const detach = touch.attach(target);
  detach();
  H.eq(target.count(), 0);
});

H.test('Show_DetectsACoarsePointerThroughMatchMedia', () => {
  H.eq(G.detectCoarsePointer((q) => ({ matches: q === '(pointer: coarse)' })), true);
  H.eq(G.detectCoarsePointer((q) => ({ matches: false })), false);
  H.eq(G.detectCoarsePointer(() => { throw new Error('no media'); }), false);
  H.eq(G.detectCoarsePointer(undefined), false);   // node: no matchMedia at all
});

// --- regions and hit testing ------------------------------------------------------------------------------------

H.test('Regions_AreEmptyUnlessShownAndActive', () => {
  const touch = new G.TouchControls({ coarse: true });
  H.eq(touch.regions(), []);                  // not active (menus)
  touch.setActive(true);
  H.eq(touch.regions().length, 4);
  touch.setActive(false);
  H.eq(touch.regions(), []);
  const hidden = new G.TouchControls({ coarse: false });
  hidden.setActive(true);
  H.eq(hidden.regions(), []);                 // hidden on a mouse-only desktop
});

H.theory('Regions_EachButtonHitsItsOwnCentre', [
  ['left', 'left'],
  ['right', 'right'],
  ['fire', 'fire'],
  ['pause', 'pause'],
], (id, action) => {
  const touch = new G.TouchControls({ coarse: true });
  touch.setActive(true);
  const region = G.TouchRegions.find((r) => r.id === id);
  const c = centre(region);
  H.eq(touch.hitTest(c.x, c.y).action, action);
});

H.test('Regions_MissOutsideEveryButton', () => {
  const touch = new G.TouchControls({ coarse: true });
  touch.setActive(true);
  H.eq(touch.hitTest(400, 200), null);        // the middle of the field
  H.eq(touch.hitTest(300, 500), null);        // the gap between right and fire
  H.eq(touch.hitTest(0, 0), null);
});

H.test('Regions_AreInLogicalCoordinatesAndOnTheField', () => {
  for (const r of G.TouchRegions) {
    H.eq(r.x >= 0 && r.y >= 0 && r.x + r.w <= G.GameConfig.screenWidth && r.y + r.h <= G.GameConfig.screenHeight, true, r.id);
  }
});

H.test('Regions_TheLeftAndRightButtonsDoNotOverlap', () => {
  const left = G.TouchRegions.find((r) => r.id === 'left');
  const right = G.TouchRegions.find((r) => r.id === 'right');
  H.eq(left.x + left.w <= right.x, true);
});

// --- pressed state ---------------------------------------------------------------------------------------------

H.test('Pressed_AFilledButtonIsBrighter', () => {
  const touch = new G.TouchControls({ coarse: true });
  touch.setActive(true);
  const fireFill = (pressed) => {
    const ctx = recordingCtx();
    touch.draw(ctx, new G.Ui(ctx), new Set(pressed));
    return ctx.calls.find((c) => c[0] === 'fillRect' && c[1] === 590)[5];
  };
  H.eq(fireFill([]) !== fireFill(['fire']), true);
  H.eq(fireFill(['fire']).includes('0.45'), true);
});

H.test('Pressed_OnlyTheHeldButtonChanges', () => {
  const touch = new G.TouchControls({ coarse: true });
  touch.setActive(true);
  const leftFill = (pressed) => {
    const ctx = recordingCtx();
    touch.draw(ctx, new G.Ui(ctx), new Set(pressed));
    return ctx.calls.find((c) => c[0] === 'fillRect' && c[1] === 20)[5];
  };
  H.eq(leftFill(['fire']), leftFill([]));
});

H.test('Draw_DoesNothingWhileHiddenOrInactive', () => {
  for (const touch of [new G.TouchControls({ coarse: false }), Object.assign(new G.TouchControls({ coarse: true }), { active: false })]) {
    const ctx = recordingCtx();
    touch.draw(ctx, new G.Ui(ctx));
    H.eq(ctx.calls, []);
  }
});

H.test('Draw_LabelsTheFireButtonAndDrawsEveryButton', () => {
  const touch = new G.TouchControls({ coarse: true });
  touch.setActive(true);
  const ctx = recordingCtx();
  touch.draw(ctx, new G.Ui(ctx));
  H.eq(ctx.calls.some((c) => c[0] === 'fillText' && c[1] === 'FIRE'), true);
  H.eq(ctx.calls.filter((c) => c[0] === 'fillRect' && c[5] !== undefined).length >= 4, true);
});

H.test('Draw_ArrowsPointTheWayTheShipMoves', () => {
  // Regression: the LEFT button drew a right-pointing triangle and vice versa (found in the P3f touch screenshot).
  const touch = new G.TouchControls({ coarse: true });
  touch.setActive(true);
  const ctx = recordingCtx();
  const tris = [];
  Object.assign(ctx, {
    beginPath() { tris.push([]); },
    moveTo(x, y) { tris.at(-1).push({ x, y }); },
    lineTo(x, y) { tris.at(-1).push({ x, y }); },
  });
  touch.draw(ctx, new G.Ui(ctx));
  const arrows = tris.filter((t) => t.length === 3);           // the two arrow triangles (tip first)
  H.eq(arrows.length, 2);
  const tipSide = (t) => Math.sign(t[0].x - t[1].x);           // -1: tip on the left, +1: tip on the right
  const centreX = (id) => { const r = G.TouchRegions.find((g) => g.id === id); return r.x + r.w / 2; };
  const byButton = (id) => arrows.find((t) => Math.abs(t[0].x - centreX(id)) < 20);
  H.eq(tipSide(byButton('left')), -1, 'left arrow points left');
  H.eq(tipSide(byButton('right')), 1, 'right arrow points right');
});

// --- into the input source ---------------------------------------------------------------------------------------

H.test('Input_FireButtonHoldsFireOnlyWhenActive', () => {
  const target = fakeTarget();
  const touch = new G.TouchControls({ coarse: true });
  const input = new G.Input({ pointer: { target, regions: [], toLogical: (x, y) => ({ x, y }) } });
  const fire = centre(G.TouchRegions.find((r) => r.id === 'fire'));

  input.setPointerRegions(touch.regions());            // not active yet: no regions
  target.dispatch('pointerdown', { pointerId: 1, clientX: fire.x, clientY: fire.y, preventDefault() {} });
  H.eq(input.sample().fire, false);
  target.dispatch('pointerup', { pointerId: 1 });

  touch.setActive(true);
  input.setPointerRegions(touch.regions());
  target.dispatch('pointerdown', { pointerId: 2, clientX: fire.x, clientY: fire.y, preventDefault() {} });
  H.eq(input.sample().fire, true);
  input.destroy();
});

H.test('Input_PauseButtonReadsAsAPauseAction', () => {
  const target = fakeTarget();
  const touch = new G.TouchControls({ coarse: true });
  touch.setActive(true);
  const input = new G.Input({ pointer: { target, regions: touch.regions(), toLogical: (x, y) => ({ x, y }) } });
  const pause = centre(G.TouchRegions.find((r) => r.id === 'pause'));
  target.dispatch('pointerdown', { pointerId: 1, clientX: pause.x, clientY: pause.y, preventDefault() {} });
  H.eq(input.actions().pause, true);
  input.destroy();
});

H.test('Input_SetPointerRegionsToEmptyStopsTheButtons', () => {
  const target = fakeTarget();
  const touch = new G.TouchControls({ coarse: true });
  touch.setActive(true);
  const input = new G.Input({ pointer: { target, regions: touch.regions(), toLogical: (x, y) => ({ x, y }) } });
  input.setPointerRegions([]);
  const left = centre(G.TouchRegions.find((r) => r.id === 'left'));
  target.dispatch('pointerdown', { pointerId: 1, clientX: left.x, clientY: left.y, preventDefault() {} });
  H.eq(input.sample().left, false);
  input.destroy();
});
})();
