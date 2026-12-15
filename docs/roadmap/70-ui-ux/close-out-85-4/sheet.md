# Slice 85.4 Gate 2: close-out fixes

**Zero gate failures: every routed record's "after" shows its expected outcome, and nothing outside the four fixes
moved.** This is the owner's Gate 2 sheet for [Slice 85.4](../../completed/85.4-close-out-fixes.md), which fixes the 11
S2 records the targeted close-out left open (with two joined S2 records and one S3 anchor), so the UI/UX overhaul can
close at 0 open S2. Zero gate failures does not mean visual acceptance: that is the owner's call below.

- **Pages:** the published sheet is https://claude.ai/artifact/M8cu963maKcDwCzNJbFnDP (private).
- **Before:** `CX` = `cb37f558033e4cb5c1921e097ee061eb9573b713` (85.3's measured commit; the product had not
  changed when 85.4 started), its matrix and 320 run. The new `task-remove-feedback` context's before was captured
  on this slice's rig at `49f9f7b`.
- **After:** `e56c93a41e5c15c8427bc3a7f89ade1159c2168e` (step 6's commit: every fix and the review's three fixes in), on the Slice 85.4 rig (web 4266, host 4368,
  `.prototype/ux-slice85-4.json` from `empty.json`), checked by `build-sheet.mjs --profile 85.4`.
