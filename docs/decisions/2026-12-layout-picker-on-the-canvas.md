# The layout switch is a picker on the canvas, not a development-panel control

**Question**

§28 said to switch a project's `projectLayoutMode` "from the development panel". Since PR #12 (2026-12-04) removed
the "Flow layout / Grid layout" card from above every canvas, the panel's Layout mode control (Ctrl/Cmd+Shift+D) was
the only product-adjacent way to switch, and the owner asked on 2026-12-14 for flow and grid to be "easily switched
between with a subtle picker in the top right that has two icons for each layout". Where does the switch live, when
is it offered, and what happens to the panel's control? (§27, §28; [Slice 85.5](../roadmap/completed/85.5-container-layout-pass.md)
Open questions 1, 2, 3, 4, 7 and 8.)

**Options tested**

- *Where (2):* **(a)** the canvas's own top right, in a slim canvas bar above the first section, only where there is
  a canvas (chosen); (b) the project header beside Undo, Redo and More, on every page (rejected: Todos, Archive and
  Reflections have no layout to switch, and it would sit away from what it changes).
- *Phones (1):* **(a)** absent below 48rem, where every placement is full width in both layouts (chosen); (b) shown
  with a line that it applies on wider screens; (c) a two-column grid on phones (out of scope).
- *Scope (3):* **(a)** per project, which is per canvas, as stored (chosen); (b) one choice per workspace or person.
- *The panel's control (4):* **(a)** deleted; the `gridProjectLayout` flag stays in the panel and `/prototype/state`
  keeps its overview buttons (chosen); (b) kept beside the picker.
- *Read-only (7):* **(a)** shown, `aria-disabled`, described by "This project is archived, so its layout can’t
  change." (chosen); (b) absent.
- *Semantics (8):* **(a)** two `aria-pressed` toggle buttons in a "Layout" group with one Tab stop, arrows move focus
  and Enter or Space choose (chosen); (b) a radio group where arrows choose as they move (rejected: each choice is a
  write with history).

**What we learned**

The write already existed and already had history: `projects.update(id, { projectLayoutMode })` is recorded as a
`project.update` step labelled `Changed the layout of "X"`, so the header's Undo and Redo reverse it with no domain,
host, MCP or contract change. The store's `writeProject` runs writes concurrently and rolls each back to its own
`before`, and repaints the whole server record on success, so two quick choices could land out of order and a stale
reply could change the screen. The picker's write therefore has its own path, last write wins by a per-field
sequence, as a placement's span already does. Its visual design (picker A, an inset track with a raised thumb) went
through two design review rounds ([design review](../roadmap/70-ui-ux/container-layout-85-5/design-review.md)).

**Current decision**

- `LayoutPicker` (`apps/web/src/app/features/projects/canvas-chrome/layout-picker.ts`) sits in `ProjectCanvas`'s
  canvas bar at the canvas's inline end, on every Home and Work canvas, with the flag on and at 48rem or wider. It is
  not tied to a complete combined order (a layout write names no placement). On a read-only page it shows
  `aria-disabled` with its reason, as a tip on hover and focus and on a tap on touch.
- A choice goes through the shell's `onLayoutModeChange` callback to `ProjectWorkspaceStore.setLayoutMode`, which
  paints the mode at once and writes it; a failure says "Couldn’t change the layout of “X”." and restores the last
  confirmed mode. Choosing the pressed segment writes nothing.
- The development panel's Layout mode control is deleted; the flag stays, and with it off every canvas renders flow
  and no picker shows.
- §28 is corrected: the switch is on the canvas.

**Confidence**

Medium: unit cases for the picker, the canvas bar and the store, and journeys J1 to J3 in
`apps/e2e/container-layout.spec.ts`. The owner judges it at Slice 85.5's Gate 2 and in the combined real use.

**Revisit when**

Real use finds the picker hard to find or too easy to hit, a page without a canvas needs a layout, or the flow-vs-grid
experiment ([decision](2026-08-flow-vs-grid-layout-experiment.md)) picks one layout, which would delete the picker.

**Amendment (2026-12-14, Slice 85.5 design review round 3, accessibility nit 12): the boundary is "wider than 48rem"**

"At 48rem or wider" was one pixel off what is built: the picker, the resize handles and the grid's columns follow the
shell's narrow breakpoint, `(max-width: 48rem)`, which includes 768 px, so at exactly 768 px every placement is full
width and the picker is absent. The rule is "wider than 48rem"; the build is unchanged (moving only the picker to
`width < 48rem` would show it at 768 px over a canvas that cannot show a grid there).

**Amendment (2026-12-15, Slice 85.5 after Gate 2, owner request): flow only on mobile**

