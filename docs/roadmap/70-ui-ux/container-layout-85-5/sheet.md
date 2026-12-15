# Slice 85.5 Gate 2: container layout pass

**Zero gate failures: the picker, the add-section and resize controls and the motion are built, the design review on
the built product signed them off, and nothing outside the canvas moved.** This is Tyler's Gate 2 sheet for
[Slice 85.5](../../completed/85.5-container-layout-pass.md), the container layout pass he asked for on 2026-12-14 before
85.4's real use. Before: `e56c93a` (85.4's Gate 2 build). After: `786cda7`, the slice's last product commit.
Captured on the 85.5 rig (4267/4371, headless Chromium, seed `empty.json` reset before each run).

## What needs deciding

Nothing beyond passing the gate. Passing it starts the combined real use (85.4 step 7a with 85.5's step 10): the three
seeds at 1440, 1024 mouse, 1024 touch, 375 and 320, with the emphasis on switching, adding, resizing and moving.

## What you asked for, and what is there

| You asked for | What is built |
|---|---|
| A subtle flow/grid picker at the top right, two icons | A two-segment toggle in a slim bar at the canvas's own top right: a list icon (Flow layout) and a grid icon (Grid layout), the pressed one on a raised thumb. Tooltips name each; one Tab stop, arrows move, Enter chooses. Hidden below 48rem (every card is full width there); shown disabled with its reason on an archived project. It replaces the development panel's switch. |
| Clean, professional add-section and resize controls, iterated with reviewers | Add section: a hairline with a small "+" chip between sections on hover, a ghost cell in a grid gap, and a quiet "Add section" button at the end; on touch, "Add section" pills. Resize: a slim bar on the card's end edge, quiet at rest, full ink on hover; dragging shows a column guide and a glass width badge ("8 of 12", "Half"); a keyboard slider; and a Width menu (toolbar tool and Section menu) for a single-pointer path. Narrow cards fold their tools into the Section button. Two Lab design rounds and four review passes on the built product. |
| Seamless animations; intuitive resize and move in both modes | The layout switch, keyboard and menu moves, width steps and Undo or Redo animate as View Transitions on the motion tokens (120, 180, 240 ms); a drag slides its neighbours and settles into a visible slot; a resize snaps column by column with a soft reveal; changes from elsewhere slide in by FLIP and wait for a gesture to end. Reduced motion lands every change at once. |

## Before and after

### The picker


### Add section


### Resize


### Move


### Narrow cards and touch


## Motion strips

Each strip is the real page slowed to 0.05× through the browser's animation clock, sampled on the wall clock (labels
are approximate animation time). Kitchen, 1440, unless marked.


## Measurements

| Check | Reading |
|---|---|
| K1, no layout shift outside the change | 0 px outside the change in every journey (the switch, keyboard and menu moves, pointer moves, resizes, Undo) |
| K2, frame timing (three runs each; the gate is longestBlocking ≤ 100 ms) | longestBlocking 0 ms at most in every run; the longest frame 96.3 ms (a switch's capture frame) |
| K3, reduced motion | Under reduced motion nothing slides, lifts, settles or snaps; every change lands in its first frame |
| K4, exact end state | 0 px against a reload after every animation; no inline transform left on a wrapper or a plate |
| K5, interruption | Two switches 50 ms apart, a key move during a switch and Escape mid-resize each end in the last choice, exactly |
| K6, durations are tokens | 120, 180 and 240 ms seen on the transitions (the motion tokens); `check-design-tokens.mjs` bans literal durations |

| Gesture (three runs) | longestBlocking, ms | Longest frame, ms | Frames over 50 ms | Frames sampled |
|---|---|---|---|---|
| Layout switch (View Transition) | 0 / 0 / 0 | 92.8 / 96.3 / 84.3 | 1 / 1 / 1 | 23 / 22 / 23 |
| Pointer move, flow | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 92 / 91 / 91 |
| Pointer move, grid | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 84 / 84 / 81 |
| Pointer resize, grid, 1440 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 40 / 40 / 37 |
| Pointer resize, grid, 1024 touch | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 49 / 43 / 44 |

A 0 means no frame reached the 50 ms that the browser's Long Animation Frames API reports. The switch's longest frame runs 80–100 ms on the rig's software renderer while the main thread is free (LoAF
blocking 0): a View Transition's capture frame. That is why the gate reads the blocking time (step 5's deviation);
headless timing is a guard, not a proof of feel, which real use is.

