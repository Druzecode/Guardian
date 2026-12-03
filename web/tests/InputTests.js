(function () {
'use strict';
// Tests for web/platform/Input.js. The event target is a fake, so these run in node and in the headless page.
const G = (globalThis.Guardian ??= {});
const H = G.harness;

// Minimal event target: addEventListener / removeEventListener / dispatch, with a listener count for leak checks.
function fakeTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type) ?? [];
      listeners.set(type, list.filter((f) => f !== fn));
    },
    dispatch(type, event = {}) {
      const ev = {
        repeat: false,
        ctrlKey: false,
        altKey: false,
        metaKey: false,
        prevented: false,
        preventDefault() { this.prevented = true; },
        ...event,
      };
      for (const fn of listeners.get(type) ?? []) fn(ev);
      return ev;
    },
    count() {
      let n = 0;
      for (const list of listeners.values()) n += list.length;
      return n;
    },
  };
}

const key = (code, extra = {}) => ({ code, key: extra.key ?? '', ...extra });
const keyDown = (t, code, extra) => t.dispatch('keydown', key(code, extra));
const keyUp = (t, code) => t.dispatch('keyup', key(code));

function keyInput(extra = {}) {
  const target = fakeTarget();
  const input = new G.Input({ keyTarget: target, ...extra });
  return { target, input };
}

// --- Keyboard: held state ------------------------------------------------------------------------

H.test('Keyboard_ArrowLeftHeld_SetsLeftUntilReleased', () => {
  const { target, input } = keyInput();
  keyDown(target, 'ArrowLeft');
  H.eq(input.sample(), { left: true, right: false, fire: false });
  H.eq(input.sample().left, true);   // still held on the next step
  keyUp(target, 'ArrowLeft');
  H.eq(input.sample().left, false);
});

H.test('Keyboard_AAndD_MoveTheShipToo', () => {
  const { target, input } = keyInput();
  keyDown(target, 'KeyA');
  H.eq(input.sample().left, true);
  keyUp(target, 'KeyA');
  keyDown(target, 'KeyD');
  H.eq(input.sample().right, true);
});

H.test('Keyboard_BothArrowsHeld_SetsBothAndReleasingOneKeepsTheOther', () => {
  const { target, input } = keyInput();
  keyDown(target, 'ArrowLeft');
  keyDown(target, 'ArrowRight');
  H.eq(input.sample(), { left: true, right: true, fire: false });
  keyUp(target, 'ArrowRight');
  H.eq(input.sample(), { left: true, right: false, fire: false });
});

H.test('Keyboard_SpaceHeld_SetsFire', () => {
  const { target, input } = keyInput();
  keyDown(target, 'Space');
  H.eq(input.sample().fire, true);
  keyUp(target, 'Space');
  H.eq(input.sample().fire, false);
});

H.test('Keyboard_NoKeys_SamplesNone', () => {
  const { input } = keyInput();
  H.eq(input.sample(), { left: false, right: false, fire: false });
});

H.test('Keyboard_KeyUpWithoutDown_IsHarmless', () => {
  const { target, input } = keyInput();
  keyUp(target, 'ArrowLeft');
  H.eq(input.sample().left, false);
});

// --- Keyboard: taps between fixed steps ----------------------------------------------------------

H.test('Tap_SpaceDownAndUpBeforeOneSample_StillFiresOnce', () => {
  const { target, input } = keyInput();
  keyDown(target, 'Space');
  keyUp(target, 'Space');
  H.eq(input.sample().fire, true);    // the tap is not lost between steps
  H.eq(input.sample().fire, false);   // and it is consumed by that step
});

H.test('Tap_ArrowRightWithinOneFrame_IsSeenByTheNextSample', () => {
  const { target, input } = keyInput();
  keyDown(target, 'ArrowRight');
  keyUp(target, 'ArrowRight');
  H.eq(input.sample().right, true);
  H.eq(input.sample().right, false);
});

H.test('Tap_TwoTapsBetweenSamples_SetOneEdge', () => {
  const { target, input } = keyInput();
  keyDown(target, 'Space'); keyUp(target, 'Space');
  keyDown(target, 'Space'); keyUp(target, 'Space');
  H.eq(input.sample().fire, true);
  H.eq(input.sample().fire, false);
});

// --- Keyboard: menu actions (edge presses, read once per frame) ----------------------------------

H.theory('Actions_MappedKeyPressesTheRightAction', [
  ['ArrowUp', 'up'],
  ['ArrowDown', 'down'],
  ['ArrowLeft', 'left'],
  ['ArrowRight', 'right'],
  ['Enter', 'confirm'],
  ['NumpadEnter', 'confirm'],
  ['Escape', 'back'],
  ['KeyP', 'pause'],
  ['F2', 'toggleArt'],
  ['Backspace', 'backspace'],
  ['Space', 'fire'],
], (code, action) => {
  const { target, input } = keyInput();
  keyDown(target, code);
  const a = input.actions();
  H.eq(a[action], true, `${code} -> ${action}`);
  H.eq(input.actions()[action], false, 'consumed by the first read');
});

