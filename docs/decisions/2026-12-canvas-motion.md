# Canvas motion: View Transitions for one's own discrete changes, FLIP for the rest, nothing under reduced motion

**Question**

The owner asked on 2026-12-14 for "seamless animations, and intuitive UX for resizing and moving sections in both
modes". The canvas animated nothing: a layout switch, a move, a resize, Undo and Redo, and changes from elsewhere all
repainted in one frame. Which technique animates which change, how do changes that reach the canvas through its inputs
and the store (Undo, Redo, another tab, an agent) animate, what happens during a gesture, and what does reduced motion
mean? (§27; [Slice 85.5](../roadmap/completed/85.5-container-layout-pass.md), Design M, Open question 6, steps 0 and 5.)

**Options tested**

- *View Transitions for everything* (rejected): step 0's spike found that during a same-document View Transition every
  press is hit-tested to `<html>` and lost (`::view-transition { pointer-events: none }` does not help), and a
  transition started mid-drag stalls CDK's grid sort. A change that arrives on its own would swallow a press that lands
  in its 180 ms.
- *FLIP for everything* (rejected for one's own discrete changes): a FLIP of the wrappers cannot animate a size change
  without scaling text, and in grid it feeds its own motion back into CDK's `elementFromPoint` sort (18 sorts instead
  of 1 in the spike).
- *View Transitions for one's own discrete changes with no gesture running, FLIP for changes from elsewhere and inside
  gestures* (chosen).