## The gate

`build-sheet.mjs --profile 85.5`: **0 gate failures** over 194 matrix pairs (194 cells: six seeds,
both themes, 1440, 1024 and 375). 50 canvas cells at 1440 and 1024 moved as they must (the canvas bar sits above
the first card); 50 cells may change and are reported (canvas cells at 375, Kitchen's loading and error states,
the Lab, the development panel and the state page that shows its controls). Every other cell held to 1 px: the
dashboards, Todos, Reflections, Archive, Settings, Calendar, Search, New project and the phone menu. No dialog,
drawer, toast or form over a canvas moved. In-word breaks: 0 in 236 swept cells (the matrix and its 320
run). No serious or critical axe node in the 320 run; no new axe node in the matrix. The container layout capture:
461 stills and 16 strips, none errored.

## Review rounds

| Round | On | Found | Fixed |
|---|---|---|---|
| 1 | The Lab's alternatives (A, B, C) | 2 blocking (drop the start-edge handle; tooltips per WCAG 1.4.13), 17 more | The one design: picker A, add section A, resize A; every item applied in steps 3–6b |
| 2 | The revised design and the motion spec | No blocking finding | Built as reviewed |
| 3 | The built product | 6 must-fix: the Escape rollback crossed itself, the snap ghosted a sibling and cut text, grid handles floated off short cards, the grip hint ran off the canvas, Timeline stacked letters, the light rest bar under 3:1 | Rollback in its own frame; row-changers fade, others slide, soft-edged reveal; handles as tall as their card; the hint inside the card; Timeline stacks; a 60 % light bar (4.5:1); plus 16 should-fixes |
| 3b | The fixes | 3 must-fix: a jump at the switch's end, a blink below a wrapping snap, a key move crossing glass | Rows no longer stretch mid-switch; only cards that change row and place fade; every canvas transition is solid |
| 3c | The fixes | 4 should-fix: a header ghost on a wrapping snap, the toast under the cards on Undo, cramped 4-column cards and "U…" at 800 px | The fade waits for the slide to clear; the toast rides above; narrow cards fold their tools; icon Undo and Redo |
| 3d | Sign-off | Motion and visuals signed off; 1 must-fix: keyboard focus lost on a folded card after Rename or a width change | Focus goes to the card's control that shows; a menu Move returns to the Section button; a 32 px "···" on a mouse |
| Step 9 | The code (correctness, simplification, docs) and the full e2e | A drop under a held change from elsewhere could land one place off; a failed layout choice could repaint another project's layout; a rename overlapping a layout choice could flip it back; the full e2e caught a scroll during a pointer move (autoscroll, the wheel) throwing in CDK, so the lifted card drifted from the pointer | All four fixed, tests first; small duplications removed |

## Deviations and skipped nits

- **The end "Add section" is 36 px**, as tall as the picker's track, beside the app's 32 and 40 px buttons. The gate's
  two-button-heights census lists it as an exception rather than failing it.
- **The fold threshold** is about 218 px of card, not 200, so a 4-column card at 950 px folds too.
- **Gate 2's timing gate reads blocking time**, not frame length (above).
- **The picker is in the initial bundle**, not a canvas chunk as the plan's acceptance check put it: the project canvas
  itself loads with the app, so the picker comes with it. The initial total, 1,072.86 kB, stays under the 1,150 kB
  limit.
