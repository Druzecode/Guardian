# Touchscreen support: UX design

**Status (2026-12-05): built and live on GitHub Pages.** Decisions are in §8. Where numbers differ from the code, the code wins: the logical canvas is 790×570 (`web/src/layout.js`), not the 820×592 in §2.

Tracks GitHub issue #22. **Scope: the web version (`web/`) only.** Nothing changes in the .NET build (`Guardian.Game`) or the legacy C++ build (`Original/`). It was written as a design for review and is now built (see the status line above). Engineering input: [`touch-design-engineering.md`](touch-design-engineering.md). Visual tokens come from [`../ui-spec.md`](../ui-spec.md) §0 and [`../art-direction.md`](../art-direction.md). Mockups are in [`touch-mockups/`](touch-mockups/).

Sizes are in **CSS px** unless they say "logical" (the 790×570 canvas). Controls are drawn and hit-tested in CSS px and converted with the live canvas scale, so they keep the same physical size on every device.

## 1. Control scheme

**Default: fixed buttons, moved out of the playfield into the letterbox columns.** Engineering option (a), hardened:

- ◀ and ▶ sit side by side for the left thumb, FIRE for the right thumb, and PAUSE in the top-right corner (`01_phone_landscape_gameplay.png`).
- **Slide-aware:** sliding a thumb from ◀ onto ▶ switches direction without lifting (follow `pointermove`). Lifting, or sliding out of the zone, releases.
- **Hit zones are bigger than the drawn buttons.** The lower part of the left column, split in half, is ◀ | ▶. The lower part of the right column is FIRE. A thumb that lands a little off still works.
- **Multi-touch as today:** hold a direction and FIRE at the same time.

Why this default:
- **It is exactly the keyboard.** The same `InputState`, so no balance change, and Precise mode's 2× hold acceleration still works.
- **It is discoverable at a glance.**
- **On phones the controls cover none of the playfield.** In landscape, a 2.16:1 phone already has 152 px of black bar on each side.

**Not in v1 (user decision): drag to steer** (option (b)). It stays a candidate for later, with these notes kept:
- It would be a setting, off by default. Drag in the left column, or on the bottom strip of the canvas (the cargo ship), and the ship heads for the finger's x.
- The dead band must be at least the largest step: 10 logical px in Precise, 15 in Original.
- FIRE stays a button. Never auto-fire: it changes the balance and the accuracy stat.

Not proposed: tap-to-move (it commits you to a target, which is bad for dodging) and tilt (permission prompt, motion sickness, hard to test).

**Hybrid devices:** a hardware key press hides the touch controls until the next touch, for example an iPad with a keyboard.

## 2. Layout per form factor

One rule decides the layout from the viewport and the safe areas. It runs again on `resize` and `visualViewport` resize.

| Case | Test | Layout |
|---|---|---|
| **Side columns** | Width after fitting the canvas leaves ≥ 2 × 136 px, or reserving it costs ≤ 25% of the scale | Canvas centred; controls in the columns. Phones in landscape, and iPad landscape (canvas 1.44 → 1.15) |
| **Bottom deck** | Portrait and fit scale ≥ 0.9 (tablets) | Canvas full width, centred above a 220 px deck; controls in the deck (`02_ipad_portrait_gameplay.png`) |
| **Rotate prompt** | Coarse pointer, portrait, fit scale < 0.75 (all phones) | Full-screen prompt (`03_phone_portrait_rotate_prompt.png`) |
| **Overlay (fallback)** | None of the above (odd aspect ratios, split screen) | Today's layout: semi-transparent buttons over the bottom corners of the canvas, sized in CSS px |

**Phone landscape** (844×390, iPhone 15 class):

