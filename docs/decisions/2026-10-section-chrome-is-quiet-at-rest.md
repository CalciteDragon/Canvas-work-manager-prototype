# Section chrome is quiet at rest on every device

**Question**

How can canvas organization stay discoverable without competing with its content, and how
should a section name and a collapse action answer keyboard, pointer and touch users?

**Options tested**

- Hover-only tools and insertion hid the available actions. Permanently full-strength touch
  controls made the phone louder than the desktop.
- A title button named “Rename X” named both the heading and its region as a command.
- Separate tool stops cost five Tab presses before content. Removing only the title stop
  would leave four.
- A wider resize target on both edges would recreate the neighbouring-handle overlap.

**What we learned**

The accepted plan's baseline has five chrome stops before content and six per section.
Collapse waits for the write response. Whole-record responses can overwrite pending collapse
or width intent, so field optimism must be reapplied wherever a placement enters state.

**Current decision**

The user accepted all eight recommendations on 2026-10-20. Tools and small insertion marks
stay visible at a Lab-adjustable rest opacity on pointer and touch. Hover, focus and press
raise tools to full emphasis. Canvas Remove ink is muted until interaction; global danger
tools keep their existing treatment. A labelled “Add a section” follows the drop list, and
the entire painted insertion plus belongs to its button. Sorting hides and suspends both.

A plain level-2 heading names the region and starts at the content edge. Rename is a
tool after Collapse and Move; only a mouse or pen primary click on the title also opens it. The field is prefilled and
selected. An unchanged save, including an untitled section's exact derived default, writes
nothing; clearing still removes the override. Enter and Escape return focus to Rename, blur
preserves the destination, and failure keeps the draft. Default names remain unchanged;
L6-010 and W1-028 belong to redesign slice 9.

Each frame has one toolbar stop, with Left/Right wrapping and Home/End selecting tools.
Any focus entry updates its active tool. The Move grip uses Up/Down in both layouts.
Shortcuts have Collapse, Move and unlink Remove, plus an explicit Read-only cue; unknown
sections have Move and Remove. The end resize handle persists at rest, reaching half the gap
outward and one frame padding inward. Start keeps its original straddle and appears on hover
or focus, including on coarse-pointer tablets. Narrow layouts hide resize and grid-gap marks.

Collapse paints immediately, carries frame `aria-busy` while pending, and records the usual
history receipt. Pending `collapsed` and `columnSpan` fields survive whole-record answers.
A refusal restores only the last confirmed field and reports the action and reason on its
frame, linked from Collapse. `unreachable`, `internal_error` and `invalid_response` also owe
one quiet read because the write may have committed. A confirming read clears the error;
an unchanged read keeps it. A new toggle, navigation or generation clears it too.

**Confidence**

The behavior is covered by component and store assertions; browser geometry, timing and
visual evidence are the Gate 2 checks in [slice 76](../roadmap/completed/76-section-chrome.md).
Gate 2 acceptance remains pending.

**Revisit when**

Real use finds the quiet tools too faint, toolbar navigation unexpected, or a placement's
concurrent writes repaint an older intent. Inert shortcut rows belong to redesign slice 6;
the project header's independent left edge belongs to slice 7.

**Amended 2026-10-21 — Gate 2 accepted.** The user accepted slice 76's before/after sheet.
Its completed record contains the measurements, verification limits and deferred findings;
the quiet chrome direction is accepted.

