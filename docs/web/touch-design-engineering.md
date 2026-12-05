# Touchscreen support: engineering input for the design

Tracks GitHub issue #22 ("Add touchscreen support"). Design input only; nothing here is built yet.

**Scope:** web build only (`web/`). The .NET port and the original C++ game are out of scope: no changes there. The designer owns the UX; this covers what the code does today, the device constraints, and the feasibility of each option. Browser-behaviour facts marked **(verify)** come from general knowledge, not from a device test or current docs.

## 1. Current state

**Built (web-port, merged in b410c39):**
- **`src/touch.js` (`G.TouchControls`):** four fixed buttons in logical 790×570 coordinates: ◀ (20,452,120×96), ▶ (150,452,120×96), FIRE (590,452,180×96), PAUSE (738,66,44×44, below the HUD band). They're visible on a coarse pointer (`matchMedia('(pointer: coarse)')`), after the first `pointerType === 'touch'`, or with `?touch`. They're active only while the game is live.
- **Touch input (`src/touch.js`):** the pointer source that used to live in `platform/Input.js` is gone. Touch input now lives in `src/touch.js`. A press inside a region holds that region's action until `pointerup`/`pointercancel`, per `pointerId`, so ◀ and FIRE work with two fingers at once. A tap is latched so that it can't fall between sim steps. Actions feed the same `InputState {left, right, fire}` as the keyboard.
- **Menus:** `stack.tap(x, y)` runs the top screen's hit regions. That covers the title rows, the pause rows, the game-over buttons, and "tap anywhere to return" on High scores, How to play and About. The letterbox mapping (`toLogical`) is shared with touch input.
- **Page:** `canvas { touch-action: none }`, and the viewport meta is `width=device-width, initial-scale=1`.
- **Tests:** unit tests for regions, multi-touch holds, retract on cancel and arrow direction. The e2e drives real CDP touch events (◀ moves the ship, PAUSE pauses) and checks that `prefers-reduced-motion` is honoured.

**Gaps:**
| Gap | Detail |
|---|---|
| Name entry | No soft keyboard: phones only show one for a focused text field. `NameEntryScreen` has no hit regions, so there's no way to confirm or go back by touch. |
| Orientation | Nothing handles portrait (see §2 and §4). |
| Fullscreen | Not requested anywhere; the browser chrome eats vertical space. |
| Safe areas | No `viewport-fit=cover`, no `env(safe-area-inset-*)`; the touch buttons could sit under a notch or home indicator. |
| Finger slide | `PointerSource` ignores `pointermove`: sliding from ◀ to ▶ keeps ◀ held until lift. |
| Hover-less menus | Taps select and activate at once (fine). But the screens still show keyboard hints ("UP / DOWN SELECT", "ESC BACK", "ENTER CONFIRM"). |
| How to play / About text | Keyboard-only controls table. About's "Enter opens the repo" has no tap equivalent (a tap returns). |
| Audio unlock | Unlock runs on `pointerdown`/`keydown`. On iOS, `touchend`/`click` is the reliable activation gesture **(verify)**, so a touch-only player may get no sound until a later tap. |
| Page chrome | No `user-select: none`, `-webkit-touch-callout: none` or `-webkit-tap-highlight-color`. A long press on the letterbox bars may select or call out. |

## 2. Device constraints

**Scale** at the 790×570 letterbox (CSS px per logical px; HUD text is 12–14 logical px):

| Device (CSS px) | Portrait scale → canvas | Landscape scale → canvas | Notes |
|---|---|---|---|
| iPhone 14/15, 390×844 | 0.49 → 390×281 | 0.68 → 540×390 | Landscape Safari with toolbars is roughly 390×750 visible, scale ≈ 0.6 **(verify)** |
| Pixel / Galaxy, 412×915 | 0.52 → 412×297 | 0.72 → 571×412 | |
| iPad Air, 820×1180 | 1.04 → 820×592 | 1.44 → 1137×820 | Plays well either way |

