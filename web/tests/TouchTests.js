(function () {
'use strict';
// Tests for web/src/touch.js: show/hide, hit zones from G.Layout (CSS px), pressed state, drawing, and the path into
// G.Input (held() for the sim, press() latching, the 'pause' action), including slide-between-buttons.
const G = (globalThis.Guardian ??= {});
const H = G.harness;

// The phone-landscape layout (844x390, iPhone 15 class): controls in the side columns.
const phone = (over = {}) => G.Layout.compute({ width: 844, height: 390, touchDevice: true, ...over });

// A canvas double that records fill / fillRect / fillText with the fill colour in force, and paths for arrows.
function recordingCtx() {
  const calls = [];
  const paths = [];
  const ctx = {
    calls, paths,
    fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '', lineWidth: 1, globalAlpha: 1,
    shadowColor: '', shadowBlur: 0,
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, ctx.fillStyle]); },
    fillText(s, x, y) { calls.push(['fillText', String(s), x, y, ctx.fillStyle]); },
    fill() { calls.push(['fill', ctx.fillStyle]); },
    measureText: (s) => ({ width: String(s).length * 8 }),
    beginPath() { paths.push([]); }, moveTo(x, y) { paths.at(-1).push({ x, y }); }, lineTo(x, y) { paths.at(-1).push({ x, y }); },
    closePath() {}, stroke() {}, rect() {}, clip() {}, save() {}, restore() {}, translate() {}, scale() {},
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
const inside = (outer, r) => r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;

// Live controls on the phone layout, attached to an Input through a fake canvas.
function liveControls(layout = phone()) {
  const target = fakeTarget();
  const input = new G.Input({});
  const touch = new G.TouchControls({ coarse: true });
  touch.setLayout(layout);
  touch.attach(target, input);
  touch.setActive(true);
  const at = (id) => centre(layout.controls[id].visual);
  const down = (pointerId, p) => target.dispatch('pointerdown', { pointerId, pointerType: 'touch', clientX: p.x, clientY: p.y, preventDefault() {} });
  const move = (pointerId, p) => target.dispatch('pointermove', { pointerId, pointerType: 'touch', clientX: p.x, clientY: p.y });
  const up = (pointerId) => target.dispatch('pointerup', { pointerId, pointerType: 'touch' });
  return { target, input, touch, layout, at, down, move, up };
}

// --- show / hide ---------------------------------------------------------------------------------------------------

H.theory('Show_TouchDeviceIsACoarsePointerOrASeenTouch', [
  [false, false, false],
  [true, false, true],
  [false, true, true],
  [true, true, true],
], (coarse, touched, expected) => H.eq(new G.TouchControls({ coarse, touched }).touchDevice, expected));

H.test('Show_HiddenOnADesktopMouseUntilATouch', () => {
  const touch = new G.TouchControls({ coarse: false });
  touch.setLayout(phone());
  H.eq(touch.visible, false);
  touch.noteTouch();
  H.eq(touch.visible, true);
});

H.test('Show_TouchFirstDeviceShowsAtOnce', () => {
  const touch = new G.TouchControls({ coarse: true });
  touch.setLayout(phone());
  H.eq(touch.visible, true);
});

H.test('Show_NotWithoutControlsInTheLayout', () => {
  const touch = new G.TouchControls({ coarse: true });
  touch.setLayout(G.Layout.compute({ width: 390, height: 844, touchDevice: true }));   // rotate prompt
  H.eq(touch.visible, false);
});

H.test('Show_AHardwareKeyHidesUntilTheNextTouch', () => {
  const touch = new G.TouchControls({ coarse: true });
  touch.setLayout(phone());
  touch.noteKey();
  H.eq(touch.visible, false);
  H.eq(touch.touchDevice, true, 'still a touch device: the layout keeps its columns');
  touch.noteTouch();
  H.eq(touch.visible, true);
});

H.test('Show_AttachRecordsOnlyTouchPointerDowns', () => {
  const target = fakeTarget();
  const touch = new G.TouchControls({ coarse: false });
  touch.setLayout(phone());
  touch.attach(target);
  target.dispatch('pointerdown', { pointerType: 'mouse', clientX: 1, clientY: 1 });
  H.eq(touch.visible, false);
  target.dispatch('pointerdown', { pointerType: 'touch', clientX: 1, clientY: 1 });
  H.eq(touch.visible, true);
});

H.test('Show_DetachRemovesTheListenersAndTheInputSource', () => {
  const target = fakeTarget();
  const input = new G.Input({});
  const touch = new G.TouchControls({ coarse: false });
  const detach = touch.attach(target, input);
  H.eq(input.sources.includes(touch), true);
  detach();
  H.eq(target.count(), 0);
  H.eq(input.sources.includes(touch), false);
});

H.test('Show_DetectsACoarsePointerThroughMatchMedia', () => {
  H.eq(G.detectCoarsePointer((q) => ({ matches: q === '(pointer: coarse)' })), true);
  H.eq(G.detectCoarsePointer((q) => ({ matches: false })), false);
  H.eq(G.detectCoarsePointer(() => { throw new Error('no media'); }), false);
  H.eq(G.detectCoarsePointer(undefined), false);   // node: no matchMedia at all
});

// --- hit zones ----------------------------------------------------------------------------------------------------

H.test('Zones_OnlyWhileShownAndActive', () => {
  const { touch, at, down, input } = liveControls();
  touch.setActive(false);
  down(1, at('fire'));
  H.eq(input.sample().fire, false, 'not active (menus)');
  const hidden = new G.TouchControls({ coarse: false });
  hidden.setLayout(phone());
  hidden.setActive(true);
  H.eq(hidden.enabled, false, 'hidden on a mouse-only desktop');
});

H.theory('Zones_EachButtonHitsItsOwnCentre', [['left'], ['right'], ['fire'], ['pause']], (id) => {
  const layout = phone();
  const touch = new G.TouchControls({ coarse: true });
  touch.setLayout(layout);
  const c = centre(layout.controls[id].visual);
  H.eq(touch.zoneAt(c.x, c.y).action, id);
});

H.test('Zones_AreAtLeastTheDrawnButtons', () => {
  for (const layout of [phone(), phone({ swap: true }), G.Layout.compute({ width: 820, height: 1180, touchDevice: true })]) {
    for (const c of Object.values(layout.controls)) H.eq(inside(c.hit, c.visual), true, `${layout.kind} ${c.action}`);
  }
});

H.test('Zones_MissOutsideEveryButton', () => {
  const layout = phone();
  const touch = new G.TouchControls({ coarse: true });
  touch.setLayout(layout);
  const field = centre(layout.canvas);
  H.eq(touch.zoneAt(field.x, field.y), null, 'the middle of the field');
  H.eq(touch.zoneAt(layout.canvas.x + 10, layout.canvas.y + layout.canvas.h - 10), null, 'the field next to the column');
});

H.test('Zones_TheLeftAndRightZonesDoNotOverlap', () => {
  const { left, right } = phone().controls;
  H.eq(left.hit.x + left.hit.w <= right.hit.x, true);
  H.eq(left.visual.x + left.visual.w <= right.visual.x, true);
});

// --- pressed state and drawing --------------------------------------------------------------------------------

// The background fill of each button, in draw order (left, right, fire, pause). The glyphs are filled in solid
// hex colours, the backgrounds in rgba(), so they are told apart by that.
function buttonFills(touch) {
  const ctx = recordingCtx();
  touch.draw(ctx);
  return ctx.calls.filter((c) => c[0] === 'fill' && c[1].startsWith('rgba(')).map((c) => c[1]);
}

H.test('Pressed_AHeldButtonIsBrighter', () => {
  const { touch, at, down } = liveControls();
  const idle = buttonFills(touch);
  down(1, at('fire'));
  const held = buttonFills(touch);
  H.eq(held[2] !== idle[2], true, 'FIRE (third in draw order) changes');
  H.eq(held[2].includes('0.47'), true, 'pressed fill: teal 47%');
});

H.test('Pressed_OnlyTheHeldButtonChanges', () => {
  const { touch, at, down } = liveControls();
  const idle = buttonFills(touch);
  down(1, at('fire'));
  const held = buttonFills(touch);
  H.eq(held[0], idle[0], 'left unchanged');
  H.eq(held[1], idle[1], 'right unchanged');
});

H.test('Draw_DoesNothingWhileHiddenOrInactive', () => {
  const hidden = new G.TouchControls({ coarse: false });
  hidden.setLayout(phone());
  hidden.setActive(true);
  const inactive = new G.TouchControls({ coarse: true });
  inactive.setLayout(phone());
  for (const touch of [hidden, inactive]) {
    const ctx = recordingCtx();
    touch.draw(ctx);
    H.eq(ctx.calls, []);
  }
});

H.test('Draw_LabelsTheFireButtonAndDrawsEveryButton', () => {
  const { touch } = liveControls();
  const ctx = recordingCtx();
  touch.draw(ctx);
  H.eq(ctx.calls.some((c) => c[0] === 'fillText' && c[1] === 'FIRE'), true);
  H.eq(ctx.calls.filter((c) => c[0] === 'fill').length >= 4, true);
});

H.test('Draw_ArrowsPointTheWayTheShipMoves', () => {
  // Regression: the LEFT button drew a right-pointing triangle and vice versa (found in the P3f touch screenshot).
  for (const swap of [false, true]) {
    const { touch, layout } = liveControls(phone({ swap }));
    const ctx = recordingCtx();
    touch.draw(ctx);
    const arrows = ctx.paths.filter((t) => t.length === 3);      // the two arrow triangles (tip first)
    H.eq(arrows.length, 2);
    const tipSide = (t) => Math.sign(t[0].x - t[1].x);           // -1: tip on the left, +1: tip on the right
    const byButton = (id) => { const c = centre(layout.controls[id].visual); return arrows.find((t) => Math.abs(t[0].x - c.x) < 20); };
    H.eq(tipSide(byButton('left')), -1, 'left arrow points left');
    H.eq(tipSide(byButton('right')), 1, 'right arrow points right');
  }
});

H.test('Draw_DisabledButtonsAreDimmed', () => {
  const { touch } = liveControls();
  const ctx = recordingCtx();
  touch.setDisabled(true);
  touch.draw(ctx);
  const fire = ctx.calls.find((c) => c[0] === 'fillText' && c[1] === 'FIRE');
  H.eq(fire[4], 'rgba(232,244,255,0.35)');
});

H.test('Draw_TutorialGlowsAndLabelsEveryControl', () => {
  const { touch } = liveControls();
  touch.setTutorial(true);
  const ctx = recordingCtx();
  touch.draw(ctx);
  const text = ctx.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
  for (const s of ['HOLD TO MOVE', 'SLIDE TO SWITCH', 'HOLD TO FIRE', 'PAUSE']) H.eq(text.includes(s), true, s);
});

// --- into the input -----------------------------------------------------------------------------------------------

H.test('Input_FireButtonHoldsFireOnlyWhenActive', () => {
  const { touch, input, at, down, up } = liveControls();
  touch.setActive(false);
  down(1, at('fire'));
  H.eq(input.sample().fire, false);
  up(1);
  touch.setActive(true);
  down(2, at('fire'));
  H.eq(input.sample().fire, true);
  H.eq(input.sample().fire, true, 'held, not just latched');
  up(2);
  H.eq(input.sample().fire, false);
});

H.test('Input_AQuickTapStillReachesTheSim', () => {
  const { input, at, down, up } = liveControls();
  down(1, at('left'));
  up(1);
  H.eq(input.sample().left, true, 'latched until the next sample');
  H.eq(input.sample().left, false);
});

H.test('Input_PauseButtonReadsAsAPauseAction', () => {
  const { input, at, down } = liveControls();
  down(1, at('pause'));
  H.eq(input.actions().pause, true);
  H.eq(input.sample().left || input.sample().right || input.sample().fire, false);
});

H.test('Input_DirectionAndFireTogether', () => {
  const { input, at, down } = liveControls();
  down(1, at('left'));
  down(2, at('fire'));
  const s = input.sample();
  H.eq([s.left, s.right, s.fire], [true, false, true]);
});

H.test('Input_SlidingFromLeftOntoRightSwitchesWithoutLifting', () => {
  const { input, at, down, move } = liveControls();
  down(1, at('left'));
  input.sample();
  move(1, at('right'));
  const s = input.sample();
  H.eq([s.left, s.right], [false, true]);
});

H.test('Input_SlidingOutOfEveryZoneReleases', () => {
  const { input, layout, at, down, move } = liveControls();
  down(1, at('left'));
  input.sample();
  move(1, centre(layout.canvas));
  H.eq(input.sample().left, false);
});

H.test('Input_PauseDoesNotSlide', () => {
  const { input, at, down, move } = liveControls();
  down(1, at('pause'));
  input.actions();
  move(1, at('fire'));
  H.eq(input.sample().fire, false);
});

H.test('Input_DeactivatingReleasesEverything', () => {
  const { touch, input, at, down } = liveControls();
  down(1, at('right'));
  input.sample();
  touch.setActive(false);
  touch.setActive(true);
  H.eq(input.sample().right, false);
});

H.test('Input_TutorialTakesNoPresses', () => {
  const { touch, input, target, at } = liveControls();
  touch.setTutorial(true);
  const e = { pointerId: 1, pointerType: 'touch', clientX: at('fire').x, clientY: at('fire').y, preventDefault() {} };
  target.dispatch('pointerdown', e);
  H.eq(input.sample().fire, false);
  H.eq(e.guardianTouchControl, undefined, 'the tap goes on to the menu (it dismisses the overlay)');
});

H.test('Input_PressesAreMarkedSoTheMenuIgnoresThem', () => {
  const { target, at } = liveControls();
  const e = { pointerId: 1, pointerType: 'touch', clientX: at('left').x, clientY: at('left').y, preventDefault() {} };
  target.dispatch('pointerdown', e);
  H.eq(e.guardianTouchControl, true);
});

// --- title chips and rotate prompt --------------------------------------------------------------------------------

H.test('Chip_DrawsItsLabelLitWhenOn', () => {
  const ctx = recordingCtx();
  G.drawTouchChip(ctx, { x: 0, y: 0, w: 116, h: 44 }, 'SOUND ON', { on: true });
  H.eq(ctx.calls.find((c) => c[0] === 'fillText')[4], '#4FE8E0');
});

H.test('Rotate_ShowsThePausedChipOnlyWhenAGameIsRunning', () => {
  const draw = (paused) => {
    const ctx = Object.assign(recordingCtx(), {
      createLinearGradient: () => ({ addColorStop() {} }), rotate() {},
    });
    G.drawRotatePrompt(ctx, 390, 844, { paused });
    return ctx.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
  };
  H.eq(draw(false).includes('ROTATE TO LANDSCAPE'), true);
  H.eq(draw(false).includes('GAME PAUSED'), false);
  H.eq(draw(true).includes('GAME PAUSED'), true);
});
})();