**Amended, 2026-11-26 — Gate 3 accepted.** On touch, section insertion has a visible label, and users have a readable way to identify section tools before they act. Quiet desktop chrome stays. See [Gate 3](../roadmap/70-ui-ux/comb-82/gate3.md#gate-3-answers).

**Amended, 2026-12-01 — Slice 82.2 builds the Gate 3 answer.** Under the app's touch query
(`(hover: none), (any-pointer: coarse)`), each insertion control shows "Add section" beside its plus,
and the control before a section takes its own row in the flow; each section and shortcut tool shows
its word (Collapse or Expand, Move, Rename, Settings, Remove) under its icon, and the tools rest at
full opacity so the words meet 4.5:1. The words are `aria-hidden`; each tool's name already begins
with its word. A fine pointer keeps the quiet rest. After a removal paints, the canvas sets
`data-removal-settling` and every removal control ignores the pointer until it moves 8 px from where
it was pressed, or 700 ms pass, so a second click lands on nothing
([Slice 82.2](../roadmap/completed/82.2-comb-fixes-continued.md), C82-W1-004).

**Amended, 2026-12-02 — Slice 82.2 Gate 2.** The user asked for the section tools in the order
Collapse, Move, Rename, Settings, Remove. Collapse is now the toolbar's first stop in every frame,
editable or read-only, and Remove stays last. Shortcuts keep Collapse, Move, Remove.

**Amended, 2026-12-07 — Slice 85 Gate 3 (owner decision, answer 6 (a)).** Quiet at rest must still be visible: a section tool's icon at rest meets 3:1 against its backing (WCAG 1.4.11, non-text contrast). The second §8 comb measured the icon at rest at 2.48:1 in light at 1440 (C85-L5-002, still open as C82-W2-003), and the Design Lab's specimen of the same treatment fails axe `color-contrast` at 375 and 320 (26 `.tool__word` nodes, 3.64:1 and 3.56:1). Slice 85.1 raises the at-rest opacity in the product and in the Lab's specimen together, so the scaffolding stays inside the axe criterion and passes. Tools still rest quieter than on hover or focus, and touch keeps full opacity with its words ([Gate 3](../roadmap/70-ui-ux/comb-85/gate3.md#gate-3-answers)).

**Built, 2026-12-07 — Slice 85.1 RX.** `--canvas-chrome-rest-opacity` is `0.7`, the lowest step of 0.05 at which the icon at rest meets 3:1 on paint in both themes (measured at 1440 on Kitchen's first tool, its strongest pixel against the same pixel with the icon hidden: light 3.04:1, dark 4.41:1; at 0.55 it was 2.30:1 and 3.24:1; 0.65 gave light 2.75:1). The insertion point's rest opacity follows the same token. The Design Lab's section specimen rests its tools at full opacity on touch (since R8 the product draws one Section menu there instead; the specimen keeps the labelled row, a §67 divergence), so its words meet 4.5:1, and axe on `/prototype/design` at 375 and 320 in both themes has no serious or critical result (`apps/e2e/comb-fixes-85.spec.ts` JX).

**Amended, 2026-12-07 — on touch the tools are one labelled menu (Slice 85.1 R8, Open question 2 (a)).** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions). The second comb found the phone's 44 px row of five labelled tools and an accent "Add section" line between every pair of sections pushed the first task off the first screen (C85-L1-006, W2-012, L2-031), and Move answered only a drag (W2-011). Under the touch query each section's and shortcut's tool row is one **Section** button (the `more` glyph and the word "Section", 44 px, named "Section tools for &lt;name&gt;") at the heading's end. Its menu names every tool in words before it acts, which keeps the Gate 3 touch rule: Collapse or Expand, Move up, Move down, Rename, Settings, Remove (a shortcut: Collapse, Move up, Move down, Remove). Move up and Move down take the canvas's keyboard move, so they record the same history step and announce the new position; an unavailable item stays focusable with its reason in words ("Already first"). On touch the item itself never drags; the grip stays on fine pointers. Insertion lines between sections step back to the muted ink in a 24 px band whose 44 px hit area overlaps the gap; the last one keeps its row. Desktop (a fine pointer) is unchanged. The menu is an auto popover with the F1 guard. Covered by `project-section-frame.spec.ts`, `shortcut-frame.spec.ts`, `project-canvas.spec.ts` and `apps/e2e/comb-fixes-85.spec.ts` J8.

**Amended, 2026-12-16.** Restore separate section header icons instead of the Section menu, including in narrow cards. Keep readable accessible names, wrapping, and touch-sized targets. Restore the drag grip for mouse and touch, and keep its keyboard movement.

**Amended, 2026-12-30 (Calva backlog chunk 1) — the end Add section shows at rest.** The owner's backlog asked
for an Add section button at the bottom of the last section and reported that it showed up inconsistently. On
hover-capable devices the persistent end button waited at zero opacity until the pointer reached its own spot. It
now shows at rest on every pointer, a little below the last section. The insertion marks between sections keep
their proximity reveal.