H.test('Actions_EscapeIsBothBackAndPause', () => {
  const { target, input } = keyInput();
  keyDown(target, 'Escape');
  const a = input.actions();
  H.eq([a.back, a.pause], [true, true]);
});

H.test('Actions_HeldKeyDoesNotRepeatTheEdge', () => {
  const { target, input } = keyInput();
  keyDown(target, 'ArrowDown');
  H.eq(input.actions().down, true);
  keyDown(target, 'ArrowDown', { repeat: true });   // OS auto-repeat while held
  H.eq(input.actions().down, false);
  H.eq(input.sample().left, false);
});

H.test('Actions_UnmappedKeyIsIgnored_ButCountsAsAnyKey', () => {
  const { target, input } = keyInput();
  keyDown(target, 'KeyQ', { key: 'q' });
  const a = input.actions();
  H.eq(a.up || a.down || a.confirm || a.back || a.pause || a.left || a.right || a.fire, false);
  H.eq(a.anyKey, true);   // AnyPressed() is true for any key
});

H.test('Actions_AnyKey_IsAFreshPressNotAutoRepeat', () => {
  const { target, input } = keyInput();
  keyDown(target, 'ArrowLeft');
  H.eq(input.actions().anyKey, true);
  keyDown(target, 'ArrowLeft', { repeat: true });
  H.eq(input.actions().anyKey, false);
});

H.test('Actions_AnyKey_IsSetByAPointerPressInsideARegion', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 50, 60 + 20);       // the confirm region
  H.eq(input.actions().anyKey, true);
});

// --- Keyboard: typed text (name entry) -----------------------------------------------------------

H.test('Typed_PrintableCharactersAccumulateUntilRead', () => {
  const { target, input } = keyInput();
  keyDown(target, 'KeyA', { key: 'a' });
  keyDown(target, 'KeyB', { key: 'B' });
  keyDown(target, 'Space', { key: ' ' });
  H.eq(input.actions().typed, 'aB ');
  H.eq(input.actions().typed, '');
});

H.test('Typed_ChordsAndMultiCharKeysAreNotTyped', () => {
  const { target, input } = keyInput();
  keyDown(target, 'KeyC', { key: 'c', ctrlKey: true });
  keyDown(target, 'ArrowLeft', { key: 'ArrowLeft' });
  H.eq(input.actions().typed, '');
});

// --- Keyboard: browser default suppression -------------------------------------------------------

H.test('PreventDefault_GameKeysAreSuppressed', () => {
  const { target, input } = keyInput();
  const space = keyDown(target, 'Space');
  const arrow = keyDown(target, 'ArrowLeft');
  H.eq([space.prevented, arrow.prevented], [true, true]);
  input.destroy();
});

H.test('PreventDefault_NonGameKeysAreNotSuppressed', () => {
  const { target, input } = keyInput();
  const q = keyDown(target, 'KeyQ', { key: 'q' });
  H.eq(q.prevented, false);
  input.destroy();
});

H.test('PreventDefault_NotSuppressedInsideTextFields', () => {
  // A hidden or visible <input> (name entry) must still receive spaces and backspace.
  const { target, input } = keyInput();
  const ev = keyDown(target, 'Space', { key: ' ', target: { tagName: 'INPUT' } });
  H.eq(ev.prevented, false);
  H.eq(input.actions().fire, true);   // the game still sees it
  input.destroy();
});

// --- Keyboard: focus loss and first-input hook ----------------------------------------------------

H.test('Blur_ClearsHeldKeys', () => {
  const { target, input } = keyInput();
  keyDown(target, 'ArrowLeft');
  keyDown(target, 'Space');
  target.dispatch('blur');
  H.eq(input.sample(), { left: false, right: false, fire: false });
});

H.test('OnFirstInput_FiresOnceOnTheFirstKeyDown', () => {
  let calls = 0;
  const { target, input } = keyInput({ onFirstInput: () => { calls++; } });
  keyUp(target, 'Space');                 // a key up alone is not input
  H.eq(calls, 0);
  keyDown(target, 'Space');
  keyDown(target, 'ArrowLeft');
  keyDown(target, 'ArrowLeft', { repeat: true });
  H.eq(calls, 1);
  input.destroy();
});

H.test('Destroy_RemovesEveryListener', () => {
  const { target, input } = keyInput();
  H.eq(target.count() > 0, true);
  input.destroy();
  H.eq(target.count(), 0);
});

// --- Pointer / touch: regions in logical coordinates ----------------------------------------------

