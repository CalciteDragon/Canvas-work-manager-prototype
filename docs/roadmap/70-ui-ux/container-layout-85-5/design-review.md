# Slice 85.5 — design review

The plan's V phase ([85.5](../../completed/85.5-container-layout-pass.md), Design, "Design review rounds"): each round's
inputs, the reviewers' scores per criterion, their findings (blocking or not) and the answers. At least two fresh
reviewers per round (visual design; accessibility and interaction), at most four rounds before the open findings go to
the owner.

## Criteria (every round)

Each reviewer scores each criterion **pass** or **fail**, with a one-line reason and the screenshot it read.

| Id | Criterion |
|---|---|
| C1 | Aligned to the frame's edges and the spacing scale (tokens only, no literal lengths). |
| C2 | One stroke weight and size with the icon set: 24-unit grid, `currentColor`, the set's 1.8 stroke. |
| C3 | At-rest controls quiet but at least 3:1 against their background; text at least 4.5:1. |
| C4 | The focus ring is visible in both themes. |
| C5 | Hit areas at least 24 px on a fine pointer and 44 px on touch. |
| C6 | Nothing overlaps content, a neighbour or the card's border. |
| C7 | Revealing a control shifts nothing. |
| C8 | The states (rest, hover, focus, active or pressed, dragging, disabled or read-only) are distinct. |
| C9 | Consistent with the frosted-glass direction and the rest of the canvas chrome. |
| C10 | Works at every span (4, 6, 8, 12) and on a collapsed section. |
| C11 | Under forced colours the picker's pressed segment, the handles, the guide and the slots stay distinguishable (a border or a system colour, not fill alone). |
| C12 | The drag preview and its drop slot read clearly in the dark theme. |

The question: **"Which alternative, what to change, and is anything not yet professional?"**, with findings rated
blocking or not.

## Round 1 (step 1, 2026-12-14): the alternatives

**Inputs.** The Design Lab's Container layout specimen (`/prototype/design`, `[data-panel="container-layout"]`,
`apps/web/src/app/prototype/design-lab/container-layout/`), captured by `apps/e2e/ux/container-layout-verification.ts`
(`CL_PART=lab`) on the slice's rig at 1440, 1024 mouse, 1024 touch and 375 touch, dark and light, plus forced colours;
the product's current controls (`CL_PART=product`) captured at `e56c93a` as the "before". The review package (images and
an index naming each image's alternative, state, width and theme) is handed to the reviewers by the main session; the
captures themselves are under `apps/e2e/ux-output/<commit>/container-layout/` (git-ignored).

**The alternatives.** Each control has three, chosen independently in the Lab:

| Control | A | B | C |
|---|---|---|---|
| Layout picker (two `aria-pressed` icon buttons in a "Layout" group, quiet at rest, a visible name on hover and focus) | an inset track with the pressed segment as a raised thumb | an outlined pair with a hairline between; the pressed segment takes the pressed fill | bare icons; the pressed one carries a short bar under it |
| Add section, between placements | nothing at rest; a hairline along the cards' straight edge and a 24 px plus chip fade in on hover or focus | a short centred dash at rest that grows into the hairline, with the chip | today's small plus, softened; on hover a labelled "Add section" pill with the hairline |
| Add section, grid gap | a dashed ghost cell over the free columns with the chip, on hover or focus | the same | the same, with the labelled pill |
| Add section, end | the ghost "Add a section" button, as today | a full-width dashed tile | a quiet text button |
| Add section, touch (between) | a hairline-bordered pill with the word | a hairline across with a plus chip | today's muted "+ Add section" row |
| Resize handle (24 px target, half the gap outward and one padding inward; the start edge mirrors the end on hover) | a slim bar in the gap a quarter-gap outside the edge, widening and taking the accent on hover, focus and drag | a bar just inside the edge, shown only while the card is hovered or focused | a raised pill inside the card's padding with a two-line splitter mark |