- *Plain View Transition groups* (rejected): they escape `main.workspace`'s scroll clip and paint over the top bar.
  Nested groups (the workspace named only while a transition runs, placements `view-transition-group: nearest`, the
  workspace's children clipped) keep everything inside.
- *A cross-fade of a resized placement's two images* (rejected): text doubles for the transition. Only the new image
  shows, at its own size from the top-left, clipped by its moving group.

**What we learned**

- `startViewTransition` must own the DOM update, so the canvas renders from a *displayed copy* of its layout (mode,
  order, each span), and a state-keyed effect hands every change to `CanvasMotion`; inside the update callback the
  canvas sets the copy and calls `detectChanges()` (zoneless and OnPush both work).
- `ScrollHold`'s `ResizeObserver` correction lands after the transition captured the new state, so the working
  placement's group slid 120 px and snapped back; the hold's `check()` is called at the end of the update callback.
- A custom property computes to its unresolved text, so FLIP resolves `--duration-*` through a probe's
  `transition-duration`.
- In the product (Kitchen at 1440, the e2e build) a switch's long frame is the transition's capture frame: 57–120 ms of
  frame time with a Long Animation Frame `blockingDuration` of 0 ms on the rig's software renderer; the update callback's
  script is 9–13 ms.
- Two pointer presses 50 ms apart cannot both land on the picker (the second is lost during the first transition), so
  K5's "two switches 50 ms apart" is a keyboard case: keys reach the focused element during a transition. A pointer
  press within a switch's 240 ms is lost; that window is accepted.

**Current decision**

`CanvasMotion` (`apps/web/src/app/features/projects/canvas-chrome/canvas-motion.ts`, provided by `ProjectCanvas`)
owns every canvas animation, and `ProjectCanvas`'s state-keyed entry classifies each layout change:
- **At once, no motion:** a first render, a page change or a refused move's re-mount, an add or a remove, a gesture's
  own result (a pointer drop, a pointer resize's release, Enter or blur on a keyboard resize, which the preview already
  showed), and any change while a gesture (a CDK drag or a pointer resize) runs. Step 6a and 6b hold a change from
  elsewhere that arrives mid-gesture until it ends, and animate pointer snaps and drops with FLIP.
- **View Transition (the person's own discrete change):** the picker's switch and its Undo and Redo on `--duration-slow`
  (240 ms; design review round 2, item 7); a keyboard or Section-menu move, the Width menu, Undo and Redo of those and
  a keyboard resize's Escape on `--duration-base`; each keyboard resize step on `--duration-fast`. Undo and Redo count
  as one's own while the header's step is in flight and for 1.5 s after it answers. During a switch the cards keep
  their DOM stacking order, their header tools fade (and come back on their own opacity transition), and the canvas
  holds the larger of its old and new heights until the switch ends. The root and the workspace show their new state
  at once (a cross-fade doubled the header's history label); placements' groups move and resize on `--ease-out`.
  `moveWithKeyboard` restores focus after the transition's `updateCallbackDone`. Names exist only while one of the
  canvas's transitions runs (`html[data-canvas-motion]`, `view-transition-name: match-element`), so CDK's clones never
  duplicate one; the rules are global (`apps/web/src/styles/_canvas-motion.scss`).
- **FLIP (a change from elsewhere):** another tab, an agent, a refresh or a failed write's rollback: each wrapper is
  inverted to where it was and plays home on `--duration-base`, so hit testing stays live and a press during it lands
  (Open question 6 (a), with the technique step 0 chose).
- **Skips:** a change that arrives while one runs skips the running one to its end; a gesture's start does too. Without
  `document.startViewTransition` a discrete change takes the FLIP path.
- **Reduced motion:** under `prefers-reduced-motion: reduce` no View Transition and no FLIP starts: every change lands
  in one frame. The picker's thumb and the handle's bar have no moving transition there; colour and opacity fades keep
  the 80 ms cap.
- **Durations are tokens:** `check-design-tokens.mjs` fails a literal duration in a `transition` or `animation` value
  anywhere in the app (K6), and FLIP reads the token through a probe.

**Confidence**

Medium: unit cases in `canvas-motion.spec.ts` and `project-canvas.spec.ts` (motion), and journeys in
`apps/e2e/container-layout.spec.ts` (J1's Undo, J4's switch, K5, K3, the keyboard and menu moves, the keyboard resize,
the Width menu, a change from elsewhere) with K1–K6. Headless timing is a guard, not a proof of feel; real use is.

**Revisit when**

Real use finds a switch's 240 ms too slow or a lost press during it noticeable, Undo of a change made long before reads
as someone else's (FLIP) instead of one's own, a browser without nested View Transition groups matters, or the
flow-vs-grid experiment picks one layout.

**Amendment (2026-12-14, Slice 85.5 step 6a): pointer move, and the held change**

- *Held, not landed:* a change from elsewhere that arrives while a gesture runs (a CDK drag, a pointer resize) is no
  longer applied at once. `CanvasMotion` holds it (only the latest: each carries the canvas's current target), and plays it by
  FLIP after the gesture ends and the canvas has rendered, unless a change that lands at once first supersedes it (the
  gesture's own result, a drop's order or a release's width, which carries the held one with it), and never in a View
  Transition. An add or a remove still lands at once, and so does the person's own discrete change under a gesture
  (Undo, or a key move, while a drop settles): its focus waits for the new DOM. The grip's key move itself waits for
  the drag and its settle to end, because CDK holds the dragged wrapper out of the list until then. A FLIP that was
  skipped before it rendered starts nothing.
- *Flow's sort:* CDK moves the siblings and the slot with transforms, which slide on a CSS transition on
  `--duration-fast` (`.section-canvas--flow.cdk-drop-list-dragging > .section-canvas__item`).
- *Grid's sort:* CDK's mixed strategy moves DOM nodes and finds its target with `elementFromPoint`, so each wrapper
  keeps its layout box and the pointer (its children take none while it sorts) and its inner plate (the card, class
  `section-canvas__plate`) slides by FLIP on `--duration-fast` (`trackSort`, `slidePlates`, `endSort`), starting from
  where it shows if it is still sliding. Step 0's wrapper FLIP sorted 18 times instead of once and landed one place
  short; the journey checks that a drop lands where the slot showed.
- *The drop settles* on CDK's own preview animation onto the slot in both layouts (a `transform` transition on
  `--duration-base` under `.cdk-drag-animating`), not a FLIP: in grid the slot already holds the final place, because
  the sort moved it there. The plan's "FLIP in grid" for the settle was not needed.
- *The lift* scales the preview's plate (not the preview, whose box CDK measures for its boundary: a scaled full-width
  card is wider than the canvas and was shifted sideways), on `--duration-fast`.
- *The boundary* is the canvas's inline extent with no block bound: CDK sorts by the clamped point, so a boundary at the
  canvas's bottom kept a tall card's grip out of a short last placement and its slot unreachable. The workspace is a
  CDK scrollable (`cdkScrollable` on `main.workspace`), so a drag near its edge autoscrolls it, and CDK's cached
  positions follow its scroll.
- *Reduced motion:* no sibling slide, plate slide, lift scale or settle; the slot still shows.


**Amendment (2026-12-14, Slice 85.5 step 6b): pointer resize**

- *The snap is the gesture, so it renders at once:* `CanvasMotion.snap` applies a pointer resize's new width and calls
  `detectChanges()` before anything animates (never held, never in a View Transition), then slides each plate whose card
  moved from where it showed (a running snap's offset and reveal included) on `--duration-fast`. The wrappers keep
  their layout boxes and never animate; the handle's pointer math reads only the canvas's width, so nothing the motion
  does feeds back into it. The resized plate's growth is revealed by a `clip-path` inset from its old size (a FLIP of
  width would rewrap its text every frame and move the rows below while their own FLIP ran); a narrower card shows its
  new width at once while what follows slides. Every handle's bar, and the resized card's span badge, slides with its
  card's end edge; the handle's target does not, so a press at its new place lands while the bar is still sliding.
- *Rollback:* Escape and a cancelled pointer put the width back through the same path on `--duration-base`. A failed
  save's rollback reaches the canvas from the store, as a change from elsewhere: a FLIP of the wrappers on
  `--duration-base`. With no latency (the development panel's failure injection at 0 ms) the save's optimistic paint
  and its rollback can land in the same frame, so the release shows the old width with no motion; a real failure
  answers after a round trip, and the journey uses 300 ms.
- *Release:* the release's own width lands at once with no motion (the last snap showed it; a snap still running
  settles, since an instant run leaves snaps alone), and a change from elsewhere held during the resize lands with it,
  or plays by FLIP after the release when nothing was written.
- *Reduced motion:* nothing slides or is revealed; each snap, Escape and the release land in the first frame. K3's
  census counts a `clip-path` animation as movement.

**Amendment (2026-12-14, Slice 85.5 step 7, design review round 3): no glass card crosses another**

- *Snap and rollback:* a card whose row changes (its row counted by the distinct tops of the cards; in flow each card is
  its own row) no longer slides between rows under the others' translucent glass: it and its edge chrome fade in at the
  new place (`opacity`, on `--duration-fast` whatever the snap's pace). A card that stays in its row still slides on the
  snap's pace. The resized card's growth is revealed through a soft edge: a two-layer mask (end edge and
  bottom, `mask-composite: intersect`, 64 px of outset with `mask-clip: no-clip` so the shadow and focus ring stay
  whole) whose 40 px feather sits over the old edge and whose size grows to the new one. A rounded clip was tried first
  (`inset(0 … round var(--radius-lg))`); the re-capture showed it still cut a row's meta mid-word at the old edge
  ("Due 18 Sep 202"), so the reveal dissolves the growth in instead (item 2a's fallback). A
  narrower card shows its width at once and its edge chrome jumps with the edge. `CanvasMotion.snap` returns a promise
  that settles when its animations have finished.
- *Escape's rollback:* the handle drops its dragging state before the rollback renders (the bar's drag look keys on
  `.is-dragging` only, not `:active`, since the button is still held), and the rollback renders the resize's end (guide,
  badge, the other handles) in the same frame. The resized card stays raised (`section-canvas__item--raised`, now apart
  from `--resizing`) until its last snap or rollback has finished.
- *View Transitions:* an item that moves up is marked `data-motion-rising` for the transition's length, which gives its
  group a lower layer (`view-transition-class: placement rising`), so a card rising into a row passes beneath the cards
  that stay. During a layout switch the cards are solid (`--plane-sheet-solid`, no backdrop blur) until it has
  finished, so no snapshot shows another card through its glass. The grid grip's hint is hidden while any canvas View
  Transition runs.
- *Key moves:* a move key pressed while that placement's move is pending is queued; the queued presses' net move runs
  as one more move (one write, one View Transition) once the pending one has landed and focus is back on the grip.

**Amendment (2026-12-14, Slice 85.5 step 7, design review round 3b): solid while anything moves, no end jump**

- *The switch's end:* the grid's rows pack at the top (`align-content: start`). The canvas's height is held at flow's
  taller height while the switch runs; with the default alignment that free space stretched the grid's auto rows, so
  the new image showed every row low (33 px for the second row, more further down) and they jumped up when the hold
  let go. A journey now compares the placements' boxes when the transition is ready with the settled ones.
- *Snap and rollback:* only a card whose row *and* inline place change fades in (it would cross under the others); a
  card that only moves up or down a row (a full-width card pushed down by a wrap) slides, so one wrap no longer blinks
  the whole lower canvas. The fading card is stacked above the sliding ones, so for the first part of its fade the
  card sliding beneath shows through it.
- *Solid while moving:* every card a snap moves is solid (`--plane-sheet-solid`, no backdrop blur) until the snap has
  finished, and every card is solid while any canvas View Transition runs (a switch, a key or menu move, a keyboard
  resize step, Undo, Redo; keyed on `html[data-canvas-motion]`, not on the switch alone). The solid fill comes on at
  once; the glass returns over `--duration-fast` (its blur at once).
- *The reveal's feather* ends at the old edge, where the bar is, and finishes a feather past the new edge, so no row
  text shows beyond the sliding bar.
- *Escape:* the bar leaves the drag's accent in the frame the drag ends, with no transition, as on release.
- *Not done:* a queued burst of move keys is still one Undo step per landed write (the first move, then the queued net
  move: two for a quick burst). Each is a real, announced write; merging them would need the host's operation history
  to coalesce entries, not just the canvas.

**Amendment (2026-12-14, Slice 85.5 step 7, design review round 3c): the fade waits, the toast rides above**

- *A wrapping snap's fade waits for its box to clear:* for 2–3 frames the card sliding down a row (Reflections) showed
  its header through the card fading in where it had been (Progress at 40–60 %). The fading card now waits, held at
  opacity 0 (`fill: backwards`), until every card sliding through its new box has left it, then fades on
  `--duration-fast`. The wait is computed per snap from the slides' boxes (each edge moves linearly, so the overlap is
  one span of the move) and turned into time on the slides' easing, capped at `--duration-fast`: the slide comes first,
  then the card fades into empty space. Of the two options the review offered, this one (rather than an opaque plate
  first and the content after) reads as cause, then effect, and needs no change to the cards' structure. A journey
  checks every frame at 1440 and 1024 touch: no sliding card's box over a card between 5 % and 95 % faded in.
- *The reveal's feather ends at the card's moving edge:* the end edge's ramp to transparent now ends at the card's
  edge as it moves (the end keyframe's mask ends at the new edge), which is just inside the bar in the gap, so no faded
  text shows past the sliding bar (3b's keyframe ran a feather past the new edge: about 15 px of faded text past the
  bar late in the reveal). The last frames show the end of a row's text a little faded until the reveal ends; the
  bottom edge, which has no bar, still ends a feather past the new bottom.
- *The toast during a canvas transition:* the toast is a top-layer popover, so it was part of the root's image, which
  paints beneath the workspace's group and the cards nested in it: in the Undo of a switch a card slid over the toast,
  then the toast popped on top when the transition ended. While a canvas transition runs the open toast is its own
  group (`view-transition-name: canvas-toast`, outside the workspace, whose clip would cut it), on
  `--z-canvas-motion-toast` above the workspace's group, with no animation and its new state at once, as the root.
  `ToastSlot` keeps one toast open at a time, so the name is unique.
- *Not done:* the review's optional display floor (render span 4 as 6 where a 4-column card would be under about
  200 px) is not taken; the narrow card's header folds instead (the canvas decision's round 3c amendment in the spec,
  §27).


**Amendment (2026-12-16, Slice 95).** Grid targets use the pickup layout and a small dead band at row and column boundaries. The dashed placeholder still repacks the cards to show the actual result, but that repacking cannot change the targets. Outside release cancels; Flow keeps CDK's vertical sort. Hover outlines tint the existing card border softly on the fast motion token.