What this means:
- **Phone portrait is not playable as-is.** At scale 0.5, the 12 px HUD text is 6 CSS px, the ship is 37 px wide, and the playfield is a 281 px strip with 560 px of empty space under it.
- **Phone landscape works** at 0.6–0.7: text is about 8–9 px (small but legible), and the side bars are about 150 px each.
- **Touch targets:** a 44 pt minimum target needs 44 / scale logical px, about **65–75 logical px on phones**. Today the ◀/▶/FIRE buttons are about 96 logical tall (fine), but PAUSE at 44 logical is about **27–30 CSS px, too small**. Targets should be sized in CSS px and converted using the live scale, not fixed in logical px.

**Safe areas:** landscape iPhones have a notch or Dynamic Island on one side (about 47 px) and a home indicator at the bottom (about 21 px) **(verify)**. Without `viewport-fit=cover` Safari pads the page itself. With it, we must keep controls clear of `env(safe-area-inset-*)`. The letterbox side bars (about 150 px) are wide enough to hold the insets.

**iOS Safari quirks:**
- **Viewport height:** `100vh` includes the hidden toolbar. We size the canvas from `innerWidth`/`innerHeight`, which is right, but we should also listen to `visualViewport` resize, because the toolbar collapses and expands.
- **Zoom:** double-tap zoom and pinch are blocked on the canvas by `touch-action: none`. iOS ignores `user-scalable=no` **(verify)**.
- **Edge swipe:** Safari's back/forward swipe starts at the screen edge, so controls should stay about 20 px in from the left and right edges.
- **Long press:** a long press triggers a callout or text selection unless CSS turns those off.

**Fullscreen:** the Fullscreen API works on Android Chrome and iPadOS Safari (webkit prefix), but **not for page elements on iPhone Safari** (video only) **(verify)**. On iPhone, the way to drop the browser chrome is an installed PWA (`"display": "fullscreen"`/`"standalone"` in a manifest; an optional extra in P4).

**Orientation lock:** `screen.orientation.lock('landscape')` works on Android Chrome only while in fullscreen, and is **not supported on iOS Safari** **(verify)**. A manifest `"orientation": "landscape"` applies to installed PWAs; Android honours it, iOS may not **(verify)**. So **we cannot force landscape on iPhone**; we can only ask the player to rotate.

**Multi-touch:** Pointer Events give each finger its own `pointerId`. The current source already supports holding a direction and FIRE at the same time. Avoid three-finger and edge gestures, which the OS takes.

## 3. Control-scheme options (for the designer)

The sim only reads `InputState {left, right, fire}` per 15.625 ms step. Each option below is a pointer source that produces those three booleans, so nothing in `GameSimulation` changes. Ship speed depends on the collision mode:
- **Precise (default):** 5 px per tick (320 px/s), accelerating to 2× after a 350 ms hold.
- **Original:** 15 px every 46.875 ms.