Shared by every resize alternative while a resize runs: the column guide (12 columns in grid, the four stops in flow,
the previewed stop in the accent), a span badge ("8 of 12") on the card's top edge, and an accent outline on the card.
The move preview (lifted card with the lift shadow) and its drop slot (flow: an outlined slot; grid: a dashed slot at
the span) are one proposal, shown for C12.

**Known before review** (the builder's own reading, for the reviewers to confirm or overrule):
- C5 on touch: every resize alternative keeps a 24 px wide target on touch, since 44 px would reach into the content
  box beside the edge; the handle is the card's full height.
- Resize B hides at rest, which the canvas-chrome decision's "quiet at rest, 3:1" (Open question 5 (a)) does not
  allow; it is shown as the quietest option.
- Add-section A shows nothing between placements at rest on a fine pointer; the end control and the hover or focus
  reveal carry discovery.

**Scores** (two reviewers, each scoring the combination it would pick):

| Reviewer | Pass | Fail |
|---|---|---|
| R1, visual design | C1, C2, C3 (with a caveat), C4, C7, C10 | C5, C6, C8, C9, C11, C12 |
| R2, accessibility and interaction | C1, C2, C4, C7, C9, C10 | C3, C5, C6, C8, C11, C12 |

Both blocked sign-off, first for an evidence gap: the 21 state-board images were 56–57 px tall (only the column
headers), and the picker crops were 32–36 px tall, clipping the focus ring and leaving out the tooltip. Both reviews
are blocking, so round 2 is required.

**Findings and the main session's decision** (one design, built in step 2; numbered for round 2's "what changed"):

- **P — Picker: A**, the inset track with a raised thumb.
  - P1 (blocking) The pressed thumb: the raised surface with the small shadow and a 1 px edge at 3:1 or more against
    the track in both themes (verified), the pressed glyph in the strong ink.
  - P2 (blocking) Hover on the unpressed segment changes its ink, or a wash under 5%; it must never look pressed (in
    dark, hover looked the same as pressed).
  - P3 (blocking) No rest opacity on the picker; the unpressed ink at least 4.5:1 nominal so it stays 3:1 after
    antialiasing (light measured 3.08:1).
  - P4 (blocking) Forced colours: the pressed rule lost to the variant rules; scope it, with a `Highlight` fill,
    `HighlightText` and a 1 px `ButtonText` edge.
  - P5 A disabled (read-only) state with its reason tooltip, captured.
  - P6 The glyphs drawn at the header icons' 16 px.