- **Not done, by decision:** the slot peeks about 10 px at lift (CDK's drag threshold); the grid gap shows under the
  pointer right after a drop (inherent to ordered spans); no reveal for a change from elsewhere (the slide reads well);
  no dwell tip on pointer hover (the Width tool covers it); 6-column header tools still wrap at 1024 mouse; a burst of
  move keys is one Undo step per landed move; no display floor for 4-column cards under 200 px.

## Checks

| Check | Result |
|---|---|
| Web unit (`ng test`) | 2219 / 2219 (130 files) |
| Full e2e (`playwright test -c .local-cloud.config.ts`) at the after commit | 631 / 632; the one failure (`comb-fixes-2` J12, a 30 s timeout under load) passed alone twice and in the run before, so a flake |
| `pnpm lint` (with `docs:check`), `pnpm docs:site:build`, `pnpm storybook:build` | Green |
| The four acceptance scripts (`acceptance`, `agent-acceptance`, `mcp-acceptance`, `live-acceptance`) | All pass, one at a time |
| Build, initial total | 1,072.86 kB (1,000.82 kB at `e56c93a`; the limit is 1,150 kB) |

## Images

| Image | Source (under `apps/e2e/ux-output/`, git-ignored) |
|---|---|
| `picker-before.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/container-layout/product-kitchen-flow-current-top-right-1440-light.png` |
| `picker-after.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-kitchen-flow-current-top-right-1440-light.png` |
| `picker-hover.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-kitchen-flow-current-picker-hover-unpressed-1440-light.png` |
| `picker-dark.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-picker-focus-unpressed-1440-dark.png` |
| `picker-read-only.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-read-only-current-picker-hover-1440-light.png` |
| `add-before.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/container-layout/product-kitchen-flow-current-hover-between-1440-light.png` (crop 240, 0, 1440, 900) |
| `add-after.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-kitchen-flow-current-hover-between-1440-light.png` (crop 240, 0, 1440, 900) |
| `gap-after.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-hover-gap-1440-light.png` (crop 240, 0, 1440, 900) |
| `end-after.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-kitchen-flow-current-hover-end-1440-light.png` (crop 240, 0, 1440, 900) |
| `resize-before.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/container-layout/product-launch-grid-current-hover-resize-1440-light.png` (crop 240, 0, 1440, 900) |
| `resize-after.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-hover-resize-1440-light.png` (crop 240, 0, 1440, 900) |
| `resize-drag.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-drag-resize-1440-light.png` (crop 240, 0, 1440, 900) |
| `resize-key.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-kitchen-flow-current-keyboard-resize-1440-light.png` (crop 240, 0, 1440, 900) |
| `resize-menu.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-width-menu-1440-light.png` (crop 240, 0, 1440, 900) |
| `move-before.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/container-layout/product-launch-grid-current-drag-move-1440-light.png` (crop 240, 0, 1440, 900) |
| `move-after.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-drag-move-1440-light.png` (crop 240, 0, 1440, 900) |
| `move-hint.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-grip-hint-1440-light.png` (crop 240, 0, 1440, 900) |
| `narrow-rest.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-4col-rest-800-light.png` |
| `narrow-menu.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-4col-section-menu-800-light.png` |
| `touch-before.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/container-layout/product-launch-grid-current-rest-1024t-light.png` (crop 240, 0, 1024, 768) |
| `touch-after.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-launch-grid-current-rest-1024t-light.png` (crop 240, 0, 1024, 768) |
| `phone-before.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/container-layout/product-kitchen-flow-current-rest-375t-light.png` |
| `phone-after.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/product-kitchen-flow-current-rest-375t-light.png` |
| `strip-switch.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/frames/switch-flow-to-grid-1440-light.png` |
| `strip-undo.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/frames/undo-switch-1440-dark.png` |
| `strip-key.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/frames/keyboard-move-grid-1440-light.png` |
| `strip-drag.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/frames/drag-move-grid-1440-light.png` |
| `strip-snap.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/frames/resize-snap-1440-light.png` |
| `strip-snap-touch.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/frames/resize-snap-1024t-dark.png` |
| `strip-escape.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/frames/escape-rollback-1440-dark.png` |
| `strip-elsewhere.png` | `786cda76b631c36571aabb9d1f7aa067a57363d7/container-layout/frames/change-from-elsewhere-1440-light.png` |
