# The layout switch is a picker on the canvas, not a development-panel control

**Question**

§28 said to switch a project's `projectLayoutMode` "from the development panel". Since PR #12 (2026-12-04) removed
the "Flow layout / Grid layout" card from above every canvas, the panel's Layout mode control (Ctrl/Cmd+Shift+D) was
the only product-adjacent way to switch, and the owner asked on 2026-12-14 for flow and grid to be "easily switched
between with a subtle picker in the top right that has two icons for each layout". Where does the switch live, when
is it offered, and what happens to the panel's control? (§27, §28; [Slice 85.5](../roadmap/active/85.5-container-layout-pass.md)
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