- **A — Add section: A everywhere** (R2 asked for B's dash at rest; kept A, since the reveal on hover and focus, the
  Tab-reachable targets and the always-present end button carry discovery, and B's dashes read as stray marks).
  - A1 The between hairline 1 px at text 20%, its ends fading over 16 px.
  - A2 The grid-gap ghost cell a neutral 1 px dash at text 24%, no tint, the large radius; the accent only on the
    chip; under forced colours hidden at rest or its chip in `ButtonText`.
  - A3 (blocking) Touch, 1024 and 375: the gap between sections at least 32 px with a 44 px row; a 32 px pill inside
    a 44 px target, fully inside the gap, never over a card's border or header row; the touch ghost dash at 3:1 or
    dropped.
  - A4 The end button with the medium radius, as tall as the picker's track.
- **R — Resize: A**, the slim bar in the gap.
  - R1 (blocking) Touch: a 44 × 44 px target from the handle's own padding, the gap and up to 12 px of the
    neighbour's padding or the gutter, never a content box; the bar unchanged; a hit test at 1024 touch.
  - R2 (blocking) Dragging shows one indicator (the 4 px accent bar, no ring); the ring is for keyboard focus only,
    around a 12 × 52 px rounded rectangle on the bar.
  - R3 (blocking) Keyboard: `aria-describedby` "Arrow keys change the width. Enter saves, Escape cancels.", the same
    words as a visible tooltip on focus, and a polite announcement on commit ("‹Section› set to 8 of 12 columns") and
    on Escape ("Resize cancelled").
  - R4 (blocking, WCAG 2.5.7) A Width submenu in the Section menu (`menuitemradio`; grid "4 of 12", "6 of 12",
    "8 of 12", "Full width"; flow its stops), the current one checked, on every pointer, writing through the resize's
    path.
- **G — Guide and badge.**
  - G1 The guide beneath the cards; columns at text 4% (dark) and 3% (light), no warm tint; the target span a 1 px
    accent top tick; the flow stop lines beneath the cards; the last label ("12") right-aligned to its stop.
  - G2 Forced colours: only 1 px `GrayText` outlines or ticks in the gaps and at the canvas's top and bottom,
    `Highlight` on the active edge, no line across text, no green dashes.
  - G3 The span badge a glass chip (the raised surface at 85% with a blur, a hairline, the pill radius, 12 px at 600),
    8 px inside the card's top-right corner, never straddling the border, never bright white.
- **M — Move preview and slot.**
  - M1 (blocking, C12) The lifted card on the raised surface (one step lighter in dark), a 1 px edge at 3:1 against
    the background (verified), the medium shadow, scale 1.02, checked in dark.
  - M2 One slot in flow and grid: a 1.5 px dashed accent edge, an 8% accent fill, the large radius (flow was solid).
  - M3 Grid: a visible hint under the grip, "Up and Down move in reading order".
- **L — Lab and capture.**
  - L1 (blocking) State boards at full height; picker crops with at least 24 px of padding and the tooltip in frame.
  - L2 Blur between steps, so no stale focus ring shows in a hover capture.
  - L3 A Lab stage on the product's gradient ground with glass cards (for C9).
  - L4 An 8-span card and a collapsed 4-span card on the Lab canvas.
  - L5 The read-only canvas: the picker disabled with its tooltip; no handles, add controls or grips.
  - L6 Each control's states at 1440, 1024 mouse, 1024 touch and 375 touch, both themes and forced colours.
  - L7 The motion spec for round 2, with frame strips from the Lab.

## Round 2 (step 2, 2026-12-14): the one design, revised, and the motion spec

**Inputs.** The same specimen, now holding only the decided design (the A/B/C choice is deleted), captured by
`container-layout-verification.ts` (`CL_PART=lab`) on the rig: every board and canvas state at 1440, 1024 mouse,
1024 touch and 375 touch in both themes, and at 1440 and 1024 touch under forced colours; padded picker crops with the
tooltip; the read-only canvas; the 1024 touch hit test; the measured contrasts; and the motion spec's frame strips
(`reducedMotion: 'no-preference'`, each beside its `reduce` strip). Everything is on the full-width stage, the product's
gradient ground with its glass sheets. The package (images and an index of what changed per finding) is handed to the
reviewers by the main session; the captures are under `apps/e2e/ux-output/<commit>/container-layout/` (git-ignored).

**What changed, per round 1 finding** (P, A, R, G, M, L as numbered above):

- P1 The thumb is the raised surface (`--surface-raised-base`) with the small shadow, a 1 px edge `--canvas-control-edge`
  (the text mixed into the raised surface at a per-theme strength, 52% dark and 70% light, so it reaches 3:1 against
  the track on the ground art) and the pressed glyph in the strong ink. The thumb is one element that slides between
  the segments (the motion spec).
- P2 Hover on the unpressed segment: the strong ink and a 4% text wash (`--canvas-picker-hover-wash`); the thumb, its
  edge and its shadow appear only on the pressed one. Pressing (mouse down) adds the 9% wash.
- P3 No rest opacity anywhere on the picker; the unpressed ink is `--canvas-picker-ink` (the muted ink 55% towards the
  text), because the muted ink alone measured 3.76:1 on the light ground art's purple corner where the picker sits.
- P4 Forced colours: no variant rules remain; the thumb is a `Highlight` fill with a `ButtonText` edge
  (`forced-color-adjust: none`), the pressed glyph `HighlightText`, the track a `ButtonText` outline; disabled, the thumb
  is `GrayText`.
- P5 Read-only: both segments stay focusable and `aria-disabled`, described by the reason, which the tooltip shows on
  hover and focus; the unpressed glyph and the thumb at the disabled opacity, the pressed glyph full.
- P6 The glyphs are `app-icon` at `--size-icon-sm` (16 px), the header tools' size.
- A1 The hairline is a gradient of `--canvas-insertion-rule` (text 20%), transparent over the first and last 16 px.
- A2 The ghost cell is a 1 px `--canvas-ghost-edge` (text 24%) dash with no fill, `--radius-lg`, on hover or focus
  only; the chip carries the accent. Forced colours: nothing at rest; the dash and the chip's edge in `ButtonText`.
- A3 Touch (any coarse pointer): the canvas's row gap is the 44 px insertion row (the first one sits in the canvas's
  top padding); the 32 px "Add section" pill (`--radius-pill`, its edge `--canvas-control-edge`) is centred in it, 6 px
  clear of each card, with the hairline either side. The grid gap shows the pill without a dash (dropped).