- **What Gate 2 asks:** pass the sheet, or name the pairs or [choices](#choices-the-owner-can-overturn) to overturn.
  After Gate 2 come real use, the live re-check of the 14 routed ids and the guards (steps 7a and 7b), then the close.

## Gate summary

| Check | Result |
|---|---|
| Matrix pairs | 194 of 194, all captured; 60 Must or May change cells (movement reported), the rest held to no change |
| Gate failures | **0** |
| Must change cells that had to move | 16 of 16 moved: the history row at 375 in the three cells with a step to undo (the removal, a collapse, a layout change), the Lab at 375, and the two pages at 1440 and 375 |
| In-word breaks | 236 cells swept (the whole after matrix and its 320 run; the matrix sweep is new at this sheet): **0** after, 1 before (CX's one: the 320 removal toast) |
| 320 run | 42 of 42 cells captured; the page and every scroll region fit 320 px (now gated; at CX the Lab scrolled sideways) |
| Serious or critical axe | **0** in the after matrix (194 cells, both themes), **0** in the 320 run (42), **0** on the 4 `task-remove-feedback` frames |
| `task-remove-feedback` | 4 of 4 pairs pass (light and dark, 375 and 320): no sideways scroll, no console error, no serious axe |
| Census exceptions (reported) | 40: the hidden native date picker (16; Slice 85.2 R22) and Archive’s inline origin-path links (24; Slice 81 Q14 (a)) |
| Console errors | 12 in the after matrix, the same cells and count as CX (the deliberate error and refused states) |

## The records, before and after

Each row is a routed record. "Shown" means the after capture shows the record's expected outcome; the live re-check
at `CY` (after Gate 2) decides each verdict.

| Record | Sev | Expected outcome (the record's words) | Fix | On the sheet |
|---|---|---|---|---|
| C85-L3-001 | S2 | Before pressing Undo a user can see which change it will reverse, on every device | RU: below 48rem the label wraps and is never cut | **shown** |
| CO85-001 | S2 | The toast's message reads as whole words at every supported width; the actions make room for it | RT: the narrow toast's actions wrap under a message narrower than 7rem | **shown** |
| L1-024 | S2 | At phone width the two columns stack and nothing scrolls sideways | RL | **shown** |
| C82-L1-003 | S2 | On a phone, the controls and previews can be read within the same viewport width | RL | **shown** |
| C82-L2-010 | S2 | On a phone the Design Lab lets the user see its live previews as well as its controls | RL | **shown** |
| C82-L3-006 | S2 | The live previews can be read with the controls in the phone viewport, or their continuation is apparent | RL: Go to specimens | **shown** |
| C82-L4-007 | S2 | The live component examples and their alternative states fit on screen as I scroll through the lab on a phone | RL | **shown** |
| C82-L5-011 | S2 | Users can read and operate ordinary component specimens in a phone-width layout with vertical scrolling | RL | **shown** |
| C82-L7-008 | S2 | The controls and the live examples they affect are legible in the phone viewport | RL | **shown** |
| L7-011 | S2 | Top-level navigation entries lead to something usable | RP: Calendar and Search leave the navigation until built | **shown** |
| C82-L7-005 | S2 | Primary navigation communicates whether those workspace tools are available before users follow the links | RP | **shown** |
| C85-L7-004 (joins C82-L7-005) | S2 | Anything not built yet is either absent or plainly marked as not available | RP | **shown** |
| C85-L6-001 (joins C82-L6-016) | S2 | The pages tell a user, in ordinary words, that the place is not ready yet | RP: the shared unavailable page, plain words | **shown** |
| C82-L6-016 | S3 | Users can understand each feature's availability in ordinary language without the build schedule | RP | **shown** |

C85-L4-011 (S3, the same defect as CO85-001) is read with RT and not re-decided. C85-L3-002 (S3, Redo's "Nothing to
redo" cut at the phone width) is outside the slice; RU's wrap now shows it whole (see the 375 pair), and the
re-check notes it, as the plan says.

### RT: the removal toast at 320 (CO85-001)

The toast's actions wrap under the message when the message would be narrower than its minimum
(`--toast-message-min-inline-size`, 7rem). A three-action toast is 98 px tall at 320 and 375; the Progress toast
(Undo and Dismiss) stays one row of 70 px; a failed write's View details stays in the message.


The new `task-remove-feedback` context (a task removal: Undo, Open archive, Dismiss), before and after:


### RU: the history row on the phone (C85-L3-001)

Below 48rem a step too long to sit beside Redo takes the history row's width and Redo moves under it, so the row is
one 44 px control taller while a step exists (the header grows 48 px). With nothing to undo it is one 44 px row, as
before. "Undo: Removed the Markdown section" is one line at 375 and two at 320; a 60-character task title's step
takes three. At 1440 and 1024 nothing changes: one line, cut at the label's width.


Every other project cell at 375 with a step to undo changes the same way, and only those: `kitchen-collapsed` and
`kitchen-grid` (light and dark) are Must change cells and moved; every project cell at 375 with nothing to undo is
held and did not move.


### RL: the Design Lab at phone width (7 records)

Below 48rem the Lab is one column: the token rail first (no longer sticky), with **Go to specimens** under its title
(it scrolls to the catalogue and moves focus there), then the catalogue. Main fits the viewport at 375 and 320 (it
scrolled 246 px sideways at CX); every control and panel is inside it. At 1440 the two columns are unchanged.


### RP: Calendar and Search (L7-011, C82-L7-005, C85-L7-004, C85-L6-001, C82-L6-016)

The two entries leave the workspace navigation until Slices 18 and 21 build them. Every workspace-level cell's
sidebar (and the phone drawer) loses those two rows; project-level sidebars are unchanged.


`/calendar` and `/search` still resolve, to the shared unavailable page (as not-found does): the place's name, one
plain sentence, and Go to Home. No navigation item is current there, Home included. The titles stay "Calendar" and
"Search".


## What else moved, and what held

- **Reported movement** (60 cells): the Must change cells above; every workspace-level cell's sidebar at
  1440 and 1024 (the six dashboards at both, Calendar, Search, Settings, AI & Agents, Archived projects, the two
  `/prototype` pages, the development panel, New project and the unknown route at 1440), checked to differ only
  inside the sidebar; the phone menu and New project at 375 (the open drawer).
- **The Lab at 1440** moved for one reason: its Navigation specimen renders the real sidebar, which lost two rows,
  so the specimens after it start higher (86 px, and 156 px past the second specimen that renders it). Nothing in the Lab's own layout changed at 1440.
- **Held cells with a closed drawer** (24 workspace-level cells at 375): the closed drawer's tree is in the
  page, so its two rows are set aside and reported; every other control in those cells is gated and held.
- **Held:** every project cell at 1440 and 1024; every project-level sidebar; every project cell at 375 with nothing
  to undo; `prototype-state`'s and the unknown route's pages; the toast at 1440.

## Deviations from the plan

1. **RU took the stacked fallback** (step 2). Beside Redo, Undo had 228 px at 375 and 182 px at 320, and the long
   title's step took four lines, more than the plan's three. So a step too long to sit beside Redo takes the row and
   Redo moves under it; with nothing to undo the row stays one row (an always-on stack pushed the first task below
   the fold at 375).
2. **RT's token is 7rem** (the plan allowed 6 to 8rem): the Progress toast stays one row and no word breaks.
3. **The Lab's padding drops to 0, not to a "phone gutter token"** (step 3): none exists; the workspace's own gutter
   is the one gutter, as on every page, so the column is 327 px at 375 and 272 px at 320, not step 0's 343 and 288.
4. **Two Lab specimens needed fitting, not one** (step 3): the Controls panel's list-row buttons now wrap their meta,
   and the Section frames panel's half-width frame takes the full width below 48rem, as the product canvas does.
5. **Go to specimens scrolls and focuses the catalogue itself** (step 3): the app's `<base href="/">` sends a bare
   `#fragment` link to the root, so the link prevents the default navigation. Since step 6 it is
   `routerLink="." fragment="design-lab-specimens"`, so a new tab or a copied link opens the Lab, and the URL takes
   the fragment on a click.
6. **JP reaches the two pages by Go to Home and the browser's Back** (step 4): no in-app link leads to them any more.
7. **The sheet profile was tightened** (step 5): the after matrix is swept for in-word breaks, not only the 320 run;
   the Lab's 375 cells and the whole 320 run joined the sideways-scroll census; project cells at 375 with nothing to undo are held, and the
   two others with a step (`kitchen-collapsed`, `kitchen-grid`) must move; the development panel and New project
   joined the workspace-level sidebar cells; held workspace-level cells at 375 set aside only their closed drawer's
   tree; and 85.2's hidden date picker exception carries.
8. **The 320 run was captured three times** (step 5): twice the removal frame was taken while the removal was still
   saving ("Undo: saving a change…"), because `networkidle` was already reached when the write began, so it could
   not show RU at 320. The capture now waits for the history row to settle (`apps/e2e/ux/capture.ts`, test code
   only, uncommitted at capture time, so both indexes say `capturedWorkingTree`); the third run is the sheet's. All
   three had 0 in-word breaks and 0 serious axe. One matrix frame had the same race (`kitchen-collapsed-dark-375`),
   so the matrix's 12 cells with a history step (the removal, the collapse and the layout change, at 1440 and 375)
   were captured again with the wait. The rest of the matrix is the first run.
9. **CX's light phone-menu frame shows the drawer closed**, so the drawer pair above is the dark one.
10. **Step 6's review fixed three things, tests first, and the whole sheet was captured again at `e56c93a41e5c15c8427bc3a7f89ade1159c2168e`**:
    a long unbroken word in Redo's step (a URL as a task title) pushed Redo past the history row at 375 and 320, so
    Redo is now capped at the row (`calc-size()`) and the word breaks inside its label (JU); Go to specimens' link
    now resolves to the Lab route (above); and a toast message long enough to scroll inside the toast's cap (about
    330 characters in a narrow mouse window) was a scroll area with nothing focusable (axe
    `scrollable-region-focusable`, serious), so the message is a tab stop while it scrolls (JT). None of the three
    shows in a matrix cell's pixels: the matrix's titles are short.

## Choices the owner can overturn

Each was taken under the owner's standing answer ("go with recommended otherwise"). Gate 2 can overturn any of them;
the slice then changes the fix and re-captures before the re-check.

| # | Choice taken | The alternative | Why this one |
|---|---|---|---|
| 1 | **RU:** the phone history row stacks Undo over Redo while a step is too long to share the row | Keep them side by side and let Undo's label wrap to four lines | Readable in two lines at most for ordinary steps; no row with nothing to undo grows |
| 2 | **RT:** the narrow toast's actions wrap under the message (7rem minimum) | Move Open archive into the message as a link (as View details was) | Every three-action toast is fixed, and actions stay buttons in the same place on every device |
| 3 | **RL:** the Lab stacks below 48rem, with Go to specimens (Open question 2 (a)) | (b) the rail behind a closed "Design tokens" disclosure; (c) a "needs a wider screen" page | (b) hides the knobs a phone user came to try; (c) leaves the 7 records open |
| 4 | **RP:** Calendar and Search leave the navigation until built (Open question 3 (a)) | (b) keep them, muted, marked "Not built yet"; (c) build minimal versions now | (b) keeps two entries that lead nowhere; (c) is Slices 18 and 21's work |
| 5 | **RP's words:** "There is no workspace calendar yet. Each task shows its due date on its project's page." and "There is no workspace search yet. Your projects are listed in the sidebar." | Other words | Plain, no slice or § numbers, and each says where to look instead |
| 6 | **RP:** no navigation item is current on `/calendar` and `/search`, Home included; §23 and the navigation-tree decision say so | Mark Home current there | A place the tree does not hold marks none, as not-found already did |
| 7 | **C82-L6-016 (S3)** closes with C85-L6-001 (Open question 5 (a)) | Leave it open by decision | Its whole defect was the two pages' words, which are gone |
| 8 | **The close re-measures open S2 only**; the other criteria carry from CX, with axe over the touched cells, T05 and the T07 re-walks as guards (Open question 6 (a)) | Re-measure axe and core tasks too | What the owner accepted at 85.3; the guards still catch a regression |

## Evidence

- Gate report: `build-sheet.mjs --profile 85.4` over `apps/e2e/ux-output/e56c93a41e5c15c8427bc3a7f89ade1159c2168e` (and `…-w320`) against CX, with
  `--context-before apps/e2e/ux-output/49f9f7b104be94946005cf2ba9ddc645622b3956` (git-ignored, in the container).
- The fixes' journeys: `apps/e2e/close-out-fixes.spec.ts` (JU, JT, JL, JP), each seen failing first.

## Images

| Image | Source frame (under `apps/e2e/ux-output/`) |
|---|---|
| `rt-320-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713-w320/kitchen-remove-feedback-light-320.png` |
| `rt-320-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e-w320/kitchen-remove-feedback-light-320.png` |
| `task-320-before.png` | `49f9f7b104be94946005cf2ba9ddc645622b3956/comb/task-remove-feedback-dark-320.png` |
| `task-320-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/comb/task-remove-feedback-dark-320.png` |
| `task-375-before.png` | `49f9f7b104be94946005cf2ba9ddc645622b3956/comb/task-remove-feedback-light-375.png` |
| `task-375-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/comb/task-remove-feedback-light-375.png` |
| `ru-375-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713/kitchen-remove-feedback-light-375.png` (crop 0, 0, 375, 420) |
| `ru-375-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/kitchen-remove-feedback-light-375.png` (crop 0, 0, 375, 420) |
| `ru-320-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713-w320/kitchen-remove-feedback-light-320.png` (crop 0, 0, 320, 400) |
| `ru-320-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e-w320/kitchen-remove-feedback-light-320.png` (crop 0, 0, 320, 400) |
| `ru-collapsed-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713/kitchen-collapsed-light-375.png` (crop 0, 0, 375, 420) |
| `ru-collapsed-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/kitchen-collapsed-light-375.png` (crop 0, 0, 375, 420) |
| `rl-375-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713/prototype-design-light-375.png` |
| `rl-375-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/prototype-design-light-375.png` |
| `rl-375-catalogue.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/prototype-design-light-375.scroll-0-3.png` |
| `rl-320-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e-w320/prototype-design-light-320.png` |
| `rp-dash-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713/nested-projects-dashboard-light-1440.png` (crop 0, 0, 720, 520) |
| `rp-dash-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/nested-projects-dashboard-light-1440.png` (crop 0, 0, 720, 520) |
| `rp-menu-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713/phone-menu-dark-375.png` |
| `rp-menu-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/phone-menu-dark-375.png` |
| `rp-cal-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713/calendar-light-1440.png` (crop 0, 0, 1100, 460) |
| `rp-cal-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/calendar-light-1440.png` (crop 0, 0, 1100, 460) |
| `rp-search-before.png` | `cb37f558033e4cb5c1921e097ee061eb9573b713/search-dark-375.png` (crop 0, 0, 375, 420) |
| `rp-search-after.png` | `e56c93a41e5c15c8427bc3a7f89ade1159c2168e/search-dark-375.png` (crop 0, 0, 375, 420) |