| Option | How it maps to InputState | Feasibility / effort | Fidelity notes |
|---|---|---|---|
| **(a) Fixed buttons** (built) | Region held → left/right/fire | Done. Remaining: size targets in CSS px, honour safe areas, follow `pointermove` so a slide between ◀ and ▶ switches. **S** | Exact keyboard equivalence. Thumbs cover the ship near the screen edges (the buttons are semi-transparent). |
| **(b) Drag/slide to steer** in the bottom half, plus a FIRE button or auto-fire | The finger's logical x is a target; hold left/right while the ship centre is more than a dead band away, release inside it. FIRE: a button (as now) or auto-fire (hold `fire` while steering) | New `SteerSource` with `held()` reading the target and a `shipCenterX()` callback from the gameplay screen. **M** (about 120 lines plus tests) | The ship can't jump: it moves at sim speed. **Dead band ≥ the largest step** (10 px with 2× acceleration in Precise, 15 px in Original), or it oscillates. Acceleration kicks in on long drags, which feels good. Auto-fire is a balance change: fire is gated by the 312.5 ms cooldown and the 406.25 ms repeat, so it's 2–3 shots/s and accuracy drops. Make it a setting, off by default. |
| **(c) Tap-to-move-to-x** | Same dead-band steering as (b), but the target is set by a tap and kept after lift | Shares the code with (b). **S** on top of (b) | Commits the player to a target; it can't stop early without another tap. Weak for dodging. Better as a secondary mode than the default. |
| **(d) Tilt/gyro** | `deviceorientation` gamma beyond a dead zone → left/right; FIRE is a button (anywhere on screen) | **M**. iOS 13+ needs `DeviceOrientationEvent.requestPermission()` from a user gesture and shows a system prompt. HTTPS only (not file://). Needs calibration and a "hold neutral" step. | Binary left/right loses nothing, since the sim is binary anyway. Motion sickness and accessibility concerns mean it should be optional. Hard to test without a device. |

**Recommendation:** (a) hardened as the default (CSS-px sizing, safe areas, slide-between-buttons), with (b) as the main candidate for a "modern" scheme the designer can evaluate. Both feed the same `InputState`, so a settings toggle can switch them. Skip (c) as a default and (d) entirely for v1.

## 4. Portrait strategy

| Option | What it takes | Pros / cons |
|---|---|---|
| **Rotate prompt** | A full-screen "rotate to landscape" overlay while `(orientation: portrait)` matches on a coarse pointer. It pauses the game (push PauseScreen) and draws before the stack. **S** | Simplest. Matches the 790×570 design. iPhone can't lock orientation, so this is the only enforcement. |
| **Letterboxed portrait, controls below** | Keep the 790×570 canvas at the top (scale about 0.5), and use the about 560 px below for big ◀ ▶ FIRE pads drawn in CSS px. Needs a second layout rect for the controls. **M** | Thumbs never cover the field. But the game is tiny (text about 6–7 px), so it fails legibility. |
| **Re-laid-out HUD** | Move the HUD out of the canvas into the spare area (larger text), keep the field at the top. **L**: HUD, banner and overlays all assume the 60 px band. | Best portrait experience, but a real second layout for every screen. |

**Recommendation:** rotate prompt for phones (portrait on iPad already scales to 1.04 and can stay). Revisit the controls-below layout only if the user wants portrait play.

## 5. Name entry, menus and text on touch (small items for the design)
- **Name entry:** add a visually hidden `<input>` focused inside the same tap that opens the screen (iOS only shows the keyboard when `focus()` runs synchronously in the gesture; `stack.tap` is synchronous, so this works). Add OK and BACK tap targets. The keyboard covers about half the screen and fires `visualViewport` resize, so the canvas must not jump. The simplest alternative is to skip name entry on touch and use the last pilot, editable later.
- **Hints:** a `touch` flag on `app` swaps keyboard hints ("ENTER CONFIRM" → "TAP TO SELECT", "ANY KEY" → "TAP"), and gives How to play a touch controls row.
- **About:** a tap target on the URL to open the repo; a tap elsewhere returns.

## 6. Testing approach

**Automated (headless Edge via CDP, already in the e2e harness):**
- `Emulation.setDeviceMetricsOverride` (390×844 at DPR 3, mobile: true) and its landscape equivalent, plus `Emulation.setTouchEmulationEnabled` and `Emulation.setEmulatedMedia` (pointer: coarse, prefers-reduced-motion).
- Real `Input.dispatchTouchEvent` with 1–2 touch points: hold plus fire, slide between buttons, cancel. Screenshots per orientation.
- Assertions on scale, region sizes in CSS px, and that no region intersects the safe-area insets (pass insets via CSS env emulation or a test hook).
- Unit tests for a `SteerSource` dead band (no oscillation at 2×, stops within one step).

**Needs a real device** (iPhone with Safari, one Android with Chrome, one iPad):
- audio unlock on touch
- safe areas and notch, toolbar collapse, edge-swipe conflicts
- soft keyboard behaviour
- fullscreen and PWA install, orientation behaviour
- tilt permission (if (d) is pursued)
- the feel of each control scheme (latency, thumb reach)

Every **(verify)** item above should be ticked off on those devices before the design is final.