- A4 The end button is the ghost button with `--radius-md`, `--canvas-picker-height` (36 px) tall; 44 px on touch.
- R1 Touch: the end handle's target is 44 px wide (16 px of its own padding, the 16 px gap, 12 px of the neighbour's
  padding or the gutter) and the card's full height; the bar does not move; the start edge is not offered on touch;
  the capture hit-tests it at 1024 touch.
- R2 Dragging: the 4 px accent bar along the card's straight edge and no ring; keyboard focus: the ring around a
  12 × 52 px rounded rectangle (`--canvas-handle-ring-*`) centred on the bar (no taller than a collapsed card).
- R3 The slider is described by "Arrow keys change the width. Enter saves, Escape cancels.", shown as a tooltip under
  the ring on focus; the specimen's polite live region says "Tasks set to 6 of 12 columns" on commit and "Resize
  cancelled" on Escape (unit-tested).
- R4 The Width submenu is a specimen of its own (the board "Section menu"): Move up, Move down, Width (with the current
  value) opening a submenu of `menuitemradio`s, grid "4 of 12", "6 of 12", "8 of 12", "Full width", flow "One third",
  "Half", "Two thirds", "Full width", the current one checked; a choice goes through the resize's commit and its
  announcement (unit-tested). The product build is step 4.
- G1 The guide is a negative layer in the canvas's isolated stacking context, beneath the sheets; grid columns
  `--canvas-guide-column` (text 4% dark, 3% light), the target span's columns a 1 px accent tick along their tops,
  risen 8 px into the gap above the canvas so the tick shows above every card; flow stop lines `--canvas-guide-line`
  (text 24%) with the previewed stop in the accent; "12" right-aligned to its stop.
- G2 Forced colours: 1 px `GrayText` column outlines (they show only in the gaps, since the sheets are solid above
  them), the target's columns `Highlight` with a 2 px top and bottom; flow stops `GrayText`, the previewed one
  `Highlight`.
- G3 The badge: `--canvas-badge-fill` (the raised surface at 85%) with the pane blur, a hairline, the pill radius,
  12 px (`--canvas-badge-font-size`) at 600, 8 px inside the card's top-right corner; while a card is resized its
  header tools fade out of the badge's way (they cannot act during a resize). The accent outline round the resized card
  is gone: the bar, the badge and the guide's tick mark it.
- M1 The lifted card: `--canvas-lift-fill` (the raised surface, one step lighter than a sheet in dark), a 1 px
  `--canvas-lift-edge` (text into the raised surface at 50% dark, 72% light: text 18% measured about 2:1), the medium
  shadow, scale 1.02 (`--canvas-lift-scale`).
- M2 One slot in both layouts: a 1.5 px (`--canvas-slot-line`) dashed accent edge over an 8% accent fill, `--radius-lg`.
- M3 Grid: a focused grip with the hint "Up and Down move in reading order" under it (the move board).
- L1 Every capture is a clip of a viewport tall enough for it (2000 px, 2600 at 375), never an element screenshot:
  Chromium's element capture of a tall element changed the device metrics, which is what cut round 1's boards and
  dropped the coarse pointer. Picker crops are the picker and any visible tooltip with 24 px of padding.