| Item | Value |
|---|---|
| Canvas | Height-bound, scale 0.68 → 540×390 at x = 152 |
| ◀ / ▶ | 64×96 each, 8 apart, 12 from the screen edge, bottom edge 32 above the screen bottom. That clears the 21 px home indicator, and keeps the buttons below the island, which sits mid-height on one side in landscape |
| FIRE | 128×96, mirrored on the right |
| PAUSE | 48×48 at the top of the right column, outside the HUD |
| Gutter | Nothing interactive within 12 px of the left or right edge (Safari's edge swipe) |

Controls are positioned with `env(safe-area-inset-*)` plus these margins, which needs `viewport-fit=cover`.

**The bars swap with the island.** iOS reports symmetric left and right insets (verify). Bottom-anchored buttons are already clear of the island, whichever side it is on.

**iPad portrait** (820×1180):

| Item | Value |
|---|---|
| Canvas | 820×592 (scale 1.04), centred between the status bar and the deck |
| ◀ / ▶ | 112×112, in the bottom-left corner of the deck, where the hands hold the device |
| FIRE | 200×112, bottom-right corner |
| PAUSE | 56×56, top-right, above the canvas |

**iPad landscape:** side columns, the same as the phone, with 112 px buttons.

**Phone portrait: rotate prompt.**
- Opaque and drawn over everything, menus included, since the whole UI is landscape.
- It shows the logo, a phone glyph turning (with the alien), "ROTATE TO LANDSCAPE" and one line of explanation.
- If a game is running, it pauses first and the prompt shows a GAME PAUSED chip. Rotating back lands on the PAUSE screen, never straight into live play.
- With reduce effects on, the glyph is static.
- We can't lock orientation on iPhone, so the prompt is the only enforcement. A playable portrait layout (controls below) is not proposed: the game would be too small to read.

## 3. Buttons: size, style, behaviour

`07_button_states.png` shows the three states. All of them use the ui-spec palette, radius 14:

| State | Fill | Border | Glyph and extras |
|---|---|---|---|
| Idle | `#060A1A` 60% | 1.5 px `#12A3A3` 65% | Ink `#E8F4FF`, faint top sheen |
| Pressed | `#12A3A3` 47% | `#4FE8E0` | Glyph `#4FE8E0`, 9 px outer glow, scale 0.96 |
| Disabled | 30% | 20% | Dim glyph. Used during the 500 ms resume grace and while the ship respawns, so taps visibly do nothing |

- **Glyphs:** solid triangles for ◀ ▶ (pointing the way the ship moves), "FIRE" in Orbitron 17, two bars for pause.
- **Minimum sizes:** 48×48 for anything tappable, 64×96 for ◀ ▶ on phones, 112 on tablets.
- **Opacity and auto-hide:** in the column and deck layouts the controls cover nothing, so they stay at full opacity and never auto-hide. In the overlay fallback they idle at 35% and go to 100% while pressed. Controls appear only during live gameplay; on menus, pause and game over the columns are empty, or hold menu chips (see §4).
- **Haptics:** none in v1 (user decision). `navigator.vibrate` is Android-only, and buzzing on every shot is tiring.

## 4. Menus by touch

- **Rows and buttons become real buttons on touch** (`05_phone_title_menu.png`).
  - Every title row is outlined (panel fill, teal 43% border) and is 340×48 logical on a 58 px pitch, so the whole pitch is the target: about 40 CSS px tall on a phone.
  - The game-over buttons grow from 130×36 to 130×48 logical.
  - The touch layout drops the ship decoration on the title to make room.
- **Press, then release to activate.** Finger down shows the selected style (fill plus chevron); release inside the row activates it; sliding off cancels. This replaces today's "activate on pointerdown", which makes mis-taps final.
- **Hints:** the keyboard hint lines are hidden in touch mode, and buttons that look tappable don't need "TAP TO SELECT".
  - The input mode follows the **last input device**, so a keyboard press brings the keyboard hints back.
  - "ANY KEY" screens (high scores, how to play, about) keep "tap anywhere to return", and gain a BACK button.
- **Back:** a **BACK chip** (‹ BACK, 116×44) at the top-left of the left column on every screen that has a "back". In the deck and overlay layouts it sits in the canvas's top-left corner. Android's system back gesture could map to the same action through a history entry; this is optional (verify).
- **Pause and resume:**
  - The PAUSE button pauses. The game also auto-pauses on `visibilitychange`, on page blur and on the rotate prompt.
  - Tapping outside the pause panel does **not** resume, to avoid accidents. RESUME and QUIT TO MENU are 48 logical tall.
  - The 500 ms resume grace stays; the controls show as disabled during it.
- **How to play:** the controls table shows the touch buttons (the button pictograms instead of key caps). It also has a "SHOW CONTROLS OVERLAY" row that replays the first-run overlay.
- **About:** the repo URL becomes a tap target; a tap elsewhere returns.
- **Settings:** a new SETTINGS row takes the fifth title slot (the web build already hides QUIT). The user approved it. The screen holds:
  - BUTTON SIDE: NORMAL / SWAPPED (left-handed: fire on the left)
  - REDUCE EFFECTS (already stored, but with no UI yet)
  - SOUND
  - FULLSCREEN, where the browser supports it

## 5. Name entry: the device's own keyboard

`04_phone_name_entry.png`, which shows A (keyboard closed) and B (keyboard open). **User decision: a real HTML `<input>` and the OS keyboard**, not a custom on-screen keyboard. Desktop without touch is unchanged: the canvas field and keyboard typing work as today.

**The input (touch mode only):**
- One `<input type="text">` positioned over the canvas name field. The canvas still draws the field frame, the red empty-name flash and the counter. The input is the text:
  - transparent background, no border
  - Share Tech Mono in ink `#E8F4FF`, `caret-color: #4FE8E0`, `::selection` teal at 45%
- Attributes: `maxlength="12"`, `autocapitalize="characters"`, `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`, `enterkeyhint="go"`, `inputmode="text"`, `aria-label="Pilot name"`. The `aria-label` is a plus: screen readers and dictation now work.
- **Font size at least 16 CSS px**, whatever the canvas scale; iOS zooms the page when focusing a smaller input (verify). That is `max(16px, 24 × scale)`.
- **Filtering:** on `input`, the value is cleaned with the PilotName rules (`G.PilotName.isAllowed` per character, cut to `maxLength`), keeping the caret in place. Pasted text is cleaned the same way.
  - While an IME is composing (Android keyboards compose whole words), wait for `compositionend` before cleaning, or the composition breaks.
  - The screen's `name` mirrors the input value, so the counter and `start()` are unchanged.
- **Pre-fill:** the last pilot name, selected on focus (`select()`, or `setSelectionRange` after a tick on iOS; verify), so typing replaces it, as on desktop.

**State A, keyboard closed** (the screen opens like this):
- The normal panel, with "TAP TO EDIT" dimmed inside the right end of the field, a START button (200×52 logical) in the panel, and the BACK chip in the left column.
- **No auto-focus.** iOS opens the keyboard only for a `focus()` that runs inside a user gesture, so a focus on screen open fails there. Opening a keyboard over half the screen unasked would also be rude, since most players keep their pre-filled name. The player taps the field: a native tap on the input, which focuses it inside the gesture by definition.

**State B, keyboard open** (on `focus`):
- On a phone in landscape the keyboard plus Safari's accessory bar take about 216 of 390 px, so about 174 px stay visible.
- On `focus` the canvas panel is hidden (the backdrop is dimmed further), and the same input moves into a **compact name bar**, a DOM strip pinned to the top of the visual viewport:
  - row 1: "ENTER PILOT NAME" and the counter
  - row 2: BACK (96 px), the field (flexible width) and START (124 px), all 48 px tall
  - a hint line: "LETTERS, DIGITS, SPACE · GO = START · DONE = CLOSE KEYBOARD"
- The bar is about 120 px tall, so it fits above the keyboard on every phone in landscape, inside the safe-area insets.
- **Positioning:** the bar's `top` follows `visualViewport.offsetTop` on its `resize` and `scroll` events. Because the input already sits at the top of the screen, iOS has nothing to scroll into view.
- **The canvas does not resize while the keyboard is open:** the layout rule (§2) ignores `visualViewport` height changes while this screen's input has focus, so the game doesn't jump. After blur, `scrollTo(0, 0)` undoes any pan Safari made.
- **Why switch on `focus`, not on resize:** the layout changes before the keyboard animates in. It also works when the viewport doesn't shrink at all: a floating or split iPad keyboard, or a hardware keyboard. The bar at the top is still fine there.
- On iPad portrait the keyboard leaves enough room, but the compact bar is used anyway, for one simple rule.

**What each action does:**

| Action | Result |
|---|---|
| **Go / Enter** (keyboard) | Same as START: if the trimmed name is valid, blur (the keyboard closes), save, start the game. If empty, the field border flashes red and focus stays. |
| **START** (bar or panel) | Same as Go. `pointerdown` on START calls `preventDefault()` so the input doesn't blur first and re-layout under the finger. |
| **Blur** (iOS Done, tap outside, Android back closing the keyboard) | Keyboard closes, back to state A with the name kept. Never starts or leaves the screen. |
| **BACK** | Blurs, returns to the title, and does not save the name. In state B, one tap does both: it doesn't first just close the keyboard. |
| **Hardware keyboard** | Unchanged. Without focus, keys reach the screen as today (Esc = back, Enter = start). With the input focused, typing goes into the input (`Input.js` already ignores game keys from INPUT targets), Enter = Go and Esc = BACK. |

## 6. First run

- **Controls overlay** (`06_first_run_controls_overlay.png`).
  - Shown once, before the first game on a touch device. The frozen first frame is dimmed, the controls glow with labels (HOLD TO MOVE / SLIDE TO SWITCH, HOLD TO FIRE, PAUSE), and the goal is in one line.
  - Any tap starts the game. A seen flag is stored in settings; How to play can replay the overlay.
  - No multi-step tutorial: the game's first seconds are easy anyway.
- **Audio unlock:**
  - Unlock on `pointerup` / `touchend` / `click` as well as `pointerdown` / `keydown`, since iOS wants the end of the gesture (verify). In practice the first menu tap unlocks it.
  - The title shows a **SOUND** toggle in the right column, drawn muted until audio is unlocked. Tapping it is a guaranteed unlock and doubles as a mute, which phones need anyway.
- **Fullscreen and Add to Home Screen:**
  - Android Chrome and iPadOS: a FULLSCREEN button under SOUND, and the same toggle in Settings. Entering fullscreen also tries `screen.orientation.lock('landscape')`; this is Android only, and failure is ignored.
  - iPhone Safari, where element fullscreen isn't available: nothing in v1. The PWA (manifest, icon, standalone mode) is a later, separate issue (user decision). When it lands, add the one-time, dismissible "ADD TO HOME SCREEN FOR FULL SCREEN" tip on the title, as drawn in `05_phone_title_menu.png`, hidden when already running standalone.

## 7. New settings

With drag-to-steer out of v1, there is no control-scheme toggle. The new values are stored with the existing settings (`guardian.v1.settings`):

| Setting | Values | Default | Shown |
|---|---|---|---|
| `touchSwap` | NORMAL / SWAPPED | NORMAL | Touch devices only |
| `muted` | on / off | off | Everywhere |
| `touchTutorialSeen` | true / false | false | Not shown (internal) |

## 8. Decisions (user, 2026-12-04)

The design was approved. The open questions were settled as follows:

| # | Question | Decision |
|---|---|---|
| 1 | Drag to steer in v1? | **No.** Buttons only; drag stays a later candidate (§1). |
| 2 | Keyboard for name entry | **The device's own keyboard** on a real `<input>`, replacing the proposed on-screen keyboard (§5). |
| 3 | A SETTINGS title row? | **Yes** (§4, §7). |
| 4 | Haptics? | **No**, not in v1. |
| 5 | PWA / Add to Home Screen | **Later, as its own issue.** No iPhone tip in v1 (§6). |
| 6 | Rotate prompt on menus too? | **Yes, everywhere** (§2). |

**Device checks still needed before building** (the "verify" items):
- from the engineering doc: safe-area values and the island side, Safari's edge swipe near the 12 px gutter, the audio-unlock event on iOS, fullscreen and the orientation lock on Android, and the feel of the 64×96 phone buttons with real thumbs;
- for name entry: the 16 px no-zoom rule, select-all on focus on iOS, the keyboard height and `visualViewport` offsets in landscape (Safari and Chrome), and Gboard composition with the character filter.