At Gate 2 the owner (Tyler) asked: "force flow layout only on mobile. having two items side by side on a vertical
screen makes them too thin." A probe of Kitchen in grid (spans 6, 6, 4, 4, 4, 8, 4, 12) at `4519673` found that a phone
held upright already showed one card a row (375, 390, 430, 600 and 768 px wide with touch: every viewport at or below
48rem drew each card full width, though the canvas still rendered as grid), but a tablet held upright did not: at
820 × 1180 touch the canvas beside the sidebar is 528 px, so two halves drew 256 px each and three thirds 165 px; at
1024 × 1366 touch, 358 and 233 px. Those are the "too thin" cards.

- *The rule:* the canvas **shows** flow, every placement full width, where `FLOW_ONLY_QUERY` matches
  (`canvas-chrome/display-mode.ts`): `(max-width: 48rem), (pointer: coarse) and (orientation: portrait)`.
  - The first half is the shell's narrow breakpoint (`SHELL_NARROW_BREAKPOINT`, the token every phone rule in the app
    uses, and the one this decision's Open question 1 already hid the picker below), so a phone held upright and a
    narrow desktop window behave as before.
  - The second half is a touch device held upright, whatever its width.
  - The pointer test is the **primary** pointer (`pointer: coarse`), not the app's touch query
    (`(hover: none), (any-pointer: coarse)`). A touchscreen laptop's primary pointer is fine, so a tall window on it
    keeps its grid. A phone or tablet's primary pointer is coarse.
  - `orientation: portrait` is the viewport's own shape (at least as tall as wide), so it changes when the device turns
    and when a split-screen pane is narrower than tall.
  - Options weighed: a width threshold alone (a breakpoint between 48rem and 75rem) also turned a desktop window of the
    same width to flow, which the request did not ask for, and missed a large tablet held upright. The
    canvas's own width (a container query) would follow the sidebar rather than the device. Neither matches "a vertical
    screen".
- *A display rule only.* `layoutMode()` (`canvasDisplayMode(stored, { gridEnabled, flowOnly })`) becomes `flow`; the
  project's stored `projectLayoutMode` and every placement's `columnSpan` are untouched. Nothing is written, no history
  step is recorded, and the same project is still grid on a desktop or a tablet turned to landscape.
- *The picker follows it.* This decision's phones rule (Open question 1 (a)) is widened rather than joined by a second
  mechanism: the picker shows where the viewport is **not** flow-only, so it is absent on a tablet held upright too. The
  Width tool, the Section menu's Width item, the resize handles and the grid's gap controls follow the displayed
  layout, so none shows there.
- *Rotation.* The query is watched (`flowOnlyViewport()`), so turning the device or resizing the window switches the
  display live. The switch lands at once, in the same frame as the viewport's own jump, with no View Transition or FLIP
  (the motion decision's "lands at once" kind, which reduced motion also gets); a first load never animates. If the
  switch hides the control that had focus, focus moves to the nearest control that shows. From the picker, that is
  the first card's first tool. From a card's Width tool or resize handle, it is that card's Width tool or else its
  first tool.
- *Moves.* The order is the reading order in both layouts, so the Section menu's Move up and Move down and their
  announcement ("Moved X to position 2 of 8.") mean the same thing while a stored grid shows as flow.

*Phone landscape (same day, follow-up).* As first built, a phone held sideways (844 × 390 with touch) was neither
narrow nor portrait, so it kept grid, with halves at 268 px and thirds at 173 px. "On mobile" includes a phone turned
sideways, and 173 px is the thinness the owner objected to, so a third clause was added:
`(pointer: coarse) and (max-height: 30rem)`.
- The bound is a new shared token, `PHONE_LANDSCAPE_MAX_HEIGHT` (`core/layout/breakpoints.ts`) and
  `$phone-landscape-height` (`styles/_breakpoints.scss`), both 30rem. The token lint checks that the two agree.
- 30rem is 480 px. Phones in landscape have viewports about 320 to 430 px tall (844 × 390, 932 × 430, less any browser
  bar), so 480 px covers them with a margin. The shortest tablet in landscape, an iPad mini, is 744 px tall, and the
  common ones are 768 to 1024 px, so they stay well clear and keep their grid. Any height between 480 and 744 px would
  also work; 30rem is the round value nearest the phones, so a short desktop-class touch window is the least likely to
  be caught.
- Height rather than width, because a phone held sideways is as wide as a small tablet (844 to 932 px) but much
  shorter than any tablet.

Confidence: medium. Unit cases in `display-mode.spec.ts` and `project-canvas.spec.ts` ("flow only on mobile"), and
journeys in `apps/e2e/container-layout.spec.ts` ("Flow only on mobile"): 390 and 820 × 1180 touch upright show flow at
full width with no picker; 1180 × 820 touch and 1440 mouse show grid; rotating switches live with focus kept and
nothing written.