- L2 Focus is blurred and the pointer parked before every capture; keyboard focus is taken with a key press first.
- L3 The full-width stage paints the product's ground (`--plane-ground-background`, the gradient art) behind the
  canvas and the boards; the sheets are the product's glass.
- L4 The canvas holds spans 12, 8, 4 (collapsed), 4, 4 and 6, so rows show 8 + 4, 4 + 4 with a 4-column gap, and 6
  with a 6-column gap.
- L5 The read-only canvas is captured at every width, with the picker's reason on focus and on hover.
- L6 1440, 1024 mouse, 1024 touch and 375 touch in both themes; forced colours at 1440 and 1024 touch. The resize board
  is not captured at 375, where the product offers no resize; the picker board is (the picker itself is absent below
  48rem).
- L7 The motion spec below, with strips.

**Motion spec** (round 2's second input). Durations are the motion tokens (`--duration-fast` 120 ms, `--duration-base`
180 ms, both scaled by `--motion-scale`), easing `--ease-out` (`cubic-bezier(0.16, 1, 0.3, 1)`) throughout: things
arrive quickly and settle, nothing bounces. A change that arrives while one runs starts from where things are on
screen. Under `prefers-reduced-motion: reduce` nothing moves or resizes: the change lands in one frame, and only
opacity fades remain (capped at 80 ms).

| Interaction | Duration | Technique in the product (step) | In the Lab | Reduced motion |
|---|---|---|---|---|
| Layout switch (picker, Undo, Redo) | base, 180 ms | View Transition, state-keyed (5) | FLIP of every placement | one frame |
| Picker thumb slide | base, 180 ms (with the switch) | CSS `translate` transition | the same | none |
| Keyboard or menu move (Move up, Move down) | base, 180 ms | View Transition (5) | FLIP | one frame |
| Width submenu choice | base, 180 ms | View Transition (5) | FLIP | one frame |
| Keyboard resize step | fast, 120 ms | View Transition (5) | FLIP (width and position) | one frame |
| Pointer resize snap | fast, 120 ms | FLIP (6b) | FLIP | one frame |
| Resize commit | none (the preview is the result) | — | — | — |
| Escape, pointer cancel, a failed write's rollback | base, 180 ms | FLIP (6b) | FLIP | one frame |
| Sibling slide during a drag | fast, 120 ms | flow: `transform` transition on `.cdk-drag`; grid: FLIP of the inner plate (6a) | FLIP | none (the slot still moves) |
| Drop settle | base, 180 ms | flow: `.cdk-drag-animating`; grid: FLIP (6a) | FLIP of the card into the slot | one frame |
| Lift on drag start | fast, 120 ms | scale to 1.02 and the medium shadow (6a) | static | no scale change |
| Add-control reveal (hairline, chip) | fast, 120 ms | opacity, and the chip's scale 0.85 → 1 | the same | opacity only, 80 ms |
| Handle hover (bar widens; lengthens) | fast, 120 ms (width), base, 180 ms (length) | CSS transitions | the same | none |
| Tooltips, guide, span badge | fast, 120 ms | opacity | the same | 80 ms |
| A change from elsewhere (another tab, an agent) | base, 180 ms | FLIP, never during a gesture (5) | — | one frame |

**Measured contrasts** (the capture's `measure`: a screenshot's most contrasting pixel in the foreground against one
background pixel beside it, so antialiasing counts; at 1440 on the stage's ground art, where the picker sits on its
strongest corner, and on the plain ground; touch at 1024 and 375):