// Canvas offset (10, 60) and 1:1 scale: client (cx, cy) -> logical (cx - 10, cy - 60).
const toLogical = (cx, cy) => ({ x: cx - 10, y: cy - 60 });
const regions = [
  { action: 'left', x: 0, y: 400, w: 200, h: 170 },
  { action: 'right', x: 590, y: 400, w: 200, h: 170 },
  { action: 'fire', x: 300, y: 400, w: 190, h: 170 },
  { action: 'confirm', x: 0, y: 0, w: 100, h: 50 },
];

function pointerInput(extra = {}) {
  const target = fakeTarget();
  const input = new G.Input({ pointer: { target, regions, toLogical, ...extra } });
  return { target, input };
}

const down = (t, id, cx, cy) => t.dispatch('pointerdown', { pointerId: id, clientX: cx, clientY: cy });
const up = (t, id) => t.dispatch('pointerup', { pointerId: id });

H.test('Pointer_PressInsideLeftRegion_HoldsLeftUntilRelease', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 50, 60 + 450);      // logical (50, 450)
  H.eq(input.sample(), { left: true, right: false, fire: false });
  H.eq(input.sample().left, true);
  up(target, 1);
  H.eq(input.sample().left, false);
});

H.test('Pointer_PressInsideFireRegion_SetsFire', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 400, 60 + 480);     // logical (400, 480)
  H.eq(input.sample().fire, true);
});

H.test('Pointer_TapInsideRegionBetweenSamples_IsNotLost', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 650, 60 + 450);     // right
  up(target, 1);
  H.eq(input.sample().right, true);
  H.eq(input.sample().right, false);
});

H.test('Pointer_PressOutsideEveryRegion_DoesNothing', () => {
  const { target, input } = pointerInput();
  const ev = target.dispatch('pointerdown', { pointerId: 1, clientX: 10 + 250, clientY: 60 + 100 });
  H.eq(input.sample(), { left: false, right: false, fire: false });
  H.eq(ev.prevented, false);
});

H.test('Pointer_InsideRegionCallsPreventDefault', () => {
  const { target, input } = pointerInput();
  const ev = target.dispatch('pointerdown', { pointerId: 1, clientX: 10 + 50, clientY: 60 + 450 });
  H.eq(ev.prevented, true);
  input.destroy();
});

H.test('Pointer_TwoFingers_HoldTwoActions_AndReleasingOneKeepsTheOther', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 50, 60 + 450);      // left
  down(target, 2, 10 + 650, 60 + 450);     // right
  H.eq(input.sample(), { left: true, right: true, fire: false });
  up(target, 1);
  H.eq(input.sample(), { left: false, right: true, fire: false });
});

H.test('Pointer_CancelReleasesTheRegion', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 400, 60 + 480);
  target.dispatch('pointercancel', { pointerId: 1 });
  H.eq(input.sample().fire, false);
});

H.test('Pointer_TouchLeavingTheCanvas_RetractsAnUnreadTap', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 400, 60 + 480);     // fire
  target.dispatch('pointerleave', { pointerId: 1, pointerType: 'touch' });
  H.eq(input.sample().fire, false);
});

H.test('Pointer_MouseLeavingTheCanvas_KeepsTheHold', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 400, 60 + 480);
  target.dispatch('pointerleave', { pointerId: 1, pointerType: 'mouse' });
  H.eq(input.sample().fire, true);
});

H.test('Pointer_TapOnMenuRegion_ReadsAsAMenuAction', () => {
  const { target, input } = pointerInput();
  down(target, 1, 10 + 50, 60 + 20);       // the 'confirm' region
  up(target, 1);
  H.eq(input.actions().confirm, true);
  H.eq(input.actions().confirm, false);
});

H.test('Pointer_PlusKeyboard_MergeIntoOneSample', () => {
  const kb = fakeTarget();
  const pt = fakeTarget();
  const input = new G.Input({ keyTarget: kb, pointer: { target: pt, regions, toLogical } });
  keyDown(kb, 'ArrowLeft');
  down(pt, 1, 10 + 650, 60 + 450);         // pointer holds right
  H.eq(input.sample(), { left: true, right: true, fire: false });
  input.destroy();
});

H.test('Pointer_Destroy_RemovesEveryListener', () => {
  const { target, input } = pointerInput();
  H.eq(target.count() > 0, true);
  input.destroy();
  H.eq(target.count(), 0);
});

// --- Shape of the outputs ------------------------------------------------------------------------

H.test('Sample_ReturnsAFrozenInputState', () => {
  const { input } = keyInput();
  const s = input.sample();
  H.eq(Object.isFrozen(s), true);
  H.eq(Object.keys(s).sort(), ['fire', 'left', 'right']);
});

H.test('Actions_ListsEveryActionAndTheTypedText', () => {
  const { input } = keyInput();
  const a = input.actions();
  H.eq(Object.keys(a).sort(), ['anyKey', 'back', 'backspace', 'confirm', 'down', 'fire', 'left', 'pause', 'right', 'toggleArt', 'typed', 'up']);
});
})();
