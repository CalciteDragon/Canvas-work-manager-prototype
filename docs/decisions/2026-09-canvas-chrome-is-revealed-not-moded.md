# Canvas chrome is revealed in place, not gated by an editing mode

**Question**

How can ordinary project work stay visually calm while section and shortcut organization is
available at the canvas, including for keyboard and touch users? §31–§32 previously put layout
controls behind Edit Layout Mode.

**Options tested**

- *Keep every control permanently visible*: rejected. It restores the crowded headers that
  motivated the approved direction.
- *Keep a separate Edit Layout Mode*: rejected. It makes creation and organization unavailable
  until a user changes modes and preserves redundant mode state in the page.
- *Reveal reserved controls on hover and keyboard focus*: chosen. The frame keeps space for
  controls so revealing them does not shift content.
- *Use hover-only controls everywhere*: rejected. Hoverless and coarse-pointer devices need the
  controls to stay visible and usable.

**What we learned**

The frame can reveal controls through inherited custom properties without changing its layout.
Hover and focus reveal them on pointer-capable desktop devices; `hover: none` and
`any-pointer: coarse` expose them by default. Insertion affordances, resize handles and grip
interactions become inert during a drag so overlays do not intercept the sorter. Keyboard
movement uses the grip; keyboard resize previews supported spans and commits on Enter or blur,
while Escape cancels.

Resize is optimistic because width is immediately visible and reflows the canvas. Failure restores
only `columnSpan`, leaving concurrent placement order, title and other state intact. Rename and
dialog writes use result-returning callbacks: the owning frame or dialog can preserve the typed
value, remain open and show the failure instead of treating a failed write as success.

**Current decision**

There is no separate Edit Layout Mode. Section and shortcut controls are reserved in their frames,
revealed on hover or focus, and remain visible on hoverless or coarse-pointer devices. Their
reveal does not shift content; overlays and handles are inert during a drag. Keyboard users can
move placements and resize them, with resize preview committed by Enter or blur and canceled by
Escape.

Resizing snaps to 4, 6, 8 or 12 columns and optimistically updates only the placement span. A
failed save restores only the previous span and reports the error. Rename is an inline title
control with a promise-returning callback; failure keeps the edit available for correction or
retry. Creation dialogs likewise consume result-returning callbacks, own pending and error state,
and preserve entered values on failure. Type-specific settings remain available through a compact
icon only when the section type declares an inspector.

Root Home offers shortcut creation in the contextual dialog. Shortcut removal affects its
placement only, and the source content remains read-only. Archive recovery stays outside canvas
chrome: **Open archive** is in the project More menu on root and nested work routes, even when the
Archive tab is disabled.

Three interaction details are deliberately fixed for this slice:

- Keyboard resize previews with arrow keys and commits on Enter or blur, matching inline rename;
  Escape cancels without a write.
- Grid insertion uses a before-item target plus targets in available gaps, rather than a
  row-spanning line that cannot represent an in-row position.
- Rename reports failure through a promise-returning frame callback, rather than adding separate
  per-section pending and error inputs.

**Confidence**

Medium-high. The design removes mode state while preserving discoverable controls across pointer
types and keyboard use. Browser, keyboard and touch verification with realistic mixed-width
content remains the evidence for whether the controls are discoverable enough.

**Revisit when**

A realistic Home canvas shows that hover-revealed insertion is not discoverable, or a keyboard or
touch user cannot complete the same organization tasks. Also revisit optimistic span rollback if
it overwrites unrelated state under concurrent writes.

**Amended, 2026-09-13.** A move also depends on the complete combined placement order: its
requested position is shared by sections and shortcuts. If Home cannot read its shortcuts, the
canvas withholds insertion, disables pointer movement and marks its keyboard grips unavailable
until the order is complete. That prevents a sections-only view from writing an incorrect combined
position.

**Amended, 2026-09-13.** A shortcut write is in flight after a person chooses a source, so the
create dialog stays in shortcut mode and disables Back, Cancel and Escape until the request settles.
Success closes the dialog; refusal leaves the picker and its error visible. This avoids implying
that a write was canceled when the host may already have committed it.

**Amended, 2026-09-13 (post-closure browser review).** Driving the running app found that the
reveal had never worked on a pointer device: the canvas wrapper also bound the two reveal custom
properties as inline styles, which outrank the stylesheet's `:hover`, `:focus-within` and touch
rules, so controls stayed transparent (automated visibility checks ignore opacity). The inline
bindings are gone. Three details of the decision are now explicit:

- An insertion line and plus reveal when their own gap target is hovered or focused, not whenever
  the section below is hovered; hover-less and coarse-pointer devices still show them.
- Each resize handle straddles its own frame border, half in the gap and half over the frame's
  padding. A handle that reached across the whole gap was covered by the next grid item's start
  handle, so dragging a section's right edge resized its neighbour. The handle's button shrinks
  to the handle's width, so it no longer widens the scrollable workspace; the canvas's end padding
  holds the trailing plus so the navigation column stays pinned when the canvas is scrolled to the
  bottom.
- Escape cancels a pointer resize wherever focus is, because the pressed handle never takes focus.
  A grip that cannot move swallows only its move keys, so Tab still leaves it; Enter or Escape on
  an inline rename returns focus to the title.

**Amended, 2026-09-13 (follow-up).** The resize handle's end edge is an ARIA `slider` with
`aria-valuenow`, `aria-valuemin`, `aria-valuemax` and a "*n* of 12 columns" value text, rather
than a `<button>` carrying value attributes a button may not have; PageUp and PageDown step like
the arrows. The start edge is a pointer-only grip outside the tab order and the accessibility
tree. Rich Text fits its height to its content in script — on typing, on a saved-text change and
on a width change — instead of CSS `field-sizing: content`, so Flow resizing reflows in every
browser, not only Chromium.

**Amended, 2026-10-14 (Slice 70 Gate 1).** Only the at-rest emphasis is reopened. Under principle 5 of the [Depth direction](2026-10-frosted-glass-depth-direction.md), section tools and insertion stay visible at low emphasis at rest on pointer devices and rise on hover or focus, and adding a section is a persistent affordance. The evidence: insertion appears only inside a 16 px gap, and only the top strip of its plus is clickable (W1-017, W1-018, L3-001). The reserved space, the no-mode rule and touch behaviour stand.

**Amended, 2026-10-20 (Slice 76, accepted recommendations).**
[Quiet section chrome](2026-10-section-chrome-is-quiet-at-rest.md) applies the same low rest
emphasis to touch, superseding the touch exception above. The reserved slot and no-mode rule
stand. A plain heading names the section; Rename is a separate tool, with a mouse-or-pen
primary title click as an additional path. Enter or Escape returns focus to Rename, superseding
the 2026-09-13 title-focus sentence. A toolbar has one Tab stop and Left/Right/Home/End roving;
the Move grip now uses Up/Down only. Rename keeps its result callback; collapse adds per-frame
pending and error inputs and becomes optimistic with an owed read for uncertain failures.

The persistent Add a section is outside the drop list. Every painted insertion mark is inside
its button's hit area. End resize reaches half the gap outward and one padding inward, while
start retains its original width and straddle, visible only on item hover or focus. This also
removes start's full rest visibility on coarse-pointer tablets; end keeps the keyboard path.
The old end-overlay padding is removed. All insertion controls are inert while sorting.

**Amended, 2026-12-02 (Slice 82.3, R6).** Add a section's "Add shortcut" corner button is replaced by a visible
"What to add" choice ([decision](2026-12-add-a-section-offers-a-shortcut-choice.md)).

**Amended, 2026-12-14 (Slice 85.5, step 4, design review rounds 1 and 2).** The start-edge resize grip is removed in
both layouts on every pointer: dragging it moved the end edge, which read as broken. One handle remains, on the end
edge, quiet at rest (about 3.5:1) and full ink while its card is hovered or holds focus; its touch target is 44 px
(40 px at the canvas's end edge, where the gutter is narrower). While a resize runs every other handle and insertion
point hides, and the resized card's header tools fade, returning on commit or cancel; a column guide beneath the
cards and a span badge name the width in the layout's words (flow fractions, grid "*n* of 12"), and the polite live
region clears before each announcement so a repeated sentence is read again. The handle's keyboard description shows
as a tooltip on keyboard focus only; it is hoverable and Escape hides it, after first cancelling a pending width
(WCAG 1.4.13). Dragging is not the only way to set a width (WCAG 2.5.7): a **Width** tool after Move opens the four
widths as a menu of radio items on a fine pointer, and on touch the Section menu holds the same choice as a submenu;
a choice commits through the resize's own path, so it is one undoable resize. Insertion is design A: a hairline with
a 24 px chip between rows, a dashed ghost cell in a grid gap (hover or focus only on a fine pointer), and on touch a
44 px row with a 32 px pill clear of the cards and no grid-gap controls. The no-mode rule, the reserved slot and the
inert-while-sorting rule stand.