| Pair | Dark, art | Dark, plain | Light, art | Light, plain |
|---|---|---|---|---|
| Picker thumb edge vs track (P1, at least 3:1) | 3.44 | 5.50 | 3.55 | 5.02 |
| Picker unpressed ink vs track (P3, at least 4.5:1) | 7.36 | 11.76 | 6.24 | 8.81 |
| Picker pressed ink vs thumb | 13.77 | 13.77 | 18.08 | 18.08 |
| Resize bar at rest vs ground (C3) | 8.22 | 10.02 | 5.46 | 6.49 |
| End button text vs ground | 17.38 | 17.38 | 15.43 | 15.43 |
| Lifted card top edge vs ground, flow / grid (M1) | 3.68 / 3.54 | 3.68 / 3.68 | 3.72 / 3.66 | 3.72 / 3.72 |
| Lifted card side edge vs what is beside it, flow / grid | 4.65 / 3.01 | 5.63 / 2.71 | 4.24 / 2.66 | 5.57 / 2.46 |
| Drop slot edge vs ground, flow / grid | 10.50 / 8.08 | 10.50 / 10.50 | 5.80 / 5.29 | 5.80 / 5.80 |
| Grid gap ghost dash vs ground (hover only; A2's text 24%) | 2.09 | 2.03 | 1.67 | 1.68 |

| Touch pair (1024 touch; 375 the same) | Dark | Light |
|---|---|---|
| Touch pill text vs its fill | 7.93 | 7.61 |
| Touch pill edge vs ground (A3) | 6.17 | 5.46 |
| Touch between hairline vs ground (decorative, A1's text 20%) | 1.86 | 1.55 |
| Resize bar at rest vs ground | 8.18 | 5.46 |
| Touch ghost-cell dash | dropped (A3) | dropped |

Below 3:1, for the reviewers to judge: the lifted card's **side** edge in the grid board, where the scale of 1.02
puts the 1 px edge across two device pixels and the sample beside it is a lighter sheet (its top edge, against the
ground, measures 3.5 to 3.7); the ghost cell's dash, a hover-only boundary whose chip carries the control (the
decision's text 24%); and the between hairline, which is decorative (the chip or the pill is the control).

**Touch hit test** (1024 touch, both layouts and themes): the Tasks end handle's target is 44 px wide and the card's
height, its bar 20 px from its inner side; 210 of 210 points of the 44 × 44 px square at the bar's height hit the
handle; it reaches neither its own content box nor the neighbour's. **PASS**.

**Scores** (two fresh reviewers: R3, visual design and motion; R4, accessibility and interaction):

| Reviewer | Pass | Fail | Non-blocking note |
|---|---|---|---|
| R3, visual design and motion | C1–C12 | none | C8: the picker's Pressing state showed a double thumb |
| R4, accessibility and interaction | C1–C12 | none | C6: the between chip overlaps the cards' edges by 4 px, and the tooltips overlap the cards |

**Verdict from both: ready to build after fixes.** No further design round runs before the build; round 3 (step 7)
is the final visual review on the built product. Every finding below is decided and applied in the build step named.

**Findings and the main session's decision** (numbered as round 2's decision):

- **Blocking (both reviewers).**
  1. Remove the start-edge resize handle in both layouts, on every pointer: placements are anchored at their start, so
     dragging the start edge moved the end edge, and it left a stray bar in the gutter. Resizing uses the end edge
     only, and while a resize runs every other handle is hidden. Journey J7's "the start edge mirrors the end"
     becomes "no start-edge handle". (Step 4 / 6b.)
  2. Tooltips meet WCAG 1.4.13, on the picker and on the resize handle: Escape hides the tip and focus stays (on the
     handle, Escape first cancels a pending keyboard draft, so it hides the tip only when there is none); the tip is
     hoverable (`pointer-events: auto` with a hover bridge). Unit-tested on both. (Picker: step 3; handle: step 4.)
- **Picker (step 3).**
  3. The tooltip sits on the picker's start side, vertically centred, 8 px off, in the empty band of the canvas bar,
     the long read-only reason included, so it never covers header tools.
  4. Read-only on touch: while `aria-disabled`, a tap toggles the reason tip until the next outside tap or Escape.
  5. The Pressing wash drops from 9% to 7%.
  6. `toolbarFocusin` is wired, so the roving `tabIndex` follows the focused segment as the header toolbar's does.
  7. The layout switch, and its Undo and Redo, use `--duration-slow` (240 ms); during it the cards keep their DOM
     stacking order, the header tools fade out, and the canvas holds the larger of its old and new heights until the
     switch ends, so it never snaps (verified in the View Transition, step 5).
- **Add section (step 4).**
  8. One label, "Add section", on the touch pill and the end button.
  9. No grid-gap pills on touch (the between pills, the end button and the Section menu remain); on a fine pointer
     the ghost cell keeps its hover-only dash.
  10. The fine-pointer between chip takes `--shadow-sm` so it floats; its 4 px overlap of the cards' edges is accepted;
      the gap is not widened.
  11. The Lab drops the 375 grid-gap specimen.
- **Resize (step 4 / 6b).**
  12. Quieter bars at rest, about 3.5:1 (text 45% into transparent), full ink on the card's `:hover` or
      `:focus-within` with a 120 ms colour transition; touch keeps full ink.
  13. Fractions everywhere in flow ("One third", "Half", "Two thirds", "Full width"): the Width menu, the slider's
      `aria-valuetext`, the badge, the guide's labels and the announcements; grid keeps "N of 12".
  14. Flow guide lines at 16% (`--canvas-guide-line`); the previewed stop stays in the accent.
  15. The live region is cleared before the same string is set again.
  16. The keyboard description reads "Arrow keys change the width. Enter or leaving saves, Escape cancels."; blur
      commits, as today.
  17. A resized card's header tools fade out and return on commit or cancel with the same 120 ms fade.
- **Move (step 6a).**
  18. The lifted card's edge in light at about 40% (`--canvas-lift-edge-strength`, was 72%); dark stays 50%; scale,
      shadow and slot carry the lift.
  19. The grip hint reads "Up and Down move in reading order · or Section menu → Move", shown and wired as the grip's
      `aria-describedby`.

**Rulings on the open issues** (both reviewers accept): the lifted card's side edge in grid below 3:1; the ghost dash
on a fine pointer at about 2:1, hover only; the between hairline as decorative; the fine-pointer chip's 4 px overlap;
the resize tooltip overlapping the card, once item 2 lands; colour and opacity fades of 80 ms under reduced motion,
with nothing moving; `GrayText` showing green in emulation. The canvas-height snap must not appear in the product
(item 7).

## Round 3 (step 7, 2026-12-14): the built product, to sign-off

Round 3 ran on the built product, not the Lab: the product stills (`container-layout-verification.ts`, `CL_PART=product`)
at 1440, 1024 mouse, 1024 touch, 800 mouse (from 3b), 768 and 375 touch in both themes, and the slowed frame strips
(`CL_PART=strips`, playback 0.05×) of the switch, a keyboard move, the Undo of a switch, a drag move, the resize snap
(1440 and 1024 touch), the Escape rollback and a change from elsewhere. Each pass had fresh reviewers who had not seen
the earlier rounds' answers; the a11y reviewers also probed the build on the 85.5 rig with Playwright and axe-core. The
plan's State header records every fix in detail (tests first, the journeys in `container-layout.spec.ts`'s "Design
review round 3…" blocks) and each capture folder under `apps/e2e/ux-output/` (git-ignored).

| Pass | Head and captures | Reviewers | Found | Answered in |
|---|---|---|---|---|
| 3 | `c8bca6b`, `62ba1a9-review3` | visual and motion; a11y and interaction | 6 must-fix, 16 should-fix (3 raised by both), 10 nits | `ab14c09`, `aa8e729` |
| 3b | `14542ef`, `aa8e729-review3b` | visual and motion; a11y (confirming) | 3 must-fix, 1 should-fix, 5 nits; a11y: no must-fix, one partial (769–950 px) | `af5171f`, `ab7de3d` |
| 3c | `c7799fb`, `ab7de3d-review3c` | visual and motion (confirming) | 0 must-fix, 4 should-fix, 1 nit | `304d7d1` |
| 3d | `f5d9bb1`, `304d7d1-review3d` | sign-off: visual, motion and a11y | 1 must-fix, 1 should-fix, 1 nit (all keyboard focus or look on the folded narrow card) | `8dceaff` |

**Round 3 (6 must-fix).** The Escape rollback crossed itself (the accent bar slid over a sibling); the resize snap
showed a sibling through the glass and cut a row's meta at a hard square edge; grid handles floated away from short or
collapsed cards; the grid grip hint ran past the canvas; Timeline at one third stacked titles a letter per line; the
light quiet resize bar was below 3:1 (a11y). Fixed by: the drag look keyed on `.is-dragging` and the rollback ending the
resize in its own frame; a card that changes rows fades in at its place while the rest slide, with a soft-edged mask
reveal; `align-self: start` so a handle is its card's height; the hint anchored to the card's end edge; Timeline
stacking at `$row-stack`; a 60 % light rest strength (4.49:1). Should-fixes done: "Full width" in grid, the keyboard tip
closing on the first step, solid cards with a rising card beneath during a switch, the Width item's chevron, the picker
fading during a resize, an icon-only Section button on 4-column touch cards, Undo's label shrinking first at 1024 touch,
queued move keys, the flow grip's description and the pointer switch's announcement.

**Round 3b (3 must-fix).** The switch ended with a jump (the height hold stretched grid rows); a row-changing snap blinked
the canvas below; a keyboard move still crossed glass. Fixed by `align-content: start`, fading only a card whose row
and inline place both change (others slide, every moving card solid), and the solid fill keyed on every canvas View
Transition. Toolbars wrap inside their card at 769–1024 px. Nits done: the bar rests at once on Escape, the feather ends
at the bar, the glass cross-fades back, 2 px clear between the picker's ring and thumb, 44 px end handles on touch.

**Round 3c (0 must-fix).** For two or three frames a sliding card's header read through a card fading in; the toast sat
beneath the cards during the Undo of a switch; 4-column cards at 800 px were too narrow for their tools; Undo read "U…"
at 800. Fixed: a fading card waits until the sliding boxes have left its place; the toast rides above a canvas
transition; narrow cards fold their tools into the Section button (grip plus "···"); Undo and Redo become 44 px icons
under 880 px; the feather ends at the moving edge. Also found and fixed in passing: the phone scroll hold mis-corrected
when the header's history row shrank (placement.spec.ts:240 at 375 touch).

**Round 3d, the sign-off (1 must-fix).** Motion and visuals were signed off without reservation ("Seamless: yes"; "Clean
and professional: yes, visually, at every width"; axe 0 violations in 16 runs). One must-fix: on a folded card with a
fine pointer, focus dropped to the body after Rename or a width change that folded or unfolded the card (WCAG 2.4.3);
one should-fix: a menu Move on a folded card left focus on the grip, making it a tab stop; one nit: the folded "···" was
a bordered 44 px box on a mouse. The reviewer's sign-off was conditional on the first two with their journeys and needed
no re-capture. `8dceaff` did all three (`focusFirstShown` and its anchors; a menu Move returns to the Section button, a
grip move keeps the grip; a 32 px ghost tool on a fine pointer), each journey seen failing first, with stills in
`8dceaff-review3e`. That closed round 3: no blocking finding is open.

**Skipped, with the reason (recorded in the plan):** the slot peeking about 10 px at lift (CDK's drag-threshold offset);
the grid gap revealed under the pointer right after a drop (inherent to ordered spans); a reveal for a change from
elsewhere (optional, the FLIP reads well); a dwell tip on pointer hover (the Width tool covers it); 6-column header tools
wrapping at 1024 mouse (keeping the count beside the name would need the name to outrank the toolbar, which truncates
long names); a queued key burst as one Undo step (each landed move is its own history entry); the optional display
floor for 4-column cards under about 200 px. The fold threshold is about 218 px of card rather than 200.
