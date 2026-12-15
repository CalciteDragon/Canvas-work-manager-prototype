<!-- completed-record id="81" closed="2026-11-24" summary="One sidebar tree replaces the project column, with one current item, a back-chevron and a pencil menu (page settings, Add workstream, also in More); the phone has one Menu and a drawer with no Close; breadcrumbs, document titles, a skip link and one h1; 932.25 kB under the unchanged 1,150 kB ceiling; T08 +1 accepted, T10 the known dead end, Open question 20 (a); real use on nested-projects and busy-week in three modes plus MCP fixed one defect; Gate 2 accepted" -->
# Slice 81 — One navigation tree

**State (2026-11-24):** **Gate 2 passed on 2026-11-24** (the user reviewed the sheet at `52d6918`: 194 pairs, zero gate failures, bundle 932.12 kB). Open question 20 was delegated by the user to the supervisor, who chose **(a)**: J7 stays a height check (`header.project-header` ≤ 203 px); the end edges go in the Outcome; no more phone-header work. The user asked to keep moving so the weekly Claude limit is used before the next reset. **Step 15 is done and the slice is complete** (session S81S15; see the Outcome): real use on `nested-projects` and `busy-week` at 1440 mouse, 1440 keyboard and 375 touch, plus MCP `create_project` under Kitchen; one fix, `18efc35`; bundle **932.25 kB**. Earlier (2026-11-21): **Step 14 (review) is done; the slice stops for Gate 2** (session S81S14; bundle **932.12 kB**, ceiling 1,150 kB unchanged). *Reviews:* three cold reviewers over the slice's diff `1a0fb0d..HEAD` (correctness; spec and acceptance; boundaries and docs) and one over this step's own diff. Boundaries clean; nothing substantive on spec or acceptance. *Fixes:* `dbadbf7` (an unmatched `/projects/…` URL clears the place; the next project after a missing one publishes loading, not missing; a republished place keeps an ancestor closed by hand), `3526b18` (J4 compares the focus ring with the rest style; J9 names its stops; J5 checks More on Legacy shelving too; spec §26 and §31 wording; the umbrella's inventory; amendments to `one-navigation-tree`, `retiring-the-sub-projects-section`, `archived-pages-are-read-only`), `38178e1` (the own review: a re-created shell loading the same place keeps a closed ancestor closed; the first version of that fix stopped a direct load opening the ancestors, caught by `navigation-tree.spec.ts` and fixed with a unit test). *Verified:* the Acceptance item 3 list and every other spec green on `3526b18` (350 tests); on `38178e1`, `navigation-tree`, `phone-layout` and `work-navigation` (63) and the remaining 26 specs re-run (261 passed; one load flake, `lifts.spec.ts:161` light 375, passed alone in all four variants). *Re-capture:* the "after" matrix and contexts at `38178e1` (`apps/e2e/ux-output/38178e1…/`); sheet `apps/e2e/ux-output/slice81-sheet/index.html`, **194 pairs, 0 gate failures**; core tasks equal step 13's (T08 4, the accepted +1; T10 the known dead end). Trap: this machine had lost its Playwright browser cache; `pnpm exec playwright install chromium-headless-shell` in `apps/e2e` restored it. **Open question 20 waits for the user at Gate 2.** **Next: Gate 2 (the user reviews the sheet); then step 15.** Earlier: **Step 13 (docs sweep and sheet) is done** (session S81S13, `8d9b74f` sweep, `ecfce3b` sheet, and the review fix; bundle **931.78 kB**, unchanged; ceiling 1,150 kB unchanged). *Sweep:* spec §23 (a "Superseded in Slice 81" note on the column; the drawer's correction), §26, §27 and §69; dated amendments or "stays as written" notes on `route-focus-lands-lost-focus`, `project-workspaces-and-subproject-work-units`, `empty-workspace-offers-the-first-project` and `reactivating-under-an-archived-ancestor` (the rest already had theirs), the decisions index, the walkthrough (pages, not tabs), `web/why.md`, `web/projects/what.md`, `testing/{what,how}.md`, `goals.md`. *Sheet:* "after" matrix at `2e219ac`, 194/194 cells (`apps/e2e/ux-output/2e219acc…/`, halves `^[a-m]` 8.6 min and `^[n-z]` 5.3 min); `ux/navigation-tree-verification.ts` gains the Capture scope's runtime contexts (`navigation-tree-contexts.json`), run on both builds (the after ones at `2e219ac`); `build-sheet.mjs --profile 81` reads each cell's ARIA snapshot: the navigation region (top-level or in the open drawer) must change wherever rendered, every project header must change, the content below keeps its census except `NAV81_EXPECTED` (the plan's list, plus More's two mirrored items, Q15 (a)'s Parent toggle and page settings leaving the column); the column breadcrumb exception is retired and `link--inline` active. Sheet: `apps/e2e/ux-output/slice81-sheet/index.html`, **194 pairs, zero gate failures**, every Visual acceptance pair present. *Core tasks:* the before rerun equals step 0 exactly; after T01 2/16, T02 3/19 (baseline), T03 10/38, T04–T07, T09, T11, T12 at baseline, **T08 4 (the accepted +1)**, T10 the known dead end. `pnpm test` and `pnpm lint` green. Rerun: `cd apps/e2e && [UX_BEFORE=1a0fb0d98fb9c324e9db96dee2ab80f4778e24eb] pnpm exec playwright test --config ux/slice81.config.ts navigation-tree-verification.ts` (contexts and tasks), then `node ../../docs/roadmap/70-ui-ux/tooling/build-sheet.mjs <before> <after> slice81-sheet --profile 81` from `ux-output`. Open question 20 still waits for the user at Gate 2. **Next: step 14 (review: diff reviews, fixes, re-capture; stop for Gate 2).** Earlier: **Step 12 (journeys) is done** (session S81S12, `0834f9d` and its review fix; bundle **931.78 kB**; ceiling 1,150 kB unchanged): `apps/e2e/navigation-tree.spec.ts` holds J1–J12 (Acceptance item 4), the whole file at 1440 (`test.use`); J1, J4, J5, J6, J7 and J8 again at 375 by touch; J3, J5, J6 and J9 by keyboard (menus by arrow keys; `locator.press` is a key on the focused control); J5's refused create is a routed 500; J6 adds the live-frame case (Reflections toggled through the host API). One fix found by J7: at 375 touch Cabinets's three-step path wrapped and its header measured 209.5 px; a wrapped phone breadcrumb's rows are now `--space-1` apart (201.5 px; Q14 (a)'s 24 px between pills is horizontal and unchanged). Full e2e: every spec run in six chunks, all green; two load hangs (`phone-layout:99` light, `task-lifts:19`) passed alone. `pnpm test` and `pnpm lint` green. **Open question 20** (Q10's 203 px: the header's height, as J7 says and as measured, or its bottom edge, which is about 290 px on Cabinets) is for the user, at Gate 2 at the latest; it does not block step 13. **Next: step 13 (docs sweep and sheet).** Earlier: **Step 11 (titles, skip link, landmarks and headings) is done** (session S81S11, `34546ef` and its review fix; bundle **931.72 kB**; ceiling 1,150 kB unchanged): `core/shell/document-title.ts` (`DocumentTitle`, the `TitleStrategy` provided in `app.config.ts`; static `title`s in `app.routes.ts`; project routes from the ready place, a live rename included; a missing place by `missingReason`); "Skip to content" (`data-skip-link`) is `AppShell`'s first Tab stop, focusing `main#main-content`, inert behind the drawer; the dashboard is a `section`; the header's `h1` (`data-page-heading`, always the route landing) names the current page ("Todos" under "Home renovation › Todos"), `data-project-name` only when it shows the project; Todos, Archive and Reflections lose their own headings (Reflections' `h3`s are `h2`s), Archive's list is not a region; Q5 (d)'s sites (fallback notices, Archive origin paths, restore toasts, shortcut source line) use the project's name; spec §23 note and §26 correction; decisions `2026-11-document-titles-and-skip-link.md` and `2026-11-a-root-first-page-is-named-by-its-project.md`. E2E: all 29 specs run in chunks; locators moved from `#archive-page-title`/`#todos-heading` to `h1[data-page-heading]` and two Todos heading checks (`phone-layout`, `web.spec.ts:320`); load flakes `placement:130`, `task-lifts:89`, `phone-layout:217` passed alone. Not done here (step 12): J3/J12 journeys for the skip link and titles. **Next: step 12 (journeys).** Earlier: **Step 10 (breadcrumb and header) is done** (session S81S10, `7001b17` and its review fix; bundle **929.89 kB**, ceiling 1,150 kB unchanged): `shared/components/breadcrumb/` (themed pills, 44 px on touch, `ButtonBorder` under forced colours; an `inline` variant with `.link--inline` content links), its story and the Lab's `breadcrumb` panel; the project header draws the shell's `headerPath` above the name (none on a root's first page, "Home renovation › Todos" on its other pages, the ancestors on a workstream), its inline padding is a section frame's (L1-006: icon on the sections' icon edge, 281 px at 1440), and below 48rem Undo, Redo and More stay on the name row while the description and facts fold behind "Details" (measured at 375 touch: Cabinets 178 px, root 136, Todos 188; budget 203); Settings children show "Settings › …"; Archive's origin is the inline path, every project a link; the census exception for `link--inline` is in `build-sheet.mjs`, activated by profile 81 at step 13. Decision amendments: header history controls, actionable archive. E2E: every spec run in chunks; fixed `primitives.spec.ts:80` (still expected step 9's removed drawer Close), `empty-archived-editing.spec.ts:338` (the taller header pushed the dragged row below 720 px) and the origin locator in `todos.spec.ts`; three hangs under load (`navigation-tree`, `section-edit-undo:141`) passed alone. Trap: a load spike can stretch a chunk to tens of minutes; rerun a failure alone before believing it. Interim: Todos's header shows the breadcrumb over the project-name `h1` until step 11's Q6 (i). **Next: step 11.** Earlier: **Step 9 (the phone pattern) is done** (session S81S9, `7f6650f` and its review fix; bundle **923.96 kB**, ceiling 1,150 kB unchanged): the drawer has no visible Close; the tree's action row is its top row (44 px at drawer width with any pointer, `_controls.scss`); its last Tab stop is "Close navigation" (`data-shell-drawer-dismiss`), visually hidden until focused; it opens with the current item scrolled into view; it wears the lift's plane, blur, shadow and entrance (the sidebar's `--plane-pane-*` are handed the lift's), keeping `--z-navigation` above `--z-lift`. `phone-layout.spec.ts`'s Close cases moved to it; `navigation-tree.spec.ts` gains J7's drawer part (the breadcrumb and header height are step 10's); the phone decision is amended. Trap: Garden's link is named "Garden Completed" (status word). Found at HEAD before this step: `feedback.spec.ts`'s "Cross-owner write" rows still expected step 7's removed "Open …" action; fixed here (§77). **Next: step 10 (breadcrumb and header).** Earlier: **Step 8 verified empty** (session S81S8, no code change; bundle still **922.84 kB**): the column, `project-page-navigation.*`, `project-work-item.*`, `ProjectColumnFocusRequest`, `toggleNavigation` and `focusColumnTarget` are gone from code and architecture docs; the only remaining `app-project-page-navigation` mentions are the shell spec's absence assertion and the null-tolerant selectors of earlier slices' audit rigs (`ux/depth-`, `objects-`, `feedback-verification.ts`), which match nothing and are left alone. **Next: step 9 (the phone pattern).** **Step 7 is done** (`6ad95a3`, `7c4e86b`; bundle **922.84 kB**, ceiling 1,150 kB unchanged): a new workstream opens with its `h1` focused and "Created Pantry under Kitchen."; the toast's committed Undo returns to the parent (Q13 (b)). **Next: step 8 is empty (moved into step 6), so the next session starts step 9 (the phone pattern).** Earlier: Open question 19 was answered by the bundle audit session (920.76 kB before step 7). Audit: [`bundle-audit-2026-11.md`](../70-ui-ux/bundle-audit-2026-11.md); `9320be1` (Zod imported as a namespace, 1,149.73 → 917.04 kB, with `scripts/check-zod-imports.mjs` in the contracts and web lints), `eee3f85` (lazy routes prefetched, +2.06 kB), then the review's fixes (every `@defer (when …)` prefetches on idle, +1.66 kB; the Zod lint covers subpaths and re-exports); full `pnpm e2e` 299/299 on `eee3f85`, the touched specs green after the fixes; [decision](../../decisions/2026-11-on-demand-loading-and-prefetch.md). Step 7's Parent default (Q15 (a)) is committed; the rest is still parked in `git stash@{0}`. Step 6 (lifts move, with step 8's column deletion brought forward per Open question 18 (a)) is done. Step 5 is done. Plan accepted on 2026-11-09 with Q1 (a), Q2 (a),
Q3 (a), Q12 (a), Q13 (b) and Q15 (a); Q4–Q11, Q14 and Q16 are answered at the pick after step 2. Plan review: six cold rounds (`ba4a454` … `af3f373`)
plus two on the acceptance amendment. `CURRENT_SLICE = 81` is `14ea6ec`. Done in step 0:
- *Rig* (`d3aa6d7`): `apps/e2e/ux/slice81.config.ts` (4257/4357, `.prototype/ux-slice81.json`, seeded from
  `prototype/seeds/empty.json`); `ux/navigation-tree-verification.ts` with only the core-task test; `navLocators`
  in `ux/tasks.ts` (gear and Add workstream keyed on `UX_BEFORE`; "after" names per J5/J6, made exact at step 3),
  used by `capture.ts`; T02 skips "Choose Kitchen as parent" when Parent already shows it; `kitchen-collapsed`
  scoped to `main`. Line citations elsewhere in this plan (`capture.ts:34`, `:48`, `:169`, `tasks.ts:117`) refer
  to `1a0fb0d`; they are now `capture.ts:35`, `:50`, `:171` and `tasks.ts:129`.
- *Baseline:* built in a temporary worktree at `1a0fb0d` (the accepted plan's commit), copied to
  `apps/e2e/ux-output/slice81-baseline-web/` (git-ignored), worktree removed. Initial total **1,139.37 kB**.
- *"Before" capture:* `UX_BEFORE=1a0fb0d98fb9c324e9db96dee2ab80f4778e24eb` into
  `apps/e2e/ux-output/1a0fb0d98fb9c324e9db96dee2ab80f4778e24eb/`: 194/194 matrix cells captured (two halves,
  `UX_MATCH='^[a-m]'` 5.7 min and `'^[n-z]'` 7.4 min). Core-task counts (clicks/keystrokes): T01 2/16, T02 3/19,
  T03 10/38, T04 1/0, T05 2/0, T06 2/16, T07 3/0, T08 3/0, T09 1/0, T11 1/0, T12 1/0; T10 blocked as in every
  earlier baseline (no Connect agent control; slice 8). These equal Slice 79's recorded counts.
- *Q12 (a) fallbacks measured* (temporary `app.routes.ts` change, reverted): lazy `/settings` **1,137.10 kB**
  (−2.27 kB; chunk 2.62 kB); lazy `/settings` and `/search` **1,136.00 kB** (−3.37 kB in all).
- *Trap:* Playwright's headless shell was missing; `pnpm exec playwright install chromium` fixed it.
- *Rerun recipe:* `cd apps/e2e && UX_BEFORE=<sha> pnpm exec playwright test --config ux/slice81.config.ts
  navigation-tree-verification.ts` (tasks), and `capture.ts` with `UX_MATCH` halves (merge into `index.json`).
- *Finding re-check:* all in-scope ids reproduce; L2-012, L2-016, L1-006 and `note-2026-10-15-004` only in
  part (Findings closed, "Step 0's re-check"). None is "closed earlier".
- *Review* (one cold reviewer over `1a0fb0d..faa6ae9`): no substantive findings. Minor, fixed: the core-task test
  allows T10's dead end only at "Find Connect agent control"; `testing/how.md` says an "after" run fails until the
  tree's "Pages of Home renovation…" exists (T08 and `kitchen-page-settings`). Noted: Acceptance item 6's "no dead
  end" is read against the baseline, where T10 is already a dead end (slice 8's); the click comparison is step 13's.
**Step 0 is complete** (bundle 1,139.37 kB, no web code). Done in step 1 (`3d2e64d` specimens, rig, probe and docs; `ad4570d` review fixes):
- *Specimens:* `/prototype/navigation/:option` (`loadComponent`; `app.routes.spec.ts` counts it) loads
  `prototype/navigation-alternatives/`: `NavigationAlternativesPage` (the layer, `inert` on the shell's top bar
  and sidebar, skip link, stand-in header with breadcrumb, Q6 (i) `h1`, Q10's Details fold at 375, three frames,
  phone Menu and drawer, one lift), `SpecimenModel` (parses `at`; current chain and root pages through the
  gateway interface; rows from `ShellStore`), `SpecimenTree` (rows in `keys=links` or `keys=tree`), and
  `OptionA`, `OptionB`, `OptionC` + `OptionCTabs`. Query: `at`, `keys`, `home=a|b|c|d` (Q5, default d),
  `q16=a|b|c` (default b; a and c read no pages), `menu=open` (drawer open on load, for captures).
  Data attributes for step 2's measurements: `data-specimen-nav`, `-header`, `-heading`, `-breadcrumb`,
  `-page-tabs` (C), `-first-content`, `-skip-link`, `-menu`, `-lift`, `-action="page-settings|add-workstream|new-project"`.
- *Smoke spec:* `navigation-alternatives-page.spec.ts` (7 cases: one per option, C's tab row and `location`,
  the treeview's one tab stop, the root-labelled controls, a project read landing after leaving marks nothing).
- *Rig:* `apps/e2e/ux/slice81-alternatives.config.ts` (4257/4357, `.prototype/ux-slice81-alternatives.json`,
  serves `apps/web/dist/web/browser`, so build first) and `ux/navigation-alternatives.ts`: a browser smoke
  (every option × keyboard model over nested-projects) and the probe. Run: `pnpm --filter web build`, then
  `cd apps/e2e && pnpm exec playwright test --config ux/slice81-alternatives.config.ts`. Step 2 adds captures here.
  The probe asserts its findings, so a Chromium that changes them fails the probe and step 6's mechanism is re-checked.
- *Probe (Chromium 151.0.7922.34; `ux-output/slice81-alternatives/popover-probe.json`):* `showPopover({ source })`
  sets the implicit anchor, but the initial `position-anchor` is **`normal`**, under which `.lift--popover`'s
  `anchor()` ignores it and the lift falls to the viewport corner (this is Slice 73's invoker trap too); with
  `position-anchor: auto` it sits under the opener. The `source` is **not** exempt from light dismiss: a pointer
  press on the opener closes the lift and its click reopens it. A `commandfor` + `command="toggle-popover"`
  invoker is exempt and anchors the same way. The specimen uses `source` + `position-anchor: auto` + a
  remembered pointer press. R2's "keeps the light-dismiss exemption" is therefore wrong; step 3 picks step 6's
  mechanism (R2, "Probe result").
- *Bundle:* initial **1,139.85 kB** (+0.48 kB: the route entry, 0.17 kB in `main`, and 0.34 kB of export names
  in a shared initial chunk for eager symbols the lazy chunk reuses). The specimen chunk is lazy (45.49 kB raw).
  It returns to the baseline when step 3 deletes the route. R1's "adds nothing" is corrected.
- *Traps:* the alternatives rig serves the last build, so rebuild after any web change; `cdkTrapFocusAutoCapture`
  grabs focus at init even while the trap is off (not used); `(pointerdown.capture)` is not an Angular event
  modifier (a native capture listener is used).
**Step 1 is complete.** Done in step 2 (`b0626b7` rig, sheet and summary; `ea12164` review fixes):
- *Sheet:* `apps/e2e/ux-output/slice81-alternatives/index.html` (git-ignored): **68 comparison rows × 3 options**
  (11 contexts × light/dark × 1440, 375 Menu closed, 375 Menu open; `renovation-root` also at 1024), 204 option
  captures plus four panels (Q4, Q5, Q16, forced colours), 224 images. Measurements in the sheet and in
  `slice81-alternatives/measurements.json`; identical over three runs. Each context capture also carries its own
  axe scan and (at 375) small targets: none under 44 px; `color-contrast` only on the muted archived rows in B and C.
- *Rig:* `ux/navigation-alternatives.ts` gains `captures`, `measurements` and `sheet index` tests (the whole file,
  5 tests, 3.2 min); `docs/roadmap/70-ui-ux/tooling/build-navigation-alternatives.mjs` writes the sheet and fails on
  a row missing an option, a context missing a view, or missing measurements (`node --test
  …/build-navigation-alternatives.test.mjs`, 5 cases). Run: `pnpm --filter
  web build`; `cd apps/e2e && pnpm exec playwright test --config ux/slice81-alternatives.config.ts`; then the builder.
- *Summary:* [`slice81-navigation.md`](../70-ui-ux/alternatives/slice81-navigation.md) recommends **A with Q4 (a)**.
  Each of Q4–Q11, Q14 and Q16 has an "After the specimens" line below; every recommendation stands, Q5 adds "or
  (a) if C", and Q10 adds placing history and More on the name row at 375 (the folded header still ends at 34 %).
- *Bundle:* no web code changed; initial **1,139.85 kB** (step 1's figure, rebuilt).
- *Traps:* archiving a root through the host API needs `archiveWorkstreamIds` for its live workstreams (409
  otherwise); a "Loading" row can appear after the first settled check, so every capture re-asserts it is gone;
  `--grep measurements` also matches a test whose title says "measurement", hence the "sheet index" title.
**Step 2 is complete.** The user picked **B** on 2026-11-10, with decisions 2–4 and Q4–Q11, Q14, Q16 (R1's Outcome). Done in step 3 (`a05a9b8` pick, plan, deletions; `75a4b11` review fixes):
- *Plan:* rewritten for B (Revisions, "Step 3"): pencil "Edit project" menu + More for page settings and Add workstream,
  back-chevron, themed breadcrumb pills, drawer without Close (a focus-visible "Close navigation" as the last Tab
  stop), popover anchored to the menu's button with `position-anchor: auto`, no `root-pages.ts` (Q16 under B).
  **T08 rises by one click** (3 → 4), accepted in Done when as a cost of decision 3.
- *Decision:* `2026-10-one-navigation-tree.md` amended (2026-11-10); the summary `slice81-navigation.md` records the pick.
  The other decision amendments land in the steps that change the behaviour (Documentation table).
- *Deleted:* the `/prototype/navigation/:option` route, `prototype/navigation-alternatives/`, `ux/navigation-alternatives.ts`,
  `ux/slice81-alternatives.config.ts`, `build-navigation-alternatives.mjs` and its test (all at `ea12164`); the
  prototype-tooling docs. The sheet output stays git-ignored in `ux-output/slice81-alternatives/`.
- *Review:* one cold reviewer over `a05a9b8` (3 substantive, 5 minor; all fixed in `75a4b11`, Revisions
  "Step 3"). Trap for step 5/9: `menuKeys` does not stop Escape, and the drawer closes on any Escape that reaches it.
  The bundle estimate for B now reaches about 1,148.7 kB, so Q12 (a)'s lazy `/settings` may be needed (pre-approved).
- *Bundle:* initial **1,139.36 kB** (back to the baseline after the route's removal).
**Step 3 is complete.** Done in step 4 (`645a804` implementation, docs and e2e locators; `dda1632` review fixes):
- *Context:* `core/shell/navigation-context.ts` (`NavigationContext`, `ProjectPlace`, `register()` with own-only
  disposers, `openPageSettings`/`openAddWorkstream` returning whether a shell listened). `ProjectWorkspaceShell.place`
  publishes it (enabled renderable pages without the first, Q5 (d); `currentKind` = `activeKind`; `addBlockedReason`);
  not yet `missing` or failed counts as `loading`. **Nothing registers handlers yet** (step 6); `hasHandlers` is unused
  until step 5's pencil. `AppShell` passes `navigation.place()` to the sidebar's `projectPlace` input.
- *Tree:* `Sidebar` draws B's two levels; `sidebar/tree-model.ts` (`rootLevelOf`) is the root level's whole rule (loading:
  same root keeps rows, another root's row alone, unplaceable keeps rows; the current path drawn in when unlisted, Q11 (a)).
  `showTopLevel()` (public; step 5's chevron calls it, and moves focus) marks the root `location`, adding an archived
  current root at the top level. The level resets on a place change (`projectId:currentKind`) or a plain link activation.
  Projects is a `span` label (`data-projects-label`, `tabindex=-1`, `data-recovery-focus`); Settings lists AI & Agents and
  Archived projects. Workstream rows are `ProjectTreeItem` (`li[app-project-tree-item]`, `data-nav-work`,
  `data-nav-work-id`); root `data-nav-root`; pages `data-nav-page="<kind>"`; top roots keep `data-project`/`data-project-id`.
  Disclosures, depth cap, the archived colour (only the "Archived" word now) are step 5.
- *Marker:* one global `.tree-link` row in `_controls.scss` (bar = `--border-focus` in `--color-accent`, weight on `page`,
  `Highlight` under forced colours); verified in Chromium by the new `apps/e2e/navigation-tree.spec.ts` (4 cases).
- *Behaviour change:* `nestedProjects` off keeps only roots, no work under them (`shell-store.spec.ts`).
- *E2E:* every one of the 28 specs ran green (in chunks); locators changed in `phone-layout.spec.ts` (drawer-open check is
  level-neutral; the destination case picks the root last), `states.spec.ts` (Projects label), `web.spec.ts` (root row by
  name), `placement.spec.ts` (New project from `/app`). **Interim gap until step 5:** inside a project the tree has no
  way up (no chevron), so New project and other roots are reached by Home in the top bar or a URL.
- *Docs:* decision `2026-11-navigation-reads-project-place-from-a-context.md` (indexed, linked from core `why.md`);
  core `overview`/`what`/`how`/`why`; the walkthrough's `nestedProjects` step.
- *Review* (one cold reviewer over `645a804`; 4 substantive, 5 minor; each checked and holding): a same-root move published
  `missing` for a frame and dropped the rows (fixed, spec records every publish); no committed marker check (e2e added);
  an archived current root went unmarked after going up (fixed); the decision documented handlers as registered (fixed).
  Minor fixed: a test title, modified clicks reset the level, a stray template line, the guide's wording. Minor left: the
  root row keys on `'home'` (only roots reach it); an unavailable root page marks nothing (deliberate: nothing renders).
- *Trap:* web specs run with `isolate: false`; adding a spec file reshuffled workers and let `archived-projects-page.spec.ts`'s
  leaked focused button reach `route-focus.spec.ts`, which now clears the body first.
- *Bundle:* initial **1,145.76 kB** (+6.40 kB over step 3; the first cut was 1,147.99 before the row styles moved to one
  global copy). Under the 1,148 kB trigger, so no lazy route yet; the next web step will likely need lazy `/settings` (Q12 (a)).
**Step 4 is complete.** Done in step 5 (`b2c7546` implementation, docs and e2e; `a5db467` review fixes):
- *Action row:* the chevron ("All projects", `data-nav-up`, `.icon-button--sm`, 32/44 px) calls `showTopLevel()` and
  focuses the current root's row. The pencil is `core/shell/sidebar/edit-project-menu.ts` (`data-edit-project`,
  `data-edit-project-menu`, `-pages`, `-add`): `popovertarget` + `position-anchor: auto` (inline style), `menuKeys`,
  Escape stopped, an item closes, focuses the pencil and emits it after the render; an archived root's Add is
  `aria-disabled` with its reason. `Sidebar.projectActions` (from `navigation.hasHandlers()`) gates it, so **the pencil
  is not drawn in the app until step 6 registers handlers**; `pageSettingsRequested`/`addWorkstreamRequested` are
  left unbound in `AppShell` until then (the plan's "no-ops").
- *Tooltips:* CSS from `data-tooltip` in `_controls.scss` (hover under `(hover: hover)`, `:focus-visible`);
  the sidebar's one delegated Escape listener sets `data-tooltip-hidden` and stops that Escape; `focusout` clears it.
- *Disclosures (Q4 (a)):* `ProjectTreeItem` has a `tree-row` (link, then "Show/Hide &lt;name&gt;’s workstreams" with
  `aria-expanded`, `data-nav-disclosure`); children render only when open. The sidebar's `expanded` set: a loaded
  place adds its ancestors; same-root choices persist; another root starts afresh. Depth cap: `tree-children--flat`
  from depth 4. Long names wrap. Archived rows `tree-link--archived` (muted token; axe-clean in both themes).
- *Decision 2:* View archives is a `.button--sm` link; nothing in the tree is underlined (browser-checked).
  `.nav-action` and `.tree-disclosure` get `ButtonBorder` under forced colours.
- *Lab and story:* the Navigation panel's `data-lab-root-level` sidebar (fixture `labProjectPlace`) and the
  `RootLevel` story. Browser checks of the pencil run against the Lab until step 6.
- *E2E:* `navigation-tree.spec.ts` cases (underlines, chevron tooltip/size/Enter, disclosure keys, archived axe in
  both themes, the pencil's size, row, tooltip and anchoring in the Lab, forced-colours borders, 44 px on touch).
  Also green: `phone-layout`, `states`, `web`, `placement`, `work-navigation`, and (for the lazy routes)
  `archived-projects`, `lifts`, `cascading-archive`, `theme`, `empty-archived-editing`, whose Kitchen → Cabinets step
  now opens Kitchen's disclosure first (§77; no other spec follows a nested workstream link in the sidebar). The frozen
  Slice 80 tool `ux/empty-archived-verification.ts:381` has the same step and would need it if ever re-run.
  The depth cap's browser check (`navigation-tree.spec.ts`, five levels under Cabinets) makes 13 cases there.
- *Review* (one cold reviewer over `b2c7546`; 3 substantive, 6 minor; each checked against the code and holding): the
  tooltip sat 4 px below its control, so moving onto it lost `:hover` (now flush, e2e moves onto it); a hovered-only
  tooltip could not be dismissed (a document Escape now hides it); Escape was stopped with no tooltip showing, so the
  drawer took three Escapes after the menu (now stopped only when one shows, and the pencil keeps its tooltip down
  after its menu; app-shell case). Minor, fixed: the archived Add looked enabled (`.menu__item` joins the shared
  disabled look); the chevron lost focus while the read failed (falls to the Projects label); a `missing` frame reset
  disclosures; `how.md`'s Dependencies. Left: the row's centring rests on two equal `--sm` buttons (e2e measures it);
  "Enter opens" is the native `popovertarget` press, simulated as its toggle in jsdom.
- *Bundle:* the first cut measured **1,155.08 kB**. Q12 (a)'s pre-approved payment taken: **`/settings` and `/search`
  are lazy** (`app.routes.ts`, spec, `web/what.md`, `web/why.md`, the bundle decision's amendment), then the step's own
  code trimmed (no tooltip directive, no `LiftStack` in the pencil menu, no sticky action row, no "Archived" pill, the
  tooltip text from `aria-label`, the depth cap as CSS). After the review fixes the initial is **1,150.00 kB**: within
  the budget with **no room left** and no pre-approved payment left (Open question 17).
- *Trap for step 6:* any eager addition crosses 1,150 kB. Step 6 moves the column's page-settings popover into a
  deferred host, which should free room: do that part first, measure after each part, and stop per the standing
  bundle rule if a build crosses (Open question 17). `.icon-button` is 40 px (32 px is `--sm`).
**Step 6 — done (2026-11-13), resumed after Open question 18** (the user's answer: (a) with the More trim, (d) only if
needed). Commits: `eeb6252` (implementation, column deletion, e2e, docs), then the review fixes and this header. First parked, then resumed:
*(As parked.)* The implementation is written test-first and its unit specs pass
(191/191 over the six touched spec files), but the initial bundle measures **1,153.49 kB** (> 1,150 kB), so per the standing
rule it is **parked in `git stash` as "slice 81 step 6 WIP: lifts move …"** (`git stash list`; `git stash apply` to resume)
and the branch stays at step 5's 1,150.00 kB. Not yet done on it: the e2e locator moves, docs, the review, the commit.
- *What the stash holds:* `features/projects/page-settings-popover.{ts,html,scss,spec.ts}` (the column gear's popover,
  opened by a handler: `showPopover({ source })`, inline `position-anchor: auto`, a `page-settings--sheet` placement with
  no source, `LiftStack`, Escape/navigation focus return to `returnFocus`, light dismiss leaves focus, `closed` once;
  keeps `data-project-page-manager` and `data-page-toggle-kind`, so most e2e locators survive). `ProjectWorkspaceShell`
  registers `{ openPageSettings, openAddWorkstream }` (disposer on destroy); `pageSettingsRequest` signal; **one**
  `@defer (when pageSettingsRequest() || workCreateOpen())` holds both lifts, with one `@error` (`data-lift-error`,
  "Couldn’t open page settings." / "Couldn’t open Add workstream.", Reload page), a trim from two blocks; `closeWorkCreate`
  returns focus to the request's `returnFocus` (`LiftFocus`, fallback the `h1`); a root change or load also closes page
  settings. `AppShell.toPlace` (desktop: pencil as source and return; drawer: closes the drawer, focuses Menu, then the
  handler with no source and Menu as return); `TopBar.menuElement()`. More gains "Pages of &lt;root&gt;…" and "Add workstream"
  (`data-project-pages`, `data-project-add-workstream`, `aria-describedby` "in &lt;root&gt;" or the archived reason, blocked =
  focusable no-op) after Open archive; the header passes them on with the More button. The column loses its gear, popover,
  plus and their inputs, outputs, styles, stories and spec cases (moved to the popover spec).
- *Measurements (temporary budget edits, reverted):* HEAD 1,150.00 kB; step 6 first cut 1,153.99; after the trims above
  1,153.49. Per-file initial growth: `project-workspace-shell.ts` +1.79 kB, `project-more-menu.ts` +1.20, `project-header.ts`
  +0.82, `app-shell.ts` +0.52, `top-bar.ts` +0.07. The popover itself is lazy. A probe build without the column's eager
  `@defer` block in the shell template measured 1,152.16 kB (−1.33 kB); the column's TypeScript in the shell would free
  an estimated 1–2 kB more.
- *Trap:* the shell spec's Manual defer cases must tolerate blocks without `@error` (the archived banner's).
- *Resumed (`git stash pop`):* **step 8's column deletion moved into this step.** Deleted `project-page-navigation.*` and
  `project-work-item.*`, the shell's column `@defer` block, collapse/narrow state, `onColumnLinkSelected`,
  `focusColumnTarget`, `toggleNavigation` and the §68 redirect's column focus rewrite; `ProjectColumnFocusRequest` is
  now **`ArchiveFocusRequest`** (only `archiveUrl`); the workspace is one grid track. Tests first in
  `project-workspace-shell.spec.ts`: no column track; the place replaces the column's tab and breadcrumb assertions; the
  narrow-column block is deleted; a §68-redirected tree link keeps focus on the pressed link. `WORKSPACE_NARROW_BREAKPOINT`
  stays (the token lint pins it; the dashboard uses `$workspace-narrow`).
- *More trim:* `ProjectMoreMenu` reads the root name and blocked reason from `NavigationContext.place()` and emits
  `treeActionRequested`; `ProjectHeader.requestTreeAction` closes More and calls the context with the More button as
  source and return. The header's and shell's pass-through inputs and outputs are gone.
- *E2E:* every spec the deletion broke is rewritten to its intent through `apps/e2e/project-tree.ts` (tree page,
  workstream, disclosure, pencil helpers): cascading-archive, feedback, lifts, placement, task-lifts, mcp, page-history,
  canvas-editing (the column-only case replaced by "a long workstream list stays reachable in the tree, wide and in the
  phone drawer"), phone-layout (the gear/plus case via the drawer's pencil; `:323` rewritten: a chosen tree link closes
  the drawer, navigates and focuses `main`), work-navigation, web, project-creation-history (locators and disclosures
  only), project-history; also green: navigation-tree, states, archived-projects, empty-archived-editing, theme.
  `ux/tasks.ts` and `ux/capture.ts`: the "after" path opens the pencil and chooses the item as a `menuitem` (rigs not run).
- *Docs:* `web/projects/*`, `web/core/*`, `web/{overview,what,how}.md`, `testing/*`, the walkthrough, README; amendments
  to the column, gear-and-work-create, optional-page-management, place-context, phone-drawer and route-focus decisions.
- *Review* (one cold reviewer over `eeb6252`): no substantive findings. Minor, fixed: the canvas-editing tree case again
  checks the sidebar's own scroller and that it stays in place while `main` scrolls; a page-settings request left set by a
  failed chunk no longer words a later Add workstream failure (`openWorkCreate` clears it; shell case); stale column
  comments in `app-shell.scss` and `pinned-failure-slot.scss`; the shell spec's "two columns" title. Left: frozen UX rigs
  (`ux/placement-`, `depth-`, `feedback-verification.ts`) still name column selectors (frozen, not re-run); the plane lists
  in `ux/layout.mjs` and `build-sheet.mjs` still name `app-project-page-navigation` (step 13's profile 81); More's items are
  tested in `project-header.spec.ts`, not `project-more-menu.spec.ts`; no shell-level case of a pencil request reaching a
  shell re-created by an in-app move between the two route configs (covered in `navigation-context.spec.ts`).
- *Bundle:* initial **1,149.63 kB** after the review fixes (1,149.60 kB before them), ≤ 1,150 kB, so **the ceiling stays
  1,150 kB**; the 1,155 kB allowance is not used. Headroom is 0.37 kB: steps 7, 10 and 11 add eager code and will likely cross (Open question 17 still applies).
- *Noted, not changed:* at desktop a tree link leaves focus on the link (as the column's wide selection did);
  opening the pencil does not close the task drawer, choosing "Pages of …" does; an archived root lists no archived
  workstreams under it.
**Step 7 — done (2026-11-13); it first stopped on the bundle ceiling (Open question 19), then resumed after the audit.**
- *Committed:* the Parent default (Q15 (a)). `WorkCreateDialog` gains `openId` and `openPath` (the shell binds
  `projectId()` and `store.breadcrumbs()`); Parent defaults to the open project, else its nearest ancestor that is
  still an option (archived work and work under it are not), and a vanished choice resets to that default.
  Tests first: `work-create-dialog.spec.ts` (four Q15 cases, the archived-ancestry fixture defaulting to Kitchen,
  not the root); the shell's handler case now expects Cabinets. Docs: `web/projects/how.md`, `why.md`, and an
  amendment to `2026-10-creation-defaults-follow-the-open-work.md`. Bundle **1,149.73 kB** (+0.10; the dialog is lazy).
  Commits: `80e9203` (Parent default, docs, Open question 19), then the review's unit case and this header. E2E
  green: `work-navigation` (two Parent expectations now Cabinets, the open workstream), `phone-layout`,
  `project-creation-history`. A `phone-layout` dark-theme setup case failed once on the theme toggle and passed on rerun.
- *Review* (one cold reviewer over `80e9203`): no substantive findings; it confirmed a live child of an archived
  parent never reaches `parents` (`toWorkTree` walks from the root over a list without archived). Minor, fixed: a unit
  case for a departed default (the open Cabinets leaves; Kitchen is chosen, the note names Cabinets). Left: `why.md`'s
  summary omits the ancestor fallback (how.md and the decision carry it); the stash is local to this machine.
- *Parked:* `git stash list` → "slice 81 step 7 WIP: create opens the workstream (1,151.16 kB, over the ceiling)"
  (also `/tmp/s81s7-wip.patch`, not durable). It holds the whole step written test-first, with every touched unit
  spec green (shell 93/93, dialog, store, shell-store, app-shell, history store, receipt toast, history feedback):
  `ShellStore.refresh()` public and `ShellCommands.refreshProjects()` (`AppShell`; the dashboard spec's and story's
  doubles gain it); `ProjectWorkspaceStore.createWorkstream` resolves the create's `OperationWriteReport`
  (`feedback: 'own'`) or a `Failure`; `ReceiptUndoResult.committed` set by `undoReceipt` on a committed transition;
  `ReceiptToast.undo` resolves its result; `createdUnderFeedback` ("Created Pantry under Kitchen."); the shell's
  `createWorkstream` (close the dialog, await `refreshProjects`, `land()` on the new workstream), `undoToast` (a
  committed Undo of the shown create's toast lands on the parent, a push, with "Open Pantry to redo"), and
  `focusLanding` in `afterEveryRender` (focus the landed `h1`, then show the toast, after the new history
  generation). Shell spec block "Slice 81: creating a workstream opens it" (9 cases). Not yet done on it: the e2e
  rewrites (`work-navigation.spec.ts`, the workstream half of `project-creation-history.spec.ts`), the decision
  `2026-11-undoing-a-new-workstream-returns-to-its-parent.md`, the creation-history amendment, the review.
  To resume: `git stash pop` (the dialog and shell-template hunks are already committed and may conflict trivially; keep HEAD's).
- *Trap:* in the shell spec, a held `history.transition` keeps a pending task, so `settle()` (which awaits
  `whenStable`) hangs until it is answered; navigate first, answer, then settle.
- *Resumed and finished (2026-11-13):* the stash popped cleanly apart from two spec hunks (HEAD's dialog case kept,
  the stash's shell case taken); stash dropped. E2E rewritten: `work-navigation.spec.ts` (the create lands on the new
  workstream, its row current, the toast without a link; the toast Undo returns to Home renovation, focused, with "Open
  Paint samples to redo" → "Creation undone"; Back/Back reach the same pages; the nested create lands too),
  `project-creation-history.spec.ts` (both workstream creates already land; no `[data-toast-open]` click), and
  `phone-layout.spec.ts:231` (the create lands and focuses the `h1`, not Menu). Decision
  [`2026-11-undoing-a-new-workstream-returns-to-its-parent.md`](../../decisions/2026-11-undoing-a-new-workstream-returns-to-its-parent.md);
  amendments to creation history, creation defaults and gear/work create; `web/projects` and `web/core` docs.
  `6ad95a3` at 922.21 kB.
- *Review* (one cold reviewer over `6ad95a3`), two substantive findings, both confirmed and fixed in `7c4e86b`:
  (1) the two project routes are two configs, so a create from a page URL (e.g. the root's Todos) re-created the shell
  and lost the landing (no focus, no toast) — the landing now lives in a root-scoped `ProjectLandingRequest`, like
  `ArchiveFocusRequest`; (2) a create answering after its shell was destroyed checked the dead shell's input — it was
  kept in place only by `afterNextRender` throwing on a destroyed injector; now the check reads `Router.url` and a
  destroyed shell skips the dialog close. Two shell cases added (each fails without its fix). Minor, fixed: an empty
  parent name says "Created Pantry."; a stale store doc comment. Left: no unit case clicks a toast Undo that answers
  "That is no longer the latest change" (the store spec pins that such a result has no `committed`).
- *Green:* `pnpm test`, `pnpm lint`; e2e `work-navigation`, `project-creation-history`, `phone-layout` (the drawer case
  failed once in 11 runs, then 8/8 on `--repeat-each=4`; the 375 px overflow case failed once on a cold run, then passed).
**Next:** step 8 is empty (verified 2026-11-14); start step 9.

## Goal

Replace the global sidebar's Projects tree and the project navigation column with **one navigation tree**
that marks exactly one "you are here". The page heading, the breadcrumb and the document title agree with
it. Phones get one navigation pattern, keyboard users get a skip link, and Add workstream starts from the
open workstream and opens what it created. The tree's exact shape is chosen by the user from three built
alternatives before the slice commits to it.

**Settled and not re-opened here:**
- The user chose this slice next (2026-11-09). The §8 comb and redesign slice 8 stay pending, in that order.
- One tree, not two marked trees (Gate 1, 2026-10-14, [decision](../../decisions/2026-10-one-navigation-tree.md)).
  Root-scoped controls stay reachable from the tree, labelled with their scope; since the decision's 2026-11-10
  amendment (the pick), that is one activation behind the pencil "Edit project" menu, whose items name the scope.
- Add workstream's Parent defaults to the open workstream, and the root on root pages. A new workstream
  opens itself ([decision](../../decisions/2026-10-creation-defaults-follow-the-open-work.md), user
  confirmation 2026-10-14).

## Spec sections

- **§23 Application Shell.** The sidebar, the project column, the phone drawer, the Gate 1 correction.
  This slice replaces the two-column text with what is built, and keeps §23's keyboard and token rules.
- **§26 Project Page Design.** The Project Header ("describes the project, not the page"), breadcrumbs, the
  page's heading (Q6 may correct §26), the header at phone width, and Add workstream.
- **§20 State boundaries.** Root-page state must not move into the store every route pays for (R2).
- **§21 Design tokens.** No literal colours, spacing or radii in the new styles.
- **§47 One prototype-mode flag.** The alternatives route adds no scattered checks.
- **§62 Live updates.** The tree keeps re-reading on `project.*` frames.
- **§68 Fallback redirects and §34 focus hand-offs.** They must keep working once the column's focus request
  is gone (R2).
- **§77 Intent changes.** Tests, implementation and docs change together, and real use comes after.
- **§78 Decisions.** The pick and every answer below become decision entries or dated amendments.

## Build

### R1 — Alternatives first (Gate 1 style)

The [decision](../../decisions/2026-10-one-navigation-tree.md) leaves open the tree's shape, how pages
appear under a root, whether "Home" is renamed, and where page settings sit. Steps 1–2 build **three live
specimens** behind a lazy prototype route and capture them. The user picks one at a `CHAIN: STOP`. The
specimens are disposable prototype tooling (AGENTS.md "Deliberately disposable"), deleted at step 3.

- **Route.** `/prototype/navigation/:option` (`option` ∈ `a`, `b`, `c`) with query `at=<app URL>` (for
  example `at=/projects/project-cabinets`) and `keys=links|tree` (the keyboard model, Q4, independent of the
  shape). It is a `loadComponent` route, so the specimens stay out of the initial bundle; step 1 measured the
  route entry itself at +0.48 kB (State header), which step 3's deletion returns.
- **It covers the shell.** `App` always wraps routes in `AppShell`, so the specimen is a fixed, full-viewport
  layer. While mounted it sets `inert` on the shell's own top bar and sidebar and removes it on destroy, so Tab
  counts and the phone captures measure only the specimen. This is a prototype-only hack, deleted at step 3.
- **Data.** It injects `ShellStore` (provided by `AppShell`) and reads the current root's pages through the
  `WorkManagerGateway` interface, so it shows whatever seed is loaded. Disposable code is allowed this
  shortcut; product code is not (`shell-commands.ts:4-8`). Links rewrite `at`, so the user can click and
  tab around in it.
- **Stand-in workspace.** A static copy of the real project header at its real size (icon, name, description,
  facts, history and More buttons), with Q10's fold applied at 375 in every option so header height differs
  only by what the option adds. Below it, an `h1` per Q6's recommendation and three grey section frames.
- **Every specimen shows:** the skip link; one current item with `aria-current="page"`; the breadcrumb;
  root-scoped page settings labelled with the root's name (in the tree, or in C's tab row) and Add workstream
  described with it (R3); the phone pattern (Menu closed and open); the archived cases of Q11; Settings children (AI & Agents and
  Archived projects, as children of Settings only, not a new archive destination); the archived-only empty state.
- **Option A — One expanded tree in the sidebar.** Home, Calendar, Search, then Projects as a group label
  (not a heading, so nothing precedes the page's `h1`) with New project. Each root has its own disclosure (replacing the all-or-nothing Projects toggle, L7-022).
  The current root opens to its pages, then its workstreams to full depth; other roots stay collapsed until
  opened, and stay as the person left them across navigation. "Pages of X…" and "Add workstream" are labelled
  rows at the end of the current root's group. Phone: the same tree in the existing Menu drawer.
- **Option B — A focused tree that drills in.** Outside a project, the sidebar lists destinations and roots.
  Inside one, it shows "‹ All projects", the root's name with its "Pages of X…" and "Add workstream"
  controls, its pages and its workstream hierarchy; other roots are one level up. Phone: the drawer opens at
  the current level.
- **Option C — Work in the tree, pages in the header.** The tree holds roots and workstreams only. A root's
  pages become a labelled tab row in the project header ("Home renovation pages"), with "Pages of X…" at its
  end. **C amends the decision three times**: pages are not under the root; page settings are not in the tree;
  and the tab row holds `aria-current="page"` while the tree marks the project as the current location with
  `aria-current="location"`, so "exactly one current item" becomes one per landmark. It is built because L7-018
  and L7-020 suggest pages may read better beside the content.
- **Contexts** (light and dark; 1440 and 375 touch; `renovation-root` also at 1024. 768 px is inside the
  48rem drawer breakpoint, so it is the phone pattern, not a second inline width):

| Context | Seed | `at=` | Shows |
|---|---|---|---|
| `dashboard` | busy-week | `/app` | Workspace destination current; "Home" naming |
| `renovation-root` | nested-projects | `/projects/project-renovation` | Root's first page; pages under a root |
| `renovation-todos` | nested-projects | `/projects/project-renovation/pages/todos` | Another root page |
| `kitchen` | nested-projects | `/projects/project-kitchen` | Depth 1; root-page scope (L7-020) |
| `cabinets` | nested-projects | `/projects/project-cabinets` | Depth 2; breadcrumb ends at current |
| `legacy-archived` | nested-projects | `/projects/project-legacy` | Archived current item (L7-008) |
| `legacy-shelving` | nested-projects | `/projects/project-legacy-child` | Live work hidden under an archived parent, while current |
| `settings-agents` | agent-heavy | `/settings/agents` | Settings child (L7-010) |
| `many-roots` | busy-week | `/projects/project-launch` | Several roots, most collapsed |
| `archived-only` | nested-projects, every root archived through the host API | `/app` | "No active projects. View archives" |
| `empty` | empty | `/app` | No projects |

- **Measured per option and keyboard model** (in the comparison sheet): activations (clicks, or keys by
  keyboard) from Cabinets to Garden, to root Todos, and to Website launch's first page; Tab presses from load to
  the first content control, with and without the skip link; header height at 375 as a share of 812; rows of
  the deepest path visible at 1440 and in the open 375 drawer; touch targets under 44 px at 375; serious and
  critical axe nodes; whether the current item is distinct under forced colours (Playwright `forcedColors:
  'active'`).
- **Comparison sheet.** `apps/e2e/ux/navigation-alternatives.ts` and `slice81-alternatives.config.ts` (ports
  4257 and 4357, the same ports as Slices 79 and 80's rigs, which never run at the same time) capture and
  measure. `docs/roadmap/70-ui-ux/tooling/build-navigation-alternatives.mjs` writes
  `apps/e2e/ux-output/slice81-alternatives/index.html` (git-ignored): one row per context, one column per option.
  The committed summary is `docs/roadmap/70-ui-ux/alternatives/slice81-navigation.md`: measurements,
  trade-offs, and a recommendation the user is free to overrule.

**Outcome (user decision, 2026-11-10): B, the focused tree that drills in**, not the recommended A. In
the user's words, they liked B best on seeing it (the sheet and calva's question mockups). With it, four
further decisions: (2) no underlined blue links in the navigation: breadcrumb links are soft-grey rounded
pills like Add task, tree actions are themed icon buttons, focus rings and contrast stay; (3) the tree's
actions are icons: `‹ All projects` becomes an icon-only back-chevron button (name "All projects", tooltip),
and "Pages of &lt;root&gt;…" and "Add workstream" fold into one icon-only pencil button (name "Edit project",
tooltip) opening a small themed menu with those two items; the chevron and the pencil share one row at the
top of the tree; both actions also stay in More; (4) the phone drawer loses its Close button, the chevron
taking the top-left and the pencil Close's old top-right place; (5) Q4–Q11, Q14 and Q16 as recommended,
re-read for B, with Q7 and Q8 superseded by (3). The answers are under each question; the decision's
amendment of 2026-11-10 records the pick. The specimens, their rig and the sheet builder were deleted at
step 3 (they remain at `ea12164`); the sheet output stays git-ignored.

**What B is, as built from step 4** (the specimen's shape, with the decisions above):
- **Top level** (any route outside `/projects/`, and inside one after the chevron): Home, Calendar, Search;
  "Projects" as a group label (not a toggle, not a heading) with New project as a themed button and the live
  roots as links (no disclosure: a root opens by navigating to it); Settings with AI & Agents and Archived
  projects. The empty, archived-only, loading and failed states sit under Projects.
- **Root level** (on any route of a project): one action row (the chevron start, the pencil end, vertically
  aligned), then the root's row (a link to its first page, Q5 (d)), its enabled pages (Q16), then its workstream
  hierarchy to full depth, with a disclosure button on each workstream that has children.
- **The level** is view state in the sidebar, not a route: every navigation resets it to the current place's
  level; the chevron sets it to the top level without navigating and moves focus to the current root's row
  there (marked `aria-current="location"`, R3). Choosing that row navigates to the root's first page, which
  drills back in. (A default, AGENTS.md §4: there is no "back down" control without navigating; the person
  can reload the root level by choosing any destination in it, and on phones by reopening the drawer.)
- **The pencil menu** ("Edit project", `aria-haspopup="menu"`, `aria-expanded`): a `popover="auto"` menu
  in `core/shell/sidebar/`, `role="menu"` with two `menuitem`s, "Pages of Home renovation…" and "Add
  workstream" (described "in Home renovation"), driven by `shared/lifts/menu-keys.ts` as More is (arrows,
  Home, End; Escape closes and returns focus to the pencil; Tab closes). Because the drawer closes on any
  Escape that reaches it (`app-shell.html`'s `(keydown.escape)`) and `menuKeys` only calls `preventDefault()`,
  the menu **stops Escape's propagation** so, inside the drawer, Escape closes only the menu and focus is on the
  pencil; a second Escape closes the drawer. An item calls its handler through
  `AppShell` (R2) after the menu closes. An archived root's "Add workstream" item stays focusable with its
  reason (`aria-disabled` and the reason as its description). With no handler registered the pencil is not
  rendered.
- **Icon buttons** reuse the header's `.icon-button` (32 px on desktop, 44 px below 48rem). Their tooltip is a
  themed, token-styled label shown on hover and on keyboard focus, from the button's accessible name (CSS on
  a data attribute; no `title`, so the name is not announced twice). WCAG 1.4.13: the tooltip stays while the
  pointer moves onto it and while focus stays; Escape on the focused or hovered button hides it (a data
  attribute, cleared on leave or blur) and, when a tooltip was showing, stops propagation, so inside the drawer
  the first Escape hides the tooltip and the next closes the drawer. Touch shows no tooltip (no hover).

### R2 — Where the tree's data comes from (architecture)

The tree belongs to the shell, because it is on every route. A root's page records and a workstream's
ancestry are project-route state. The [column decision](../../decisions/2026-09-where-the-project-navigation-column-lives.md)
kept them out of `ShellStore` on §20 grounds, and that reason holds.

- **`core/shell/navigation-context.ts`** (new): a root-provided holder of plain view data, `projectPlace`:
  root id and name; the enabled and renderable pages (kind, label, URL; Archive listed while current even when
  hidden, as Slice 74 decided); the current page kind; the current project (id, name, status) and its ancestors
  (id, name, status, root first); a `missing` state for a failed or not-found load; and `addBlockedReason`, the
  sentence the feature already builds for an archived root (`project-workspace-shell.ts:162-165`). The
  ancestors and current project matter because the domain drops live work under an archived ancestor from
  the projects read (`project-service.ts:98-112`), so only the context can draw Legacy shelving while it is
  current (Q11), and the title needs the names. Archived projects themselves are in `ShellStore`'s read; the
  web filters them out of the tree at `shell-store.ts:66`. No gateway calls, no knowledge of
  features.
- **Keyed, not cleared.** `/projects/:id` and `/projects/:id/pages/:kind` are two route configs, so moving
  between them destroys and re-creates `ProjectWorkspaceShell`. The context is therefore replaced when the new
  shell publishes, and cleared only on a `NavigationEnd` outside `/projects/`. While a new project loads, the
  tree keeps the previous root's rows if the root is the same, and otherwise shows the new root's row alone
  until its pages arrive. A failed or not-found load clears the root's pages and marks nothing in it.
- **Commands are handlers, not signals.** The feature registers `{ openPageSettings(request), openAddWorkstream(request) }`,
  where `request` is `{ source: HTMLElement | null; returnFocus: HTMLElement }` (the trigger for both at desktop;
  no source and Menu as `returnFocus` from the phone drawer),
  with `NavigationContext.register()`, which returns a disposer called on the shell's destroy. A trigger calls
  the current handler with its own element. Nothing replays into a re-created shell. With no handler (not on
  a project route) the triggers are not rendered.
- **The sidebar stays presentational** (`sidebar.ts:22-27`). `AppShell` reads the context and passes
  `projectPlace` in as an input and turns the tree's outputs into handler calls, so the Design Lab can keep
  feeding the tree its inputs.
- **The popover and the dialog** stay in `features/projects`. Today the popover sits inside the column's
  `@defer` (`project-workspace-shell.html:47`) and the dialog already has its own `@defer (when
  workCreateOpen())` (`:148-152`) without an `@error`. The popover gets the same shape, `@defer (when
  pageSettingsRequested())`, opened after the block renders; both get an `@error` state ("Couldn't open page
  settings." / "Couldn't open Add workstream." with Reload page), so both stay out of the initial bundle.
  `on interaction` is not used: it cannot name an element in another component's template.
- **Opening the popover without an invoker.** Today the gear is a `popovertarget` invoker
  (`project-page-navigation.html:35`). From a handler, the popover opens with `showPopover({ source: opener })`,
  which keeps the implicit anchor and the light-dismiss exemption for the opener; the handler returns an
  open-state signal that the core trigger binds to `aria-expanded`, and a second press closes it.
  `LiftFocus` returns focus to the opener. *(Superseded at step 3: the light-dismiss exemption does not hold,
  and with B the opener is the menu's button; see "Step 3's choice" below. No open-state signal and no
  second-press close.)*
- **From the phone drawer.** `<main>` is inert while the drawer is open. The drawer is the same sidebar
  instance, hidden and inert, not removed, so its opener stays connected and a `focus()` on it would silently
  fail (`shared/lifts/lift-focus.ts:9-10`). So `AppShell` closes the drawer first and passes **Menu** as the focus-return
  target, not as the popover's `source`: a source is exempt from light dismiss, so tapping Menu would open the
  drawer under a popover still open. At 375 the popover opens with no `source` and an explicit placement (a
  sheet at the top of the viewport) instead of the hidden anchor, and `LiftFocus` returns focus to Menu.
  (With B the trigger is the pencil menu's item inside the drawer; the menu closes, then the drawer, then
  the lift opens.) `showPopover({ source })` is typed in TypeScript 6's DOM lib; step 1's specimens probe its anchor and
  light-dismiss behaviour in the e2e Chromium before step 6 relies on it, and unit specs spy on it, because the
  unit DOM may lack it (`shared/feedback/toast.ts:47` calls `showPopover?.()`).
  **Probe result (step 1, Chromium 151):** the anchor holds only with `position-anchor: auto` on the popover
  (the initial value is `normal`), and the `source` is **not** exempt from light dismiss, so a second press would
  reopen. Step 3 chooses between `source` with `position-anchor: auto` and a remembered pointer press (what the
  specimen does), and a `commandfor`/`command="toggle-popover"` invoker, which is exempt but needs the popover's
  element to exist when pressed (it is deferred).
  **Step 3's choice (with B):** page settings now open from a menu item (the pencil menu's or More's), which
  is gone once its menu closes, so the popover's `source` is the menu's **button** (the pencil, or More) and
  the popover carries `position-anchor: auto` in its own styles, so it sits under that button. No remembered
  press and no `commandfor`: pressing the pencil again opens its menu, which light-dismisses the popover (both
  are `auto` popovers and not nested), so there is no "second press closes it" to keep. `aria-expanded` on the
  pencil and More reports their menus, not the popover. `LiftFocus` returns focus to the pencil (or More) on
  Escape. The handler's `request` is unchanged: `source` and `returnFocus` are the menu button at desktop.
- **`closeWorkCreate`** (`project-workspace-shell.ts:466-474`) takes the handler's opener instead of searching
  its own host for the plus or the toggle; after a successful create it yields to the new `h1`.
- **Freshness.** `ShellStore` already re-reads on every `project.*` live frame (`shell-store.ts:154-155`). To
  make the order deterministic (the new row exists when focus lands), `ProjectWorkspaceShell` asks for the
  existing `ShellStore.refresh()` through a new `SHELL_COMMANDS.refreshProjects()` and awaits it before
  navigating. `ShellStore.refresh()` is private today (`shell-store.ts:163`) and becomes public.
  `ProjectWorkspaceStore` does not inject the shell's token.
- **`ProjectColumnFocusRequest` splits.** Its column half goes. Its `archiveUrl` half (Open archive landing on
  the Archive heading across shell instances, `project-workspace-shell.ts:535-552`) stays as
  `ArchiveFocusRequest`. The §68 fallback redirect carried the column request to its target (`:330-335`);
  with no column, a tree link that ends in a redirect keeps focus on the pressed link at desktop width (the
  tree persists across routes), and at 375 the drawer's rule sends it to `main`. `core/a11y/route-focus.ts`
  is unchanged: it only rescues focus lost to `body`.
- **The one new dependency is feature → core**, which is already allowed. `core/` gains no import from
  `features/` or `prototype/`. Page kinds come from `packages/contracts`.

A decision entry records this ("The navigation tree reads project place from a context the project route
publishes").

### R3 — Behaviour that does not depend on the pick

- **One current item.** Exactly one item in the tree's landmark has `aria-current="page"` on every route,
  including `/settings/agents` and `/settings/archived-projects`, which today mark nothing (L7-010, L1-026,
  L2-012). The marker is a shape (an indicator bar plus weight), not only hue, the same in both themes, and
  visible under forced colours (L5-008, L2-012, L5-017's navigation half; direction principle 4, Slice 71's
  deferral). **B's exception:** after the chevron, while the top level is shown inside a project, the current
  root carries `aria-current="location"` and no row is the page, until the next navigation (the decision's
  2026-11-10 amendment). Every check of "exactly one current item" is made with the tree at the current
  place's level, which is where every navigation leaves it.
- **Breadcrumb** (`shared/components/breadcrumb/`, new, with a story and a Design Lab specimen before any page
  adopts it, protocol §7.1): `nav aria-label="Breadcrumb"`, an `ol`, each ancestor a link, the current item
  last as text with `aria-current="page"`. It sits above the page heading in the project header and on Settings
  children, and names the current workstream (L7-004, W1-016). On a root's first page there is no breadcrumb
  (a one-item trail repeats the `h1`); on root Todos it is "Home renovation › Todos". Its touch size is Q14
  (a): 44 px on touch. **Its links are themed pills, not underlined blue text** (decision 2): the soft grey
  rounded shape of Add task's button, from tokens, with the shared focus ring; the current item is plain
  text; the separator `›` is decorative (`aria-hidden`).
- **Archive origin path** (W2-030, `note-2026-10-15-004`): the archived row's "Origin: …" reuses the
  breadcrumb's links and separators, so it reads as a path ("Home renovation › Legacy attic"); under Q14 (a)
  it is the breadcrumb's **inline** variant: links in the sentence's ordinary content style (it is content,
  not navigation, so decision 2's pills do not apply) and inline under WCAG 2.5.8's exception, with a named
  census exception.
- **Document titles** (L7-019): a `TitleStrategy` in `core/navigation/` sets static routes' titles from route
  data; on project routes an effect in the same service rebuilds the title whenever `projectPlace` publishes,
  including after the async load and a live rename. Q6 gives the format. Unavailable and not-found pages have
  their own titles.
- **Page heading** (L7-018): per Q5 and Q6. Todos's "What is coming up" heading goes either way, so a page is
  named once.
- **Skip link** (L5-014, W3-001): "Skip to content", the first focusable element, visible on focus, moving
  focus to `<main>`.
- **One `main`** (L5-011, W3-009, W1-006, W2-033, W4-026): the dashboard's inner `<main>` becomes a `section`.
- **Heading outline** (L5-015, W1-049): no navigation heading precedes or outranks the page's `h1`; Archive's
  nested "Archive" heading and region go.
- **Add workstream** (W1-008, W2-004, W3-010, W4-029, W1-014, W2-007): Parent defaults to the open
  workstream, or the root on a root page. When the open workstream is not an eligible parent (archived, or
  under archived ancestry, which the [gear decision](../../decisions/2026-09-project-navigation-gear-and-work-create.md)
  excludes), the default is the nearest eligible ancestor (Q15 (a)). An archived root keeps its focusable unavailable Add with its reason.
  After a create: await the shell's refresh, navigate to the new workstream, focus its `h1`. A refused create
  keeps the dialog, draft and focus, as now.
- **The create's toast and its Undo** (Q13 (b), workstream creation only; the full rule is under Q13): after
  the navigation the toast says "Created Pantry under Kitchen." with Undo and no "Open Pantry" link. Undo from
  that toast, once it commits, removes Pantry, returns to the parent (Kitchen) and focuses its heading; the
  parent's toast then says "Undone: Created “Pantry”." with the link "Open Pantry to redo" and no Undo; the
  landing is a push, so Back reaches Pantry's "Creation undone" with Redo after the toast has gone. A stale,
  gone, refused or failed Undo stays on Pantry, and one that lands after the person left Pantry moves nothing. The header's Undo on Pantry, and root creation, are unchanged: they
  land on "Creation undone" at the created project's URL.
- **Add workstream's control** (decision 3; Q8 → pencil menu + More): a `menuitem` in the pencil menu and an
  item in More, each with visible text and accessible name "Add workstream" (T02's exact locator matches once
  the menu is open; T02 gains one click, the pencil, Acceptance item 6), with the description "in Home
  renovation" (`aria-describedby`), because it creates inside this root while its Parent defaults to the open
  workstream. It does not say "to Home renovation", which would contradict the preselected Kitchen.
- **Page settings** (W1-044, W2-026, W4-017, L7-020; Q7 → pencil menu + More): a text-labelled `menuitem`
  naming the root ("Pages of Home renovation…") in the pencil menu, and the same item in More, on root and
  workstream routes. Unchanged behaviour: fixed first page, pending, refusal, retry, Escape focus return; a
  kind with no renderer is not advertised.
- **Phone** (L7-005, L7-006): one pattern. The column's "Show project navigation" toggle and its re-collapse
  focus request go. The drawer keeps every rule of the
  [phone drawer decision](../../decisions/2026-09-phone-navigation-drawer.md). When it opens, the current item
  is scrolled into view. The breadcrumb shows the current place with the drawer closed (Q9 (a)).
  **No visible Close** (decision 4): the drawer's top row holds the chevron (start) and the pencil (end, where
  Close was), at one height, 44 px targets; outside a project the row is not drawn. Dismissal: the backdrop
  (already a button named "Close navigation"), Escape, choosing a destination, a tap where Menu sits (the
  backdrop covers the top bar), a resize, and a **"Close navigation" button that is the drawer's last Tab
  stop, visually hidden until it has focus** (the skip link's pattern), so a keyboard user sees it and a
  screen-reader user, whom `aria-modal` keeps inside the dialog, can reach it. Every dismissal returns focus to
  Menu, as Close did. Slice 73's
  deferral, "the phone navigation drawer as a lift", is answered here: it adopts the lift tokens (plane, blur,
  z-index, motion) but keeps its own focus rules, because they are tested and decided.
- **Header at phone width** (L1-014): at most a quarter of the first screen at 375×812 (Q10 (a)): below
  48rem the description and facts fold behind "Details", and the history buttons and More sit on the name row
  (the step 2 finding: on rows of their own the folded header still ended at 34 %). The header's
  own left edge aligns with the content's (L1-006, carried from Slice 76).
- **Width** (L7-007, W1-055, L1-013): one column; the navigation takes at most 25 % of 1024, and the first
  section of the opened project starts inside the first 768 px. It stays sticky and scrolls its own long list
  while the content scrolls, as the column did (§23, Slice 27). The 48rem drawer breakpoint is unchanged; it
  includes a 768 px viewport, so the phone decision's "a 768 px tablet keeps the inline sidebar" is stale and is
  corrected in its amendment.
- **Deep trees.** Ancestors of the current item are always expanded. Indentation stops growing after four
  levels; deeper rows keep the fourth indent, and the breadcrumb carries the full path. Long names wrap.
  (A default, AGENTS.md §4.)
- **One row component for every workstream** (W1-011, W1-015, W4-004, W1-046). Group labels share one style
  (L2-016, carried from Slice 71).
- **`nestedProjects` off.** Today the flag flattens every project to a top-level row (`shell-store.ts:86-90`).
  With one tree, workstreams appear only under their root, flag or not: a named behaviour change, and the flag
  then only hides the work hierarchy below the root's pages.
- **Archived current items, and live work hidden under an archived parent:** Q11 (a). Both reach the tree only
  through the context, while current, under the real path; an archived row is marked "Archived" and drawn in a
  muted **token colour that passes 4.5:1** in both themes and in the drawer (not reduced opacity, which failed
  axe in B's specimen).
- **Action shapes under forced colours** (step 2 finding): New project, the breadcrumb pills, the chevron and
  the pencil keep a visible border or outline under `forced-colors: active` (`ButtonBorder`), so they do not
  read as plain text once link colour goes.
- **Comb item 1** ("No workstreams yet" over archived workstreams) closes: the tree draws no empty sentence
  under a root. The umbrella's comb list is updated.
- **Empty states keep their words** ([decision](../../decisions/2026-11-empty-workspace-offers-the-first-project.md)):
  "No projects yet", "No active projects." with View archives, loading and the failed read with Try again.

### R4 — Paying for the bundle

Initial is **1,139.28 kB** at the plan's start, so the headroom is **10.7 kB**.

- **What goes:** the column is already deferred, so deleting it frees little initial code. The workspace
  shell's column logic (collapse signals, the column focus request, link-selected focus) is initial, estimated
  at **2–3 kB**. The sidebar (12.05 kB in the esbuild metafile) is rewritten, not removed.
- **What comes:** the tree's disclosure, pages and marker (+3–5 kB over today's sidebar), the breadcrumb
  (+1–2 kB), the context and handler registration (+0.5–1 kB), the title strategy (+1 kB), the skip link and
  the header fold (+1 kB). A treeview keyboard (Q4 (b)) adds an estimated 1–2 kB. The popover and dialog stay
  deferred (R2), so they add nothing initial.
- **Estimate:** the items above sum to net **+3.5 to +8 kB** with Q4 (a), ending at 1,143–1,147 kB, and
  **+4.5 to +10 kB** with Q4 (b), up to about 1,149 kB. Q16 (b) adds about 1 kB.
- **With B (step 3):** Q4 (a), no treeview. Q16 (b)'s on-demand read is not built: in B a root that is not
  current is never opened in the tree (it is a link one level up), so its pages are never shown, and the
  current root's pages come from the context (the Q16 (b) ~1 kB that sat on top of the estimate is not spent;
  it was never inside the +3.5 to +8 kB). The pencil menu (a small core component reusing `menuKeys`, which More
  already ships in the initial bundle) and the level state add about +0.5 to +1 kB; the themed pills, tooltips
  and the focus-visible dismiss are CSS and markup, about +0.3 kB. **Net estimate +4.3 to +9.3 kB, ending at about
  1,143.7–1,148.7 kB** from step 3's 1,139.36 kB. The pencil menu moves the top of the range across the 1,148 kB
  trigger, so **Q12 (a)'s payment may be needed**; its pre-approval (lazy `/settings`, then lazy `/search`)
  still holds and is enough (−3.37 kB measured at step 0), keeping the end near 1,145.3 kB, under the ceiling.
- **The rule:** every web step runs `pnpm --filter web build` and records the figure in the State header. A
  step that would cross 1,150 kB stops with `CHAIN: STOP`. Q12 (a) pre-approves the payment: lazy `/settings`,
  then lazy `/search`, when a step's build would end above 1,148 kB.
- **Fallbacks, measured at step 0** in a temporary build that is then reverted: lazy `/settings` and lazy
  `/search`. Nothing here raises the ceiling.

## Done when

The user has picked an alternative, and the picked tree is the only navigation hierarchy on every route at
every width. Every in-scope finding is closed or explicitly advanced, with the evidence named in the table
under Findings closed. §77's test changes are made. Every core task is at or below its baseline click count,
except T08 (Hide and re-enable Reflections), which rises by one click (3 → 4) because the user's pick puts page
settings behind the pencil menu (step 3; Acceptance item 6).
The sheet has zero gate failures and passes the user's Gate 2. The initial bundle stays under 1,150 kB.

## Do not

- Change the agent connections page beyond its breadcrumb and current marking (slice 8). Rename product words
  beyond Q5's one label (slice 9). Touch TH12 scaffolding.
- Fix the TH13 content layouts (slice 81.1), L7-009, L7-021 (the comb), W1-041 or W4-016 (slice 9 or the comb)
  (Q1 (a)).
- Add a projects index page, routes for nested workstreams, favourites, drag in the tree, or search in it.
- Change any domain, contract, host or MCP behaviour. This slice is web-only.
- Add Angular CDK Tree or a key manager to the initial bundle without measuring it.
- Raise the bundle ceiling.

## Scope check

**A redesign slice under the overhaul protocol, with the §6 extras.** It is the shell layer and changes the
chrome on every route, so every matrix cell is in the sheet. The gate treats the navigation and header regions
as changing and the content regions as fixed, except for the listed content changes (Capture scope). Q1
(a) leaves TH13's six content layouts to a follow-on slice 81.1, keeping the sheet to one review screen.

## Findings closed

**Under Q1 (a), and if Q6 is answered (i): 42 closed and 1 advanced from TH11, TH13 and TH15 (under Q6 (ii), 41 and 2), plus 3 from TH02 and 4 carried
items.** Every id has its evidence: a journey in Acceptance item 4 (J*n*), a component test (T), or a visual
pair (P).

| Finding(s) | Sev | Evidence |
|---|---|---|
| L7-001, W1-015 (two trees) | S2, S3 | J2; P `nested-projects-project` 1440 |
| L7-002, W4-004, W1-046 (current project not marked) | S2, S3, S3 | J1; P `kitchen` 1440 |
| L7-008 (archived current place) | S2 | J8; P `kitchen-archived` |
| L7-020 (root scope inside a workstream) | S3 | J6; P `kitchen` 1440 |
| W1-011 (new workstream looks different) | S3 | J5; T one row component |
| L7-003, W4-005, L6-006 ("Home" twice) | S2 | J1 (names, Archive origin, fallback notice); P `nested-projects-dashboard`, `nested-projects-project` |
| L7-004, W1-016 (breadcrumb) | S3 | J4; P `cabinets` |
| L7-018 (page named once) | S3 | J1; P `todos`. **Closed only under Q6 (i)**; (ii) advances it |
| W1-049 (Archive's two headings) | S3 | T archive page; P `archive` |
| W2-030 (Archive heading and origin path) | S3 | T archived region; P `archive` 375 |
| L7-010, L1-026 (Settings children) | S3 | J1; P `settings-agents` |
| L7-007, W1-055, L1-013 (width at 1024) | S2 | J11 (width, first section in view); P `nested-projects-project` 1024 |
| L7-019 (titles) | S2 | J12 |
| L5-014, W3-001 (skip link) | S2 | J3; P `skip-link-focused` |
| L5-011, W3-009, W1-006, W2-033, W4-026 (one `main`) | S3 | J3; T dashboard |
| L5-015 (heading outline) | S3 | T tree; J3 |
| L7-005, L7-006 (phone) | S2 | J7; P `kitchen` 375 closed and open |
| L1-014 (header at 375) | S2 | J7 (height); P `nested-projects-project` 375 |
| L7-022 (Projects group) | S3 | **Advanced:** under B the Projects group is a label, not a toggle, and each root drills in by its link; workstream disclosures, J9; no index page |
| W1-008, W2-004, W3-010, W4-029 (Parent default) | S2, S3 | J5; P `add-workstream-kitchen` |
| W1-014, W2-007 (new workstream opens) | S3 | J5 |
| W1-044, W2-026, W4-017 (page settings) | S2 | J6; P `page-settings-open` 1440 and 375 |
| L5-008, L2-012 (marker by hue only; unequal) — TH02, deferred by Slice 71 | S2, S3 | J1 (forced colours); P light and dark |
| L5-017 (forced colours) — **advanced**, navigation half only | S2 | J1 forced colours |
| Carried: L1-006 (header edge), L2-016 (group headings), `note-2026-10-15-004`, comb item 1 | — | P `nested-projects-project`; T tree; P `archive` 375; J8 |

**Not closed here (Q1 (a)):** L7-009 and L7-021 (concepts: the comb re-judges them); L1-004, L1-018, W2-015,
W2-022, W2-028, L5-018 (TH13 content layouts: slice 81.1); W1-041, W4-016 (TH15's shortcut half: slice 9 or
the comb). W1-026, W3-012, W2-009 and W4-008 closed in Slices 74–75.

Step 0 re-checks every in-scope finding against the baseline. One that no longer reproduces is listed as
"closed earlier" with its evidence, not claimed.

**Step 0's re-check (2026-11-10, against the `1a0fb0d` capture and source):** every id in the table still
reproduces, so none is "closed earlier". Four reproduce only in part, and the slice claims only the part that
remains:
- **L2-012:** the light theme's current item now has a visible fill, matching dark (`nested-projects-dashboard`
  light and dark 1440). What remains is the marker's absence on project pages and Settings sub-pages
  (`sidebar.html:113-115`'s `exact: true`), which L7-002 and L7-010 also carry.
- **L2-016:** `--font-weight-medium` now exists (`_tokens.scss:102`). The two columns' group headings still
  differ in weight and colour.
- **L1-006:** the 142 px gap between a section's title and body has gone. Three left edges remain at 1440
  (header text about 559, section title 529, body 505).
- **`note-2026-10-15-004`:** the Archive origin path no longer links "Home"; its "Work canvas" link still grows
  to 44 px on touch inside the sentence.
W1-055 was checked at 1024 on the root, not on Kitchen; the cause (the column's width) is the same, and J11
checks the root's first page.

## Acceptance check

Run in this order on the slice's final commit. Made exact for B at step 3 (2026-11-10).

1. `pnpm test`, then `pnpm lint` (which runs `pnpm docs:check`), never concurrently with the root docs tests.
2. `pnpm --filter web build`: initial total under 1,150 kB, and `git diff 14ea6ec -- apps/web/angular.json`
   is empty.
3. `pnpm --filter @cwm/e2e exec playwright test navigation-tree.spec.ts phone-layout.spec.ts work-navigation.spec.ts web.spec.ts lifts.spec.ts page-history.spec.ts project-creation-history.spec.ts project-history.spec.ts canvas-editing.spec.ts placement.spec.ts states.spec.ts empty-archived-editing.spec.ts cascading-archive.spec.ts archived-projects.spec.ts feedback.spec.ts mcp.spec.ts task-lifts.spec.ts primitives.spec.ts`
   passes, and one full `pnpm e2e` passes. The Outcome says if anything was not re-run after a later fix.
4. **`apps/e2e/navigation-tree.spec.ts`**, on `nested-projects` unless named; each journey reseeds. All at
   1440 with a mouse; J1, J4, J5, J6, J7 and J8 again at 375 by touch; J3, J5, J6 and J9 by keyboard alone.
   1. **One current item.** With the tree at the current place's level, on `/app`, `/calendar`, `/search`, `/settings`, `/settings/agents`,
      `/settings/archived-projects`, the root's first page, Todos, Archive, Reflections, Kitchen, Cabinets,
      Legacy attic and Legacy shelving: exactly one element inside the tree's landmark has `aria-current="page"`. Its name,
      less an "Archived" mark, equals the page's `h1` per Q5 and Q6 and is contained in `document.title`.
      Under `forcedColors: 'active'`, the current item's computed outline, border or bar differs from its
      neighbour's. Under Q5 (d), root Archive's origin links and a disabled page's fallback notice do not call
      the root's first page "Home". On Cabinets, after the chevron, the top level shows Home renovation with
      `aria-current="location"` and no `aria-current="page"` in the landmark; choosing Kitchen's breadcrumb pill
      returns the tree to the root level with Kitchen current.
   2. **One tree.** On Kitchen, the tree's landmark has exactly one link to `/projects/project-kitchen` and
      the page has no control named "Show project navigation".
   3. **Skip link, landmarks, outline.** From a fresh load of Cabinets, the first Tab focuses "Skip to
      content" and Enter moves focus into `main`. Every route in J1 has one `main`, and the first heading in
      document order is the `h1`.
   4. **Breadcrumb.** Cabinets shows "Home renovation › Kitchen › Cabinets"; the last item is current text;
      Kitchen's link opens Kitchen; on `/settings/agents` it shows "Settings › AI & Agents". No link in the
      breadcrumb or the tree has `text-decoration: underline` at rest; each breadcrumb link has a background
      token and a visible focus ring; at 375 each is at least 44 px tall.
   5. **Add workstream.** From the pencil ("Edit project") menu's "Add workstream" while on Kitchen, and again
      from More's, Parent is preselected "Kitchen"; on
      a root page it is "Home renovation"; on Legacy shelving it is "Home renovation" (Q15 (a): the nearest eligible ancestor, here the root). Create "Pantry": the
      URL becomes Pantry's, its `h1` has focus, the tree shows Pantry under Kitchen, current, with the same
      row shape as Cabinets; the toast says "Created Pantry under Kitchen." with Undo. Undo from the toast (Q13 (b)):
      the URL becomes Kitchen's, Kitchen's `h1` has focus, Pantry is gone from the tree, and the toast says
      "Undone: Created “Pantry”." with "Open Pantry to redo", which opens Pantry's "Creation undone" with Redo;
      after the toast has gone, Back from Kitchen reaches the same page.
      Escape from the dialog returns focus to the pencil (or More) at 1440
      and to Menu at 375 (R2). A refused create (host fault) keeps the dialog, the draft and focus.
   6. **Page settings.** The pencil's menu item is named "Pages of Home renovation…" and More holds the same
      item on Kitchen. The popover opens anchored under the pencil (its box's top within 16 px below the
      pencil's bottom, horizontally overlapping it). Enabling Reflections adds it under the root, after Todos and
      Archive in the kinds' order; Escape returns focus to the pencil (or More). At 375, opening it from the
      drawer's pencil menu closes the drawer, and closing it returns focus to Menu.
   7. **Phone.** At 375 there is one navigation control, Menu. With it closed, Cabinets's breadcrumb shows the
      path and the header's height is at most 203 px. Opening it shows the root level with Cabinets current and
      in view, the chevron and the pencil on one row at its top (their vertical centres within 2 px, each at
      least 44 px), and no control named "Close". Choosing Garden closes it and focuses `main`. Escape, the
      backdrop, and the focus-visible "Close navigation" button (reached by Tab from the last row, visible
      once focused) each close it and return focus to Menu. A resize to 1440 closes it.
   8. **Archived (Q11 (a)).** Legacy attic is current and marked "Archived"; Legacy shelving, while current, is
      shown under Home renovation › Legacy attic, Legacy attic a row marked "Archived"; axe finds no
      `color-contrast` node in the tree at 1440 or in the open drawer at 375, in either theme; leaving either
      removes it from the tree; Home renovation's level has no "No workstreams yet".
   9. **Keyboard and disclosure (Q4 (a)).** On Cabinets, Tab reaches the chevron, the pencil, the root link,
      each page link, and each workstream link and expand button in order; Enter or Space toggles Garden's
      children (created through the host API) and the toggle's `aria-expanded` follows; a workstream opened by hand
      stays open after navigating to another page of the root. Enter on the chevron shows the top level with
      focus on Home renovation's row. Enter on the pencil opens its menu with focus on the first item; Down and
      Up move between the two; Escape closes it and focus is on the pencil; Tab closes it. At 375 in the open
      drawer, Escape in the pencil menu closes only the menu (the drawer stays, focus on the pencil). The chevron and the
      pencil show their tooltip on hover and on keyboard focus.
   10. **Deep tree.** Five nested workstreams created through the host API under Cabinets: the deepest is
       current, its ancestors are expanded, indentation stops at the fourth level, and the breadcrumb names
       all eight levels.
   11. **Width.** On the root's first page at 1024×768, the tree's landmark is at most 256 px wide, the first
       section frame's top is inside the viewport, and the tree stays in view while `main` scrolls.
   12. **Titles.** `document.title` for Cabinets, root Todos, `/settings/agents` and an unknown project id
       equals Q6's format.
5. `apps/e2e/phone-layout.spec.ts` keeps every drawer rule of the phone decision (trap, Escape, backdrop,
   inert, resize, a failed create reopening the form); its Close cases move to the focus-visible "Close
   navigation" button (decision 4), and its column cases change.
6. The core-task scripts (`apps/e2e/ux/tasks.ts`, T01–T12) run on the "after" build with no task above its
   baseline click count except T08 (+1, accepted with the pick), and no new dead end (T10's predates this slice and stays as recorded at step 0). Each script takes before/after locators, keyed on `UX_BEFORE` directly as
   `cascading-archive-verification.ts:17` does, not on `legacyBefore`, which `UX_OBJECTS=1` always makes false
   (`tasks.ts:19`, `capture.ts:18`) (T08 and the `page-settings`
   state name the gear "Project page settings for Home renovation", `tasks.ts:117`, `capture.ts:34`), and
   T02's "Choose Kitchen as parent" step is skipped, at zero clicks, when Parent already shows Kitchen. With B,
   T02 and T08 open the pencil before their item, so each adds that click and T02's skipped choice takes one
   away: T02 stays at its baseline (3) and T08 rises by one (3 → 4) (through More it costs the same). T08 is
   therefore **a known regression of one click**, accepted with the
   pick (decision 3 moved the action behind the pencil); the "after" run records it, and the Outcome names it.
7. The sheet (Capture scope) has zero gate failures and goes to the user for **Gate 2**.
8. **Real use** after Gate 2: `nested-projects` and `busy-week` at 1440 mouse, 1440 keyboard and 375 touch,
   with notes in `.prototype/notes.json` under slice 81. One MCP `create_project` under Kitchen checks that the
   tree refreshes from a live frame.

## Capture scope

Rig: `apps/e2e/ux/slice81.config.ts` on ports 4257 and 4357 (never 4200 or 4310; no other rig runs at the
same time), `.prototype/ux-slice81.json`, a baseline build at the accepted plan's commit in
`apps/e2e/ux-output/slice81-baseline-web/`, and `build-sheet.mjs --profile 81`. At most two browser jobs;
`route.fallback()` in routes, never `route.continue()`. The shared capture steps that open the column
(`ux/capture.ts:25`, `ux/tasks.ts:64`) already skip when the control is absent; the locators that name the gear
or "Add workstream" get before/after alternatives (Acceptance item 6).

**Must change (light and dark, at every width the matrix has):** the navigation region of every matrix cell,
and the header region of each project cell (profile 81 applies the header rule only to cells that have a
project header: not calendar, search, Settings, `/prototype/*` or `not-a-route`). The region selectors are
`#shell-navigation` (the sidebar wrapper, also the drawer) and `app-project-header`.

**Runtime contexts** in `ux/navigation-tree-verification.ts` (light at 1440, dark at 375), captured on both
builds unless marked after-only: `kitchen`, `cabinets`, `kitchen-menu-open` (375),
`add-workstream-kitchen`, `page-settings-open`, `legacy-shelving`, `forced-colours-kitchen`; after-only:
`deep-tree`, `skip-link-focused` (no skip link exists before), `edit-project-menu-open` (1440 and 375 drawer),
`all-projects-level` (Cabinets after the chevron) and `drawer-dismiss-focused` (375). Matrix cells used as pairs: `nested-projects-project` (1440, 1024, 375), `todos`, `archive`,
`settings-agents`, `nested-projects-dashboard`, `kitchen-archived` (Legacy attic), `kitchen-page-settings`,
`kitchen-work-create`, `phone-menu`.

**Core tasks and runtime contexts.** As in Slices 77–80, the config sets `UX_OBJECTS=1`, so `capture.ts` skips
its legacy "core task baseline" (`capture.ts:169`; without the flag `legacyBefore` turns on, `tasks.ts:19`), and
the slice's verification file runs `runCoreTasks` (as `objects-verification.ts:167` does). Step 0 creates
`navigation-tree-verification.ts` with only that core-task test, and `testMatch` is `['capture.ts',
'navigation-tree-verification.ts']`. Step 13 adds the runtime contexts to the same file and runs them once with
`UX_BEFORE=1` against the baseline kept from step 0, then without it. That before run's core-task counts must
equal step 0's; a difference is a rig fault to fix, not a new baseline.

**`kitchen-collapsed`** clicks the first `button(/^Collapse /)` (`capture.ts:48`), a section's collapse. The
tree's disclosure buttons must not match it: under B only workstreams with children have one, named "Show/Hide
Kitchen's workstreams" (not "Collapse …"), and the locator
is scoped to `main` on both builds.

**Census exceptions:** profile 81 retires `build-sheet.mjs:58`'s `project-nav__breadcrumb` exception (owned by
slice 7) and adds exceptions only as Q14 decides.

**Must not change:** the content region of every cell (below the header), compared by the profile's DOM census
(roles, names, text) rather than pixels, because the freed width reflows it, **except these expected census
differences:** the dashboard's `main` → `section`; Archive's nested heading and region; the Archive origin
path; Todos's "What is coming up"; the page `h1`s that Q6 changes; and the labels Q5 changes. Also unchanged:
the Design Lab panels other than `navigation` and the new breadcrumb specimen; every dialog, toast and lift that
is not navigation's.

## Visual acceptance

| Pair | What it shows |
|---|---|
| `nested-projects-project` 1440 before/after | Two trees → one, with the root's pages; header edge aligned (L7-001, L1-006) |
| `kitchen` 1440 | Kitchen marked; root-page scope labelled (L7-002, L7-020) |
| `cabinets` 1440 | Breadcrumb ending at Cabinets above the `h1` (L7-004) |
| `todos` 1440 | The page named once (L7-018) |
| `archive` 1440 and 375 | One Archive heading; origin path readable (W1-049, W2-030) |
| `nested-projects-project` 1024 | Content takes most of the width; first section in view (L7-007, L1-013) |
| `kitchen` 375 and `kitchen-menu-open` 375 | One pattern; current place visible closed (L7-005, L7-006) |
| `nested-projects-project` 375 | Header within a quarter of the screen (L1-014) |
| `settings-agents` 1440 | Settings child marked, breadcrumb back (L7-010) |
| `kitchen-archived`, `legacy-shelving` | Q11's archived cases (L7-008) |
| `nested-projects-dashboard` 1440 light and dark | "Home" per Q5; the same marker in both themes (L7-003, L2-012) |
| `forced-colours-kitchen` | Current item distinct (L5-008, L5-017) |
| `add-workstream-kitchen` | Parent "Kitchen" (W1-008) |
| `page-settings-open` 1440 and 375 | Labelled control naming the root (W1-044, W2-026) |
| `skip-link-focused` | The skip link on focus (L5-014) |
| `edit-project-menu-open` 1440 and 375 | Chevron and pencil on one row; the menu's two items (decision 3) |
| `all-projects-level` | The top level inside a project, the root marked as location (B) |
| `drawer-dismiss-focused` 375 | The drawer without Close; its focus-visible dismiss (decision 4) |

## Behaviour vs. appearance

**Behaviour changes**; this is an intent change under §77.

**Tests that change with intent** (in the step that changes the behaviour):
- `core/shell/sidebar/sidebar.spec.ts` (23): the Projects-tree cases move to the tree's; the create form,
  loading, failure and empty cases stay.
- `core/shell/app-shell.spec.ts` (30): drawer cases stay; skip link, context input and handler cases added.
- `features/projects/project-page-navigation.spec.ts` (20): deleted with the component; gear cases move to
  `page-settings-popover.spec.ts`, tab cases to the tree's spec.
- `features/projects/project-workspace-shell.spec.ts` (79): column collapse and column focus cases deleted;
  context publication, handler, `ArchiveFocusRequest`, deferred-lift and create-then-navigate cases added.
- `features/projects/work-create-dialog.spec.ts` (8): the root default becomes the open-workstream default.
- `features/projects/project-workspace-store.spec.ts` (77): `createWorkstream` returns the new id.
- `app.routes.spec.ts` (4): titles and the alternatives route (added at step 1, removed at step 3).
- `apps/e2e/phone-layout.spec.ts:228` (gear and Work in the column) and `:323` (column re-collapse).
- `apps/e2e/work-navigation.spec.ts`: all four; "Work plus creates once without navigation" reverses.
- Locators only (the journeys' intent is unchanged; each is fixed in the step that breaks it): `web.spec.ts`,
  `page-history.spec.ts`, `project-creation-history.spec.ts`, `lifts.spec.ts`, `canvas-editing.spec.ts`,
  `project-history.spec.ts`, `placement.spec.ts`, `states.spec.ts`, `empty-archived-editing.spec.ts`,
  `primitives.spec.ts`, `cascading-archive.spec.ts`, `archived-projects.spec.ts`, `feedback.spec.ts`,
  `mcp.spec.ts`, `task-lifts.spec.ts`. New locators are role-based.
- Stories and Lab: `sidebar.stories.ts`, `project-page-navigation.stories.ts` (deleted),
  `work-create-dialog.stories.ts`, the Lab's `navigation` panel (`live-panels.html` and `.ts`).

**Must stay green untouched:** every domain, contract, host and MCP test; the four acceptance scripts; the
canvas, section, task and dashboard component specs except the dashboard's landmark and Q5/Q6's labels.

**Earlier evidence tools:** `apps/e2e/ux/*-verification.ts` for Slices 73–80 locate the column. They run only
under their own configs, not in `pnpm test` or `pnpm e2e`, and stay as their frozen records' tools with a
one-line header note each.

## File-level change list

Confirmed for B at step 3 (2026-11-10).

### Steps 1–2 — alternatives (deleted at step 3, in `ea12164`'s history; the summary stays)

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/prototype/navigation-alternatives/navigation-alternatives-page.ts`, `.html`, `.scss` | create | Lazy page: full-viewport layer, `at` and `keys`, stand-in workspace |
| `apps/web/src/app/prototype/navigation-alternatives/option-a.*`, `option-b.*`, `option-c.*` | create | The three specimens |
| `apps/web/src/app/prototype/navigation-alternatives/navigation-alternatives-page.spec.ts` | create | One smoke case per option: renders, one current item |
| `apps/web/src/app/prototype/navigation-alternatives/specimen-model.ts`, `specimen-tree.*` | create (step 1) | The shared data and the row renderer for both keyboard models |
| `docs/architecture/web/prototype-tooling/what.md` | modify | The specimens' row while they exist |
| `apps/web/src/app/app.routes.ts`, `app.routes.spec.ts` | modify | `/prototype/navigation/:option`, `loadComponent`; the doc comment counting `prototype/*` routes |
| `apps/e2e/ux/navigation-alternatives.ts`, `apps/e2e/ux/slice81-alternatives.config.ts` | create | Captures and measurements |
| `docs/roadmap/70-ui-ux/tooling/build-navigation-alternatives.mjs` | create | The comparison sheet |
| `docs/roadmap/70-ui-ux/alternatives/slice81-navigation.md` | create | Committed summary and recommendation |
| `docs/architecture/web/prototype-tooling/{overview,how}.md` | modify | The route while it exists, then its removal |

### Core

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/core/shell/navigation-context.ts` (+ `.spec.ts`) | create | R2's keyed project place and handler registration |
| `apps/web/src/app/core/shell/sidebar/sidebar.ts`, `.html`, `.scss`, `.spec.ts`, `.stories.ts` | modify | B's tree: the two levels and the level state; destinations, Projects group, roots as links, settings children at the top; the action row, root row, pages and workstreams at the root level; marker; workstream disclosures; themed New project; forced-colours shapes |
| `apps/web/src/app/core/shell/sidebar/tree-model.ts` | create (step 4) | `rootLevelOf`: the root level from the place over the projects read |
| `apps/web/src/app/core/shell/sidebar/project-tree-item.ts` (`.scss` deleted at step 4; rows are the global `.tree-link`) | modify | One row for every workstream; depth cap; archived marks in a contrast-passing token colour |
| `apps/web/src/app/core/shell/sidebar/edit-project-menu.ts`, `.html`, `.scss`, `.spec.ts` | create | The pencil button and its `popover="auto"` menu (two items, `menuKeys`), its tooltip, an archived root's unavailable Add |
| `apps/web/src/styles/_controls.scss` | modify | The tree's one `.tree-link` row and current marker (step 4); The token-styled tooltip on hover and focus; 44 px below 48rem |
| `apps/web/src/app/core/shell/shell-commands.ts`, `shell-store.ts` (+ specs) | modify | `refresh()` made public; `SHELL_COMMANDS.refreshProjects()` calls it |
| `apps/web/src/app/core/shell/app-shell.ts`, `.html`, `.scss`, `.spec.ts` | modify | Skip link; context input and handler calls; drawer closes before a lift; current item in view; lift tokens on the drawer; Close removed, the action row at the drawer's top, the focus-visible "Close navigation" as its last Tab stop |
| `apps/web/src/app/core/navigation/document-title.ts` (+ spec) | create | `TitleStrategy` per Q6 |
| `apps/web/src/app/app.config.ts` | modify | Provide the `TitleStrategy` (no adapter change) |
| `apps/web/src/app/app.routes.ts`, `app.routes.spec.ts` | modify | Route `title` data |

### Shared

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/shared/components/breadcrumb/breadcrumb.ts`, `.html`, `.scss`, `.spec.ts`, `.stories.ts` | create | The breadcrumb and its inline links |
| `apps/web/src/app/prototype/design-lab/panels/live-panels.html`, `.ts` | modify | Tree states and the breadcrumb specimen |

### Features

| File | Change | Responsibility |
|---|---|---|
| `features/projects/project-workspace-shell.ts`, `.html`, `.scss`, `.spec.ts` | modify | Publish the context; register handlers; deferred popover and dialog hosts with `@error`; `closeWorkCreate` takes the opener; create → refresh → navigate → focus; the create's toast after the navigation and its Undo's return to the parent (Q13 (b)); delete the column and its collapse; `ArchiveFocusRequest` |
| `features/projects/project-page-navigation.ts`, `.html`, `.scss`, `.spec.ts`, `.stories.ts` | delete | The column |
| `features/projects/project-work-item.ts`, `.scss` | delete | The column's work row |
| `features/projects/page-settings-popover.ts`, `.html`, `.scss`, `.spec.ts` | create | The gear's popover, anchored to a given opener |
| `features/projects/work-create-dialog.ts`, `.html`, `.spec.ts`, `.stories.ts` | modify | Parent default from the open workstream; an ineligible one defaults to its nearest eligible ancestor (Q15 (a)) |
| `features/projects/project-workspace-store.ts`, `.spec.ts` | modify | `createWorkstream` returns the new id |
| `features/projects/history/project-history-store.ts` (+ spec), `core/history/receipt-undo.ts` | modify (Q13 (b)) | Mark a committed receipt Undo, which today is told from a stale one only by its message (both are `tone: 'status'`, `undoReceipt`): an optional field on `ReceiptUndoResult` |
| `features/projects/history/history-feedback.ts` (+ spec) | modify (Q13 (b)) | "Created Pantry under Kitchen." |
| `core/history/receipt-toast.ts` (+ spec) | modify only as the landing's focus needs (Q13 (b)) | `undo` resolves with its result, or leaves focus to the landing instead of the toast's Dismiss |
| `features/projects/project-header.ts`, `.html`, `.scss`, `.spec.ts` | modify | Breadcrumb slot; phone fold (Q10 (a)) with history and More on the name row; left edge (L1-006) |
| `features/projects/project-more-menu.ts`, `.html` (+ spec) | modify | "Pages of Home renovation…" and "Add workstream" (decision 3: both also in More) |
| `features/projects/pages/todos-page.html`, `reflections-page.html`, `archive-page.html`, `archive-page.ts` | modify | Page `h1`s per Q6; Todos's second heading; Archive's single heading |
| `features/projects/archived-region/archived-region.html`, `.ts` (+ spec) | modify | One region; origin path with breadcrumb links |
| `features/projects/project-page-registry.ts`, `shortcuts/shortcut-frame.ts`, `archived-region/archived-region.ts`, `pages/archive-page.ts`, fallback notice, restore toasts | modify (Q5 (d)) | In-content mentions of the root's first page use the project's name ("Showing Home renovation instead") |
| `features/dashboard/dashboard-page.html` (+ spec) | modify | `main` → `section` |
| `features/settings/settings-page.ts`, `agents/agent-connections-page.*`, `archived-projects/archived-projects-page.*` | modify | Breadcrumb "Settings › …" |

### E2E and evidence

| File | Change | Responsibility |
|---|---|---|
| `apps/e2e/navigation-tree.spec.ts` | create (step 4: the marker; step 12: the journeys) | Acceptance item 4 |
| `apps/e2e/phone-layout.spec.ts`, `work-navigation.spec.ts` | modify | §77 rewrites |
| `apps/e2e/project-tree.ts` | create (step 6) | Tree locators and the pencil's items for the rewritten specs |
| `apps/e2e/project-creation-history.spec.ts` | modify (step 7) | §77: the workstream half creates and lands on the new workstream; its toast assertion (`:101`) becomes "Created Field study under …", and the `[data-toast-open]` click and URL wait (`:103-105`) go, since the create already lands there; the header's Undo still lands on "Creation undone"; the root half is unchanged |
| The fifteen specs under Behaviour vs. appearance | modify | Locators |
| `apps/e2e/ux/capture.ts`, `ux/tasks.ts` | modify | Before/after locators for the gear and Add workstream; T02 skips choosing a parent already chosen |
| `apps/e2e/ux/slice81.config.ts`, `ux/navigation-tree-verification.ts` | create | Rig and runtime contexts |
| `apps/e2e/ux/*-verification.ts` (73–80) | modify | One-line frozen-tool header note |
| `docs/roadmap/70-ui-ux/tooling/build-sheet.mjs`, `build-sheet.test.mjs` | modify | Profile 81: region rules, content census exceptions, the retired `project-nav__breadcrumb` exception |

### Documentation (in the step that changes the behaviour; step 13 sweeps)

| File | Change |
|---|---|
| Spec §23, §26 | The picked tree; breadcrumbs, titles, skip link, phone, Add workstream; §26's header rule if Q6 (i) |
| `docs/decisions/2026-10-one-navigation-tree.md` | Amendment: the pick and the answers to Q4–Q11, Q14 and Q16 (**done at step 3**) |
| Dated amendments: `2026-09-phone-navigation-drawer.md`, `2026-09-where-the-project-navigation-column-lives.md`, `2026-09-project-navigation-gear-and-work-create.md`, `2026-09-optional-page-management-lives-in-project-navigation.md`, `2026-10-creation-defaults-follow-the-open-work.md`, `2026-10-route-focus-lands-lost-focus.md`, `2026-09-project-header-history-controls.md`, `2026-11-empty-workspace-offers-the-first-project.md` | What changed for each |
| TH11's other reopened entries: `2026-09-reactivating-under-an-archived-ancestor.md`, `2026-09-actionable-archive-and-archived-projects.md`, `2026-09-project-workspaces-and-subproject-work-units.md` | An amendment where this slice changes them (Q11, origin path); otherwise a note that they stay as written |
| New: `2026-11-navigation-reads-project-place-from-a-context.md` (R2), `2026-11-document-titles-and-skip-link.md` (Q6, R3), `2026-11-undoing-a-new-workstream-returns-to-its-parent.md` (Q13 (b), written at step 7), `2026-11-a-root-first-page-is-named-by-its-project.md` (Q5 (d), step 11) | §78 entries |
| Dated amendment (step 7): `2026-09-project-creation-history.md` | The toast's Undo of a new workstream now leaves its URL for the parent; recovery at the URL (Redo) is unchanged and reached by the toast's link |
| `docs/decisions/README.md` | Index |
| `docs/architecture/web/{overview,why,what,how}.md`, `web/core/*`, `web/projects/*`, `web/dashboard/how.md`, `web/prototype-tooling/*`, `testing/{what,how}.md` | What is now true |
| `docs/guides/first-milestone-walkthrough.md`, `README.md` | Where they name the column or the gear |
| `docs/roadmap/completed/70-ui-ux-overhaul.md`, `docs/roadmap/goals.md` | Handoff; comb item 1 closed; slice 81.1 queued (Q1 (a)) |

## Implementation sequence

One fresh session per step. **"Green" at the end of a step** means `pnpm test`, `pnpm lint`, and every e2e
spec the step touched or broke, fixed in that step. Each step commits, updates the State header and records
the bundle after any web change.

0. **Rig and "before"** (Q1, Q2, Q3, Q12, Q13 and Q15 answered on 2026-11-09): `slice81.config.ts`, copied from
   `slice80.config.ts` with its ports, `.prototype/ux-slice81.json` and `UX_BEFORE` serving
   `apps/e2e/ux-output/slice81-baseline-web/browser`; the baseline is built in a temporary `git worktree` at the
   accepted plan's commit (`pnpm install --offline`, `pnpm --filter web build`), its `dist/web/browser` copied
   there and the worktree removed; `UX_OBJECTS=1` and the `testMatch` from Capture scope; the before/after
   locators in `capture.ts` and `tasks.ts` (Acceptance item 6); `navigation-tree-verification.ts` with its
   core-task test; the "before" matrix and the core-task counts. `slice81-alternatives.config.ts` (step 2) uses
   `.prototype/ux-slice81-alternatives.json`. Re-check each in-scope finding against the baseline. Measure lazy `/settings` and lazy
   `/search` (Q12 (a)'s pre-approved payment) in a temporary build, then revert it.
1. **Alternatives: specimens.** R1's route, options A–C, both keyboard models, Q16's options for a non-current
   root, the `showPopover({ source })` probe, the smoke spec. Verify the
   initial bundle is unchanged.
2. **Alternatives: captures and sheet.** Capture, build the sheet, write the summary and its recommendation.
   **End with `CHAIN: STOP`.** The user picks and answers Q4–Q11, Q14 and Q16.
3. **Firm up the plan.** Record the pick and answers (decision amendments). Rewrite J1, J6 and the page-settings rows if C is picked. Make every **(pick)** item and steps
   4–15 exact. Review the changed plan until a round has no substantive findings (AGENTS.md step 2). Delete the
   alternatives route and files. **Done 2026-11-10: B** (R1's Outcome).
4. **Context and current place** (tests first): `navigation-context`, handler registration, `AppShell`'s input;
   the tree's data model in B's two levels (top: destinations, Projects with live roots as links, Settings and
   its children; root: the root row, its enabled pages from the context, its workstreams), the level resetting
   on navigation, the marker in both themes and forced colours, `location` on the root after going up. The column still exists; the tree uses its own data attributes, so the column's data-attribute
   locators do not collide, and any role-based locator that now matches twice is scoped in this step.
5. **Tree interaction** (tests first): the action row (chevron: level up, focus to the root's row; the
   pencil button and its menu, `edit-project-menu`, with `menuKeys`, Escape focus return, tooltips, 32/44 px);
   workstream disclosures (Q4 (a)), depth cap, archived cases with the contrast-passing colour, forced-colours
   shapes, no underlined links, sticky scrolling, Lab panel and stories. The pencil's items emit outputs that
   `AppShell` turns into no-ops until step 6 (no handler yet means no pencil, R2).
6. **Lifts move** (tests first): the deferred popover and dialog hosts with `@error`, opened by handlers from
   the pencil menu and from More's two new items; anchoring under the menu's button with `position-anchor:
   auto` (R2, step 3's choice), focus return to it; from the drawer's pencil menu (menu closes, drawer closes,
   the lift opens with Menu as return target). T02 and T08's `nav81` locators open the pencil first. The column's gear and plus
   are removed in this step, so there is one popover id; `phone-layout.spec.ts:228` and `work-navigation.spec.ts`'s
   gear case move to the pencil menu's items here.
7. **Create opens the workstream** (tests first): Parent default (Q15 (a)); `refreshProjects`; navigate and
   focus; Q13 (b)'s toast and the toast Undo's return to the parent; rewrite `work-navigation.spec.ts` and the
   workstream half of `project-creation-history.spec.ts`; the decision entry
   `2026-11-undoing-a-new-workstream-returns-to-its-parent.md` and the creation-history amendment.
8. **The column goes** — **moved into step 6** (Open question 18 (a), 2026-11-13): the column, its pages and work tree,
   collapse and focus request, `ArchiveFocusRequest`, the redirect focus case, `phone-layout.spec.ts:323`'s rewrite and
   every broken locator are done there. **Nothing remains for step 8**; a later session skips it (the token
   `--layout-project-column-width` stays, used by controls and progress styles, outside this slice).
9. **The phone pattern** (tests first): the drawer's current item in view, lift tokens on the drawer, Q9 (a);
   Close removed, the chevron and pencil on the drawer's top row (44 px), the focus-visible "Close navigation"
   as the last Tab stop; `phone-layout.spec.ts`'s Close cases move to it; the phone decision's amendment; the
   phone journeys.
10. **Breadcrumb and header** (tests first): the component (themed pills; an `inline` variant for the
    Archive origin sentence), story and Lab specimen; the header, Settings children and the origin path;
    Q14 (a)'s 44 px on touch and the origin's census exception; the phone fold with history and More on the
    name row; the header's edge.
11. **Titles, skip link, landmarks and headings** (tests first): `TitleStrategy` and its effect, Q6 (a)'s
    "Todos · Home renovation · Canvas Work Manager"; skip link; dashboard `main`; Archive's heading; Q5 (d)'s
    in-content names and its decision entry; Q6 (i)'s `h1`s.
12. **Journeys**: `navigation-tree.spec.ts`; the full `pnpm e2e`.
13. **Docs sweep and sheet**: spec, decisions, architecture, guides, README, `pnpm docs:check`; profile 81, the
    verification contexts, the "after" capture and core-task counts (T08's accepted +1), zero gate failures.
14. **Review**: diff reviews (correctness, spec, boundaries, acceptance, docs), fixes, re-capture. **Stop for
    Gate 2.**
15. **After Gate 2**: real use (Acceptance item 8), Outcome, `roadmap.mjs complete`, the umbrella's handoff.

## Test plan — tests first

Steps 4–11 write these first and watch each fail for the right reason. Firmed for B at step 3.

| Test | Proves |
|---|---|
| `navigation-context.spec.ts`: a new shell for the same root replaces the place without an empty frame; a `NavigationEnd` outside `/projects/` clears it | No flicker across the two route configs |
| `navigation-context.spec.ts`: a handler registered then disposed is not called; a re-created shell's handler is the one called, once | No replayed commands |
| `navigation-context.spec.ts`: a failed or not-found load clears the root's pages and current | Unavailable projects mark nothing |
| `sidebar.spec.ts`: exactly one `aria-current` per place (dashboard, settings child, root page, workstream, archived) | One current item |
| `sidebar.spec.ts`: the current marker is a shape token in both themes | L5-008, L2-012 |
| `sidebar.spec.ts`: with `nestedProjects` off, workstreams no longer appear as top-level rows (a behaviour change) | The flag's new meaning |
| `sidebar.spec.ts`: Archive listed while current and hidden; a kind with no renderer not listed | Slice 74 and §23 rules |
| `sidebar.spec.ts`: outside a project the top level lists destinations, Projects (a label, no toggle) with live roots as links and no disclosure, and Settings with its children; inside one, only the root level | B's two levels (L7-022) |
| `sidebar.spec.ts`: the chevron shows the top level without navigating, marks the current root `aria-current="location"` with no `page`, and moves focus to that row; a place change resets the level | B's level |
| `sidebar.spec.ts`: a workstream opened by hand stays open across a place change in the same root | Disclosures |
| `edit-project-menu.spec.ts`: Escape in the open menu does not propagate (a parent `keydown.escape` listener is not called); Escape on a button with its tooltip showing hides it and does not propagate, a second Escape does; `app-shell.spec.ts`: at narrow width, Escape in the drawer's pencil menu closes only the menu and focuses the pencil | Escape layering in the drawer (step 3 review) |
| `edit-project-menu.spec.ts`: the pencil is named "Edit project" with `aria-haspopup="menu"` and `aria-expanded`; Enter opens the menu with focus on "Pages of Home renovation…"; Down/Up/Home/End move; Escape closes and focuses the pencil; Tab closes; each item emits once after the menu closes; an archived root's Add is focusable with `aria-disabled` and its reason | Decision 3 |
| `sidebar.spec.ts`: no element in the tree or the action row has an underline at rest; the chevron and pencil carry a tooltip from their name on hover and focus; the action row is one row (chevron and pencil vertically centred) | Decisions 2 and 3 |
| `sidebar.spec.ts`: ancestors of current expanded; depth 6 indents as depth 4 | Deep trees |
| `sidebar.spec.ts`: Q11's archived cases | L7-008 |
| `sidebar.spec.ts`: page settings names the root and Add workstream is described by it; an archived root's Add is focusable with its reason; no triggers without a handler | Scope labels; unavailable rule |
| `sidebar.spec.ts`: no heading in the tree precedes or outranks the page's `h1`; empty, archived-only, loading and failed states keep their words | L5-015; the empty-workspace decision |
| `sidebar.spec.ts`: Q4 (a): Tab order chevron, pencil, root, pages, workstreams with their expand buttons; Enter/Space toggles | Q4 (a) |
| `shell-store.spec.ts`: the now-public `refresh()` re-reads once; `app-shell.spec.ts`: `SHELL_COMMANDS.refreshProjects()` resolves after it | Deterministic freshness |
| `app-shell.spec.ts`: the first focusable is the skip link, and activating it focuses `main` | L5-014 |
| `app-shell.spec.ts`: a tree trigger inside the open drawer closes the drawer, calls the handler with Menu as the return target and no `source`, and focus returns to Menu when the lift closes; tapping Menu while the popover is open dismisses it | Lifts from the drawer |
| `app-shell.spec.ts`: the drawer opens with the current item in view; every earlier drawer case passes | Phone pattern |
| `app-shell.spec.ts`: the open drawer has no "Close" button; the chevron and pencil sit on its top row; the last Tab stop is "Close navigation", visually hidden until focused, and it, Escape and the backdrop each close the drawer and focus Menu | Decision 4 |
| `project-workspace-shell.spec.ts`: publishes pages, current kind and archived states; registers and disposes handlers | R2's writer |
| `project-workspace-shell.spec.ts`: a page-settings request opens the deferred popover with `source` set to the menu's button (the pencil or More); the popover has `position-anchor: auto`; Escape returns focus to that button; the `@error` state shows Reload page | Gear behaviour carried over (R2, step 3's choice) |
| `project-workspace-shell.spec.ts`: the dialog's `@defer` shows its `@error` state | Deferred dialog failure |
| `project-workspace-shell.spec.ts`: Open archive still lands on the Archive heading across shell instances (`ArchiveFocusRequest`) | The surviving half |
| `project-workspace-shell.spec.ts`: a tree link to a disabled page that §68 redirects keeps focus on the pressed link at desktop width; the notice shows | Redirect without the column hand-off |
| `work-create-dialog.spec.ts`: Parent defaults to the open workstream; to the root on a root page; to the nearest eligible ancestor when the open workstream is archived or under archived ancestry (Q15 (a); a deeper fixture where that ancestor is not the root) | W1-008, Q15 |
| `project-workspace-store.spec.ts`: `createWorkstream` returns the new id; a refusal keeps the draft | Create path |
| `project-workspace-shell.spec.ts`: after create, awaits `refreshProjects`, navigates and focuses the new `h1`; a failed refresh still navigates | W2-007 |
| `project-workspace-shell.spec.ts`: after a workstream create and the navigation, the toast says "Created Pantry under Kitchen.", its Undo becomes ready once Pantry's history is read, and it has no "Open Pantry" link | Q13 (b) |
| `project-workspace-shell.spec.ts`: a toast Undo that commits navigates to Kitchen (a push, not `replaceUrl`), focuses Kitchen's `h1[data-project-name]` whether or not focus was in the toast, and shows "Undone: Created “Pantry”." with "Open Pantry to redo" and no Undo; with the root as Parent it lands on the root's `/projects/:id` and its `h1` | Q13 (b) |
| `project-workspace-shell.spec.ts`: the create shows no cross-owner "Created “Pantry”." toast before it navigates; after the landing, Back returns to Pantry's URL and its "Creation undone" with Redo | Q13 (b) |
| `project-workspace-shell.spec.ts`: a stale ("That is no longer the latest change in Pantry."), gone ("That change can no longer be undone.") or refused toast Undo stays on Pantry with today's toast; an Undo that lands after the route left Pantry navigates nothing; the header's Undo on Pantry still lands on "Creation undone" | Q13 (b) boundaries |
| `project-history-store.spec.ts` (only if the store changes): `undoReceipt` marks a committed transition and not the stale result | Q13 (b) |
| `breadcrumb.spec.ts`: ancestors as links, current as text with `aria-current`; inline links | L7-004 |
| `archived-region.spec.ts`: one region; the origin path as breadcrumb links | W2-030, W1-049 |
| `project-header.spec.ts`: breadcrumb on a workstream; at narrow width the facts fold behind a disclosure (Q10) | L1-014 |
| `document-title.spec.ts`: a static route, a root page, a workstream, a Settings child, an unavailable project; the title changes when the context publishes after the load and after a rename | L7-019 |
| `dashboard-page.spec.ts`: no nested `main` | L5-011 |
| `project-more-menu.spec.ts`: "Pages of Home renovation…" and "Add workstream" on root and workstream routes call their handlers with the More button as `source` and `returnFocus`; the menu closes first | Both actions also in More |
| `sidebar.spec.ts`: the root level lists only enabled, renderable pages from the context (Archive while current); no root at the top level shows pages | Q16 under B |
| `breadcrumb.spec.ts`: links are pills (a background token, no underline) with the focus ring; the `inline` variant keeps content link style | Decision 2; Q14 (a) |
| `sidebar.spec.ts`: an archived row's colour token passes 4.5:1 against the sidebar surface in both themes (from the computed tokens) | Q11 (a), step 2 finding |
| `page-settings-popover.spec.ts`: the column spec's gear cases (fixed first page, pending, refusal, retry, Escape) | Behaviour preserved |

Failure and permission paths covered: a failed projects read; a failed or not-found project load; a refused or
failed create; a failed refresh after create; a page-settings write pending, refused or retried; a deferred
lift failing to load; an archived root's unavailable Add; an ineligible open workstream as Parent; a live page
change from another tab (J6 repeats with Reflections enabled through the host API from a second page, and the tree updates from the live frame).

## Boundaries touched

- **Components depend on gateway interfaces.** The tree takes inputs from `AppShell`; the popover and dialog
  keep their store. `app.config.ts` gains a `TitleStrategy` provider, which is not an adapter. The alternatives
  (disposable) inject `ShellStore` and the gateway interface directly and are deleted at step 3.
- **`core/` never depends on `prototype/` or `features/`.** The context is in `core/`, written by the feature
  through handlers it registers.
- **§20, no mega-store.** No page records enter `ShellStore` (R2).
- **Contracts once.** Page kinds come from `packages/contracts`; the context's view type is not a contract.
- **Tokens.** No literal colours, spacing or radii; the token lint covers the new styles, including styles held
  in TypeScript.
- **One prototype flag.** The alternatives route adds no `if (prototypeMode)`.
- **Domain, MCP, repositories, `Clock`:** untouched.

## Explicit non-goals

- The TH13 content layouts (slice 81.1), L7-009, L7-021, W1-041 and W4-016 (Q1 (a)).
- A projects index page, drag in the tree, favourites, or search in the tree.
- New routes for workstreams, or a change to the URL scheme.
- The agent connections card (slice 8) and product vocabulary (slice 9) beyond Q5's label.
- Any comb item other than item 1.
- A tablet-specific layout. The 48rem breakpoint stays.

## Open questions

**Answered on 2026-11-09 (user decision, at acceptance):** Q1 (a), Q2 (a), Q3 (a), Q12 (a), Q13 (b) and Q15 (a);
the user's words were "accept all except for #5 go with option b", #5 being Q13. Each answer is recorded under
its question; the options are kept as they were asked. **Answer at the pick (after step 2):** Q4–Q11, Q14 and Q16,
with the specimens in front of you. The specimens show each recommendation unless the question says otherwise.
Options marked **(amends)** contradict a line of the one-tree decision and would need an amendment.
**Answered on 2026-11-10 (user decision, at the pick):** alternative **B**, with decisions 2–4 (themed controls,
icon actions with the pencil menu, no visible Close in the drawer; R1's Outcome) and Q4–Q11, Q14 and Q16 as
recommended, re-read for B; Q7 and Q8 are superseded by decision 3 ("pencil menu + More"). Each answer is under
its question.

**1. What does this slice close?**
- *Context.* TH11 (33), TH13 (9) and TH15's Add workstream and gear part (9) are 51 findings. Six of TH13's are
  content layouts, not navigation (dashboard gutters, the Today widget, archive rows, the Markdown editor at
  375, reflow at 320). L7-009 (where archived things go) and L7-021 (history has no place) are concepts, not
  tree shape. W1-041 and W4-016 are TH15's shortcut half, which the brief left out.
- *Options.* (a) Take the navigation and header findings (the table above), plus TH02's three marker findings
  that Slice 71 deferred here; put the six TH13 content layouts in a follow-on slice 81.1; let the comb re-judge
  L7-009 and L7-021; send W1-041 and W4-016 to slice 9 or the comb. (b) Take all of TH13 here. (c) Also take
  L7-009 (add "Archived projects" to the tree) and L7-021.
- *Recommendation.* (a). The protocol asks for a sheet that fits one review screen, and a shell slice already
  changes every cell's navigation.
- *Impact.* (a): 42 closed and 1 advanced, plus 3 TH02 and 4 carried items; slice 81.1 queued before the comb.
  (b): six content regions join the "must change" set and the sheet roughly doubles. (c): two concept designs
  join a shape decision.
- **Answer (user decision, 2026-11-09): (a)**, as recommended. Navigation and header findings only; TH13's six
  content layouts go to a follow-on slice 81.1; L7-009 and L7-021 go to the comb; W1-041 and W4-016 to slice 9
  or the comb.

**2. What form do the alternatives take?**
- *Options.* (a) Live specimens behind a lazy `/prototype/navigation/:option` route over the real seeds, with a
  stand-in workspace (R1). (b) Static HTML mockups, like Gate 1. (c) Storybook stories with fixture data.
- *Recommendation.* (a). You can use the keyboard and touch in each, see real depth, and the code is lazy and
  disposable.
- *Impact.* (a): two sessions (steps 1–2). (b): one session, but the keyboard models and real depth cannot be
  tried. (c): similar cost to (a), but Storybook has no shell, so the phone pattern cannot be shown.
- **Answer (user decision, 2026-11-09): (a)**, as recommended. Live specimens over the real seeds.

**3. Which alternatives are built?**
- *Options.* (a) A, B and C as in R1, each with both keyboard models. (b) A and B only, which keeps the decision
  as written. (c) Different options you name.
- *Recommendation.* (a). C **(amends)** three lines of the decision (R1), but L7-018 and L7-020 point at pages beside the
  content, and the decision invites two or three shapes.
- *Impact.* (a): three specimens. (b): about a third less work in steps 1–2. Picking C needs a decision amendment.
- **Answer (user decision, 2026-11-09): (a)**, as recommended. Alternatives A, B and C, each with both keyboard
  models; if C is picked, the one-tree decision gets the amendment R1 describes.

**4. The tree's keyboard model and ARIA pattern.**
- *Options.* (a) Disclosure navigation: nested lists of links, expand buttons with `aria-expanded`, all in the
  Tab order; collapsed roots and the skip link keep Tab counts low. (b) An ARIA treeview (`role="tree"`,
  `treeitem`, `aria-level`, roving tabindex): one Tab stop, arrows, Home, End, type-ahead.
- *Recommendation.* (a). Links stay links (middle click, the screen reader's link list), the code is smaller,
  and it needs no key manager. Every specimen offers both (`keys=`), so you can try each.
- *Impact.* (a): J9 (a). (b): about 1–2 kB more, which puts R4's upper estimate at about 1,149 kB, so Q12's
  payment would very likely be needed; and a harder rewrite of every keyboard journey.

- *After the specimens (step 2).* Measured from Cabinets: the treeview cuts keys (A 4/7/7 against 15/9/18 to Garden / Todos / Website launch) and Tab presses to the first content without the skip link (6 against 24), but with the skip link both models take 6. B's treeview count to another root (15) includes a Tab back into the tree because the specimen drops focus after "‹ All projects". In the treeview the "Projects" group label becomes a 28 px `treeitem` at 375. Recommendation unchanged: (a).
- **Answer (user decision, 2026-11-10): (a)** disclosure links, as recommended. Under B the Tab order is the
  action row, the root, its pages, then its workstreams and their expand buttons; the chevron keeps focus in the
  tree (on the current root's row), fixing the specimen's dropped focus.

**5. Does "Home" keep its name?**
- *Context.* The workspace dashboard and each root's first page are both "Home" (L7-003, W4-005, L6-006). In one
  tree they would be one row apart, and the seed root is "Home renovation". The page label is hard-coded in at
  least `project-page-registry.ts:57`, `shortcuts/shortcut-frame.ts:130`, `archived-region/archived-region.ts:42`,
  `pages/archive-page.ts:76`, the fallback notice ("Showing Home instead") and restore toasts.
- *Options.* (a) Keep the dashboard "Home"; rename the root's first page "Overview" everywhere the web shows
  it (the `home` page kind in contracts and MCP is unchanged). (b) Rename the dashboard "Dashboard". (c) Keep
  both. (d) No separate row: the root's own row opens its first page, so the tree never says "Home" for it, and
  in-content mentions use the project's name ("Showing Home renovation instead").
- *Recommendation.* (d). It removes the duplicate word from navigation without inventing a new one, and the
  current item's name then equals the root page's `h1` (the project name). It is one label change, kept to
  where this page is named; other vocabulary stays with slice 9.
- *Impact.* (a) or (d): the sites above, their specs, and e2e locators that say "Home" on project pages. (b):
  the sidebar, the dashboard `h1` and their locators. (c): three findings stay open.

- *After the specimens (step 2).* The sheet's Q5 panel shows (a)–(d) in option A only. B's root row is the same link, so (d) should read the same there; in C the first page is a tab and needs a name (the specimen shows "Home"), so under C the choice is (a) or (b). Recommendation: (d), or (a) if C is picked.
- **Answer (user decision, 2026-11-10): (d)**. No separate Home row; the root's row opens its first page;
  in-content mentions use the project's name. Decision entry at step 11.

**6. Document titles, and the page heading on root pages.**
- *Context.* Every route is "Canvas Work Manager" (L7-019). Every root page's `h1` is the project name, so a
  page is named only by its highlighted tab, and Todos adds "What is coming up" (L7-018). §26 says the header
  "describes the project, not the page".
- *Options.* Title: (a) "Todos · Home renovation · Canvas Work Manager", most specific first; (b) "Home
  renovation – Todos | Canvas Work Manager". Heading: (i) the `h1` names the current item: on the root's
  first page and on a workstream it is the header's project name, as today; on Todos, Archive and Reflections
  the header's project name becomes the breadcrumb's root (no second title line) and the page's own `h1` names
  the page, and §26 is corrected; (ii) the header's `h1` stays the project name and the page name becomes the page's first `h2` **(amends)**
  (the heading would not agree with the current item).
- *Recommendation.* (a) and (i): the tab's name leads and the heading equals the current item (principle 8).
- *Impact.* (i) changes the `h1` on three pages, which several journeys locate by name, and §26's header rule.
  (ii) keeps §26 but leaves L7-018 half open (the page is named, but not by the `h1`).

- *After the specimens (step 2).* The specimens show (i): on Todos the `h1` is "Todos" under the breadcrumb "Home renovation › Todos"; on Cabinets it is "Cabinets". Recommendation unchanged: (a) and (i).
- **Answer (user decision, 2026-11-10): (a) and (i)**. Titles "Todos · Home renovation · Canvas Work Manager";
  the `h1` names the current page; §26 is corrected at step 11.

**7. Where page settings live.**
- *Options.* (a) The labelled control in the tree **and** "Pages…" in More. (b) Only in More **(amends)**. (c)
  Only in the tree.
- *Recommendation.* (a). The findings ask for "where the page is, or in the project's actions menu"; both cost
  one item each.
- *Impact.* (b) hides the setting from the tree it changes; (c) misses the place two auditors looked.

- *After the specimens (step 2).* In A the tree's "Pages of Home renovation…" wraps to two lines at the 240 px sidebar (B's unindented row ellipsizes; C's is a button in the tab row). Recommendation unchanged: (a).
- **Answer (user decision, 2026-11-10): superseded by decision 3, "pencil menu + More".** Page settings is a
  `menuitem` "Pages of Home renovation…" in the pencil ("Edit project") menu at the top of the tree, and the same
  item in More. It costs T08 one click (Done when).

**8. Where Add workstream starts.**
- *Options.* (a) A labelled "Add workstream" row at the end of the current root's workstreams in the tree.
  (b) Only in More **(amends)**. (c) Both.
- *Recommendation.* (a). It is where the result appears, and the dialog states the Parent.
- *Impact.* (c) is one more menu item.

- *After the specimens (step 2).* Under forced colours the action rows ("New project", "Pages of …", "Add workstream") lose their link colour and read as plain text, so they need a shape cue whatever the answer. Recommendation unchanged: (a).
- **Answer (user decision, 2026-11-10): superseded by decision 3, "pencil menu + More".** Add workstream is a
  `menuitem` in the pencil menu and an item in More, described "in Home renovation". The forced-colours finding
  is carried: themed controls keep a `ButtonBorder` outline (R3).

**9. The phone pattern.**
- *Options.* (a) The tree in the existing Menu drawer; the column toggle goes; the breadcrumb shows the current
  place. (b) As (a), plus the current place's name beside Menu in the top bar. (c) A bottom sheet.
- *Recommendation.* (a). It keeps the phone decision's tested focus rules, and the breadcrumb answers L7-005.
- *Impact.* (b): a top-bar change and its spec. (c): a new lift and new focus rules.

- *After the specimens (step 2).* The open drawer shows the whole deepest path (3/3) in every option, and the breadcrumb names the place when it is closed. Recommendation unchanged: (a).
- **Answer (user decision, 2026-11-10): (a)**, with decision 4: the drawer has no visible Close; the chevron sits
  top-left and the pencil top-right; dismissal by backdrop, Escape, a destination, Menu's spot, resize, and a
  focus-visible "Close navigation" as the last Tab stop (R3, Phone).

**10. The project header at 375.**
- *Context.* It takes about 40 % of the first screen (L1-014): icon, name, description, Status, Progress, Target
  date, history controls and More.
- *Options.* (a) Below 48rem, the description and facts fold behind a "Details" disclosure; name, breadcrumb,
  history and More stay. (b) Facts on one line and the description hidden on phones. (c) No change.
- *Recommendation.* (a). Nothing is lost, and the content starts in the top quarter.
- *Impact.* (a): one disclosure and its spec; the header-history decision gets an amendment. (b): the
  description is unreachable on phones. (c): L1-014 stays open.

- *After the specimens (step 2).* With (a)'s fold the header still ends at 274 px of 812 (34 %) in A and B and at 378 px (47 %) in C, whose tab row sits in the header; the top quarter is 203 px. The stand-in puts Details, and the history and More buttons, on rows of their own. Recommendation: (a), and that step 3 place history and More on the name row below 48rem (a small layout call); the alternative is to accept about a third of the screen.
- **Answer (user decision, 2026-11-10): (a)**, with history and More on the name row below 48rem, so the
  folded header fits within 203 px (Acceptance J7).

**11. Archived work in the tree.**
- *Context.* `ShellStore` reads archived projects but the sidebar filters them out (`shell-store.ts:66`; Slice
  79's rule, "the sidebar lists live projects only"). The domain itself drops only live work under an archived
  ancestor (`project-service.ts:98-112`): in `nested-projects`, Legacy attic (archived) is in the read, and its
  live child Legacy shelving is not, so the tree can show Legacy shelving only while it is current, through the
  context (R2).
- *Options.* (a) Archived items stay out of the tree except while current: then the current item is drawn
  under its real path, its live ancestors as ordinary rows, an archived ancestor as a muted row marked
  "Archived", and the item marked "Archived" if it is; an archived root that is current shows "Archived" and its
  pages. (b) Archived projects are always listed, muted and marked, under their parents (web-only: the read
  already has them); Legacy shelving still appears only while current. (c) While current, the item is only in
  the breadcrumb, and the tree marks its nearest listed ancestor `aria-current="location"` **(amends)**. (d) Never
  in the tree **(amends)** (both break "exactly one current item is marked").
- *Recommendation.* (a). It mirrors "Archive is listed while current", keeps Slice 79's rule and one current
  item, and shows the real path.
- *Impact.* (a): the tree renders rows from the context as well as from `ShellStore` (J8; the `legacy-shelving`
  and `kitchen-archived` pairs). (b): reverses Slice 79's rule, lengthens the tree on agent-heavy, and advances
  L7-009. (c): the current item is not in the tree. (d): L7-008 stays open.

- *After the specimens (step 2).* `legacy-shelving` and `legacy-archived` show (a): the real path, with Legacy attic as a muted row marked "Archived" (two lines at 240 px when it carries a disclosure, as in `legacy-shelving`). The muted row fails axe `color-contrast` in the open 375 drawer in B (2 nodes) and C (4), not in A, so it needs a contrast-safe colour rather than reduced opacity. Recommendation unchanged: (a).
- **Answer (user decision, 2026-11-10): (a)**. Archived shown only while current, under its real path, in a
  contrast-passing token colour (not opacity).

**12. What pays for the bundle?**
- *Context.* 10.7 kB of headroom. R4's estimate is +3.5 to +8 kB with Q4 (a); with Q4 (b) and Q16 (b) together
  it reaches about +11 kB, about 1,150.3 kB, over the ceiling. The fallbacks are probably small: the Settings
  page is about 2.5 kB of source and Search about 0.5 kB (step 0 measures them). This is answered before step 0,
  and re-asked at the pick if Q4 (b) and Q16 (b) are both chosen.
- *Options.* (a) Fit within the headroom; pre-approve lazy `/settings`, then lazy `/search`, used when a step's
  build would end above 1,148 kB (a 2 kB margin; at 1,150 kB the step stops regardless). (b) As (a), and also `@defer` the task-details drawer (14.7 kB in the
  metafile), which delays its first open by one chunk load. (c) Raise the ceiling: your call alone; the plan
  never does this.
- *Recommendation.* (a), with Q4 (a). Both routes are rarely the first page, and each is one `loadComponent`
  line. If you prefer Q4 (b) and Q16 (b) together, (b) is the payment that fits.
- *Impact.* (a): the first open of Settings or Search loads a small chunk. (b): a delay on the first task
  selection, and a lift journey to re-check.
- **Answer (user decision, 2026-11-09): (a)**, as recommended. Fit within the headroom; lazy `/settings`, then
  lazy `/search`, are pre-approved when a step's build would end above 1,148 kB. The ceiling stays 1,150 kB. If
  the pick takes Q4 (b) and Q16 (b) together, this question is asked again then.

**13. After creating a workstream and moving to it, what do the toast and Undo do?**
- *Context.* Navigating loads the new workstream's history, which clears the header's feedback
  (`project-history-store.ts:281-294`). The creation is the new workstream's first step, so its Undo removes the
  page being looked at. Creating a root project already navigates; its Undo lands on "Creation undone".
- *Options.* (a) The same as creating a root: the toast says "Created Pantry under Kitchen." with Undo; Undo
  removes it and lands on "Creation undone" with a link to Kitchen. (b) As (a), but Undo returns to Kitchen and
  focuses its heading. (c) No Undo in the toast; Undo is in the new workstream's header only.
- *Recommendation.* (a). W1-014 asks that creating a container behave the same everywhere, and the root's
  behaviour is tested.
- *Impact.* (a): a test for the toast surviving the navigation, possibly a small history-store change. (b): a
  new landing rule for workstreams only. (c): the toast differs from every other create's.
- **Answer (user decision, 2026-11-09): (b)**, not the recommendation. As (a), but Undo returns to the parent and
  focuses its heading. The rule, checked against the code (`project-history-store.ts` `undoReceipt` and
  `startGeneration`, `receipt-toast.ts`, `project-workspace-shell.ts`'s "Creation undone" recovery):
  - *Create* (as (a)): after the refresh and the navigation to Pantry, with focus on Pantry's `h1`, the toast says
    "Created Pantry under Kitchen." with Undo, polite, no link (Pantry is open); the sentence is a new helper in
    `history/history-feedback.ts` beside `crossOwnerFeedback`. The write's own report arrives while Kitchen is
    still shown, and the navigation starts a new history generation, which closes any toast
    (`receipt-toast.ts`'s generation effect). So the create does not announce today's cross-owner "Created
    “Pantry”." with "Open Pantry" before it navigates (its report is marked `feedback: 'own'`, which
    `announceCrossOwner` skips), and the shell shows the new toast after the navigation with the create's report; the receipt is Pantry's own history's first step, so Undo is offered once Pantry's
    history is read (`saving` until then).
  - *Undo from the toast:* when the undo transition **commits** (Pantry is removed), the shell navigates to the
    parent's `/projects/:id` (a push, not `replaceUrl`) and focuses its `h1[data-project-name]`, whether or not
    focus was in the toast (today `ReceiptToast.undo` focuses the toast's Dismiss, and its `close('write')`
    fallback could focus Pantry's recovery heading; the landing overrides both). When the parent is the root, that is the
    root's first page. Both routes are `/projects/:projectId`, so the shell is reused and its history starts a new
    generation; the result is shown after the parent's history is read: "Undone: Created “Pantry”." (today's
    `transitionResultFeedback` words), status tone, no Undo, with the link "Open Pantry to redo". The link opens
    Pantry's URL, where the creator's held Redo shows "Creation undone" with Redo, as the
    [creation-history decision](../../decisions/2026-09-project-creation-history.md) requires. The tree no
    longer lists Pantry once the shell refreshes. The toast closes itself after `TOAST_DISMISS_MS` like every
    status toast, and Kitchen's header Redo does not hold Pantry's creation, so **Back** from Kitchen is the
    lasting way to Redo: it returns to Pantry's URL and its "Creation undone". That is why the landing pushes
    rather than replaces. (A default, AGENTS.md §4, found in the acceptance review; the user may change it at
    the pick: keep this toast open until dismissed, or replace the URL and accept the toast as the only way.)
  - *Not committed:* "That is no longer the latest change in Pantry." is also `tone: 'status'`, so the landing
    keys on the commit, not the tone; it, a refusal or a failure stays on Pantry with today's toast and focus. An
    Undo that lands after the person left Pantry moves nothing (as `restoreFromBanner`).
  - *Unchanged:* the header's Undo on Pantry lands on "Creation undone" at Pantry's URL, with Redo (Slice 42,
    `project-creation-history.spec.ts`). Root creation is unchanged: it navigates without a toast, and its
    header Undo lands on "Creation undone". Only a new workstream's toast Undo leaves the page.
  - *Where:* `project-workspace-shell.ts` owns the create flow, the toast after the navigation and the landing;
    `history/history-feedback.ts` holds the new sentence. `core/history/receipt-undo.ts` gains an optional
    field on `ReceiptUndoResult` that `project-history-store.ts`'s `undoReceipt` sets on a committed transition,
    because otherwise only the message tells a committed Undo from a stale one; `core/history/receipt-toast.ts`
    changes only as far as the landing's focus needs (its `undo` resolving with the result, or skipping its
    Dismiss focus when the landing takes focus). Tests first, at step 7
    (Test plan). Recorded in a new `2026-11-undoing-a-new-workstream-returns-to-its-parent.md` with a dated
    amendment to `2026-09-project-creation-history.md`, both at step 7.

**14. How large are breadcrumb links on touch?**
- *Context.* The umbrella's primitives rule is 44 px targets on touch. Breadcrumb links are short words in a
  row, and the Archive origin path is a sentence. Slice 72 grew those inline links to 44 px, which broke the
  sentence (`note-2026-10-15-004`). WCAG 2.5.8 exempts links inline in running text. The sheet's census already
  carries a "slice 7" exception for the old column breadcrumb (`build-sheet.mjs:58`).
- *Options.* (a) The navigation breadcrumb's links are 44 px tall on touch (the row is 44 px, links padded to it,
  with at least 24 px between them); the Archive origin sentence keeps inline links under WCAG's exception, with
  a named census exception. (b) Both inline, with census exceptions. (c) Both 44 px.
- *Recommendation.* (a). The breadcrumb is navigation and is tapped on phones; the origin path is a sentence.
- *Impact.* (a): the breadcrumb row costs 44 px at 375, inside Q10's quarter-screen budget; one census exception.
  (b): two exceptions and small phone targets. (c): the origin sentence breaks again.

- *After the specimens (step 2).* No control under 44 px at 375 in any context's bar, header or open drawer, in any option, with (a)'s breadcrumb (links model; the Archive origin sentence is not in the specimens). Recommendation unchanged: (a).
- **Answer (user decision, 2026-11-10): (a)**. 44 px breadcrumb targets on touch, as themed pills (decision 2);
  the Archive origin sentence stays inline with a census exception.

**15. Which Parent does Add workstream default to when the open workstream cannot be one?**
- *Context.* The decided default is the open workstream. The [gear decision](../../decisions/2026-09-project-navigation-gear-and-work-create.md)
  excludes archived projects and anything under archived ancestry as parents. On Legacy shelving (live, under
  archived Legacy attic) the decided default is not offered.
- *Options.* (a) The nearest ancestor that is eligible. (b) The root. (c) No default: Parent starts empty and
  Create waits for a choice.
- *Recommendation.* (a). It stays closest to "where I am". In today's seeds it equals the root; deeper trees differ.
- *Impact.* (a) or (b): one rule and a test each. (c): an extra required choice in a rare case.
- **Answer (user decision, 2026-11-09): (a)**, as recommended. The nearest eligible ancestor. In today's seeds
  (Legacy shelving) that is the root; the dialog spec also covers a deeper fixture where it is not.

**16. What does a root show when it is opened but not current?**
- *Context.* The decision says each root expands to its enabled pages and its workstreams. The tree has a
  root's workstreams for every root (`ShellStore`), but page records only for the current root (R2); the
  `Project` contract carries no pages (`packages/contracts/src/project.ts`), and §20 keeps them out of
  `ShellStore`. This matters in options A and C at `/app` and on `many-roots`.
- *Options.* (a) Workstreams only; the optional pages appear once the root is current; the root's own row still
  opens its first page **(amends)**. (b) Read that root's pages on first expand through the gateway interface,
  in a small core cache keyed by root and refreshed on that root's `project.page_*` live frames
  (`project.page_enabled`, `project.page_disabled` and their undo and redo variants), not in `ShellStore`; a loading row and
  a failure row with Try again. (c) Show the first page and every page kind this build renders, with no
  records, so a disabled page could be advertised **(amends)**, and §23 forbids advertising a page that is not
  enabled.
- *Recommendation.* (b). It keeps the decision as written, and the read happens only when a person opens a
  root.
- *Impact.* (a): no new reads, a decision amendment. (b): about 1 kB of initial code on every route (no reads
  until a root is opened); page records for opened roots live in core, which is the §20 concern R2 avoids for
  `ShellStore`, so the column decision gets an amendment saying why an on-demand cache is different; one file
  (`core/shell/root-pages.ts` and its spec) and two tree states to test. (c): breaks §23's rule.

- *After the specimens (step 2).* The sheet's Q16 panel (Cabinets with a second root, Website launch, Todos and Archive enabled): (b) lists Todos and Archive after the read; (c) also lists Reflections, which is not enabled (§23); (a) gives a root with no workstreams no disclosure at all. Recommendation unchanged: (b).
- **Answer (user decision, 2026-11-10): (b)**, show only enabled pages. Re-read for B: a non-current root is
  never opened in B's tree (it is a link at the top level), so no on-demand read is needed and
  `core/shell/root-pages.ts` is not built; the current root's enabled pages come from the context (R2). The
  column decision needs no amendment for an on-demand cache.

**17. What pays for the rest of the slice once the initial bundle is at its ceiling?** (step 5, 2026-11-12; not
blocking step 6)
- *Context.* Step 5 measured 1,155.08 kB; Q12 (a)'s whole pre-approved payment (lazy `/settings`, then `/search`,
  −3.4 kB) and trimming the step's own code bring it to **1,150.00 kB**, exactly the ceiling. Steps 6, 7, 10 and 11 add
  eager code (More's two items and handler registration, the create path, the breadcrumb in the eager project header,
  the `TitleStrategy` and skip link). Step 6 also moves the column's page-settings popover into a deferred chunk, and
  step 8 deletes the column (eager today), which is where R4 expected the slice to get room back.
- *Options.* (a) Keep the ceiling; each step frees before it adds (step 6 defers the popover first), and a step whose
  build still crosses stops and asks. (b) Pre-approve bringing step 8's column deletion forward into step 6 if step 6
  crosses (the column's gear and plus already go in step 6). (c) Pre-approve another lazy route (only the dashboard
  and the project routes remain eager, and both are the main landings, so this is not recommended). (d) Raise the
  ceiling for this slice.
- *Recommendation.* (a), with (b) pre-approved as the fallback: it keeps the ceiling and the order of risk, and the
  column has to go anyway.
- *Impact.* (a) may stop step 6 or a later step for a decision. (b) merges part of step 8 into step 6's session and
  moves `phone-layout.spec.ts:323`'s rewrite earlier. (d) reverses the bundle decision's standing rule.

**18. Step 6 crosses the bundle ceiling: what pays for it?** (step 6, 2026-11-13; **resolved 2026-11-13**)
- *Context.* Q17 was left open with (a) as the rule. Step 6's implementation (State header) measures **1,153.49 kB**
  after the trims available inside the step (one deferred block for both lifts; More's items without an `@if`). Its eager
  cost is the handler wiring, the deferred lifts' block and `@error`, More's two items and the header pass-through, and
  `AppShell.toPlace`: +3.49 kB net. The column was already deferred, so removing its gear and plus freed nothing initial.
  One more in-step trim is possible: More calls `NavigationContext` itself instead of going through the header (about
  −1 kB, a feature → core edge that is already allowed), leaving about 1,152.5 kB.
- *Options.* (a) **Bring step 8's column deletion forward into step 6** (Q17 (b)), plus the More trim. Measured: the
  column's template block −1.33 kB; its shell TypeScript (collapse, `ProjectColumnFocusRequest`'s column half, focus
  target, link-selected) is estimated at −1 to −2 kB. That gives an estimated **1,149–1,151 kB**, at the ceiling and not
  safely under it, and it merges most of step 8 into this session. (b) **Defer More's two items** (render them only when
  More opens, or leave them to a later step), keeping the pencil as the only trigger until there is room: about −1.2 kB,
  which is not enough on its own, so it only works with (a). (c) **Lazy-load the project header's More menu** (its
  `ProjectMoreMenu` in a `@defer (on interaction)` with the button outside the block): it moves More, its statuses and
  the new items out of the initial bundle, estimated −2 to −3 kB, but it changes a §26 control's first-open timing and
  needs a placeholder that stays a working `popovertarget`. (d) **Raise the ceiling** for Slice 81 (for example to
  1,160 kB), reversing the bundle decision's standing rule. (e) Pre-approve a lazy dashboard route (the only eager
  route left besides the project routes; it is the `/app` landing).
- *Recommendation.* (a) with the More trim, and (d) by a few kB if (a) still measures above 1,150 kB. The column has to
  go anyway (step 8), and steps 7, 10 and 11 still add eager code (create path, breadcrumb, `TitleStrategy`, skip link),
  so a ceiling held at exactly 1,150 kB will stop each of those steps in turn. (c) is the larger structural saving if the
  user would rather keep the ceiling: it is worth trying before (d).
- *Impact.* (a) step 6's session also does step 8's deletion and `phone-layout.spec.ts:323`'s rewrite; (c) is a new
  piece of design in More (a decision entry); (d) amends the bundle decision; without an answer step 6 cannot be committed.
- **Answer (user decision, 2026-11-13): (a) with the More trim, plus (d) only if needed**: step 8's column deletion moves into
  step 6 and More calls `NavigationContext` directly; if the build were still over 1,150 kB, the ceiling could rise for
  Slice 81 only to at most 1,155 kB; (b), (c) and (e) are not used. **Measured: 1,149.60 kB**, so (d) was not needed and the
  ceiling stays 1,150 kB (1,149.63 kB after the review fixes).

**19. Step 7 crosses the bundle ceiling: what pays for the create path?** (step 7, 2026-11-13; **answered 2026-11-13 by the bundle audit session**)
- *Context.* Step 6 closed at 1,149.63 kB, 0.37 kB under the 1,150 kB ceiling (Open question 18 did not raise it).
  Step 7 written in full measures **1,151.16 kB** (+1.53 kB). Its Parent default is lazy (the dialog) and is
  committed at **1,149.73 kB**; the rest is eager shell code: the create → refresh → navigate → focus path, Q13 (b)'s
  toast after the navigation and its Undo's landing on the parent (`ProjectWorkspaceShell` about +1.2 kB), plus the
  small `refreshProjects`, `committed`, `ReceiptToast.undo` result and sentence helper. No pre-approved payment is
  left, and steps 10 and 11 still add eager code (breadcrumb in the eager header, `TitleStrategy`, skip link), so a
  ceiling held at 1,150 kB stops each of them in turn.
- *Options.* (a) **Raise the ceiling for Slice 81 to at most 1,155 kB** (Q18 (d)'s allowance, applied from step 7
  on): step 7 lands about 1,151.2 kB; steps 10–11 are estimated at +2 to +4 kB, so they may reach the 1,155 kB
  figure and ask again. (b) **Load the landing lazily**: the shell keeps a stub and `import()`s the landing code after
  the create's write answers (and for that toast's Undo); estimated −1 kB, leaving about 1,150.1 kB, still over or at
  the line, with nothing for steps 10–11. (c) **Lazy More menu** (Q18 (c)): estimated −2 to −3 kB; More's first open
  loads a chunk, a design change needing a decision entry and a placeholder that stays a working `popovertarget`.
  (d) **Lazy dashboard route** (Q18 (e)): the `/app` landing loads a chunk.
- *Recommendation.* (a), with (c) pre-approved as the fallback if a later step would cross 1,155 kB. The create path
  is core behaviour (W1-014, W2-007, Q13 (b)), and (b) costs structure for too little.
- *Impact.* (a) amends the bundle decision for Slice 81 and lets step 7 resume from the stash as written; (c) adds a
  design piece to a later step; without an answer step 7 cannot be finished.
- *Answer (2026-11-13, the user): none of (a)–(d); audit the whole bundle and load on demand what can move without a
  noticeable wait.* **Answered by the bundle audit session.** The ceiling stays 1,150 kB. The audit
  ([`bundle-audit-2026-11.md`](../70-ui-ux/bundle-audit-2026-11.md)) found every Zod locale in the initial bundle through
  `import { z } from 'zod'`; the namespace import took it to **917.04 kB**, and prefetching the lazy routes added 2.06 kB:
  919.10 kB; the review's idle prefetch on the existing `@defer` blocks added 1.66 kB: **920.76 kB**, 229.2 kB of room for steps 7, 10 and 11. Lazy project routes (−379.69 kB) and lazy Todos/Reflections/Archive
  page kinds (−64.65 kB) are measured and listed as "needs user" (a reload on such a page would wait for its chunk). The
  small click-opened deferrals (task drawer, More, pencil menu) are left as ready candidates. See
  [on-demand loading](../../decisions/2026-11-on-demand-loading-and-prefetch.md).

**20. Q10's 203 px: the header's height, or where it ends?** (step 12, 2026-11-16; answered 2026-11-24: (a))
- *Context.* J7 says "the header's height is at most 203 px", and steps 10 and 12 measure `header.project-header`'s
  height: at 375 touch Cabinets 201.5 px (after step 12's row-gap fix), Todos 178, root 136. Q10's own words are "the
  content starts in the top quarter" (203 px of 812), and the specimens measured where the header *ends*. At 375 the
  header starts at 89 px (top bar and padding), so it ends at about 290 px on Cabinets (36 %), 267 on Todos (33 %) and
  225 on a root page (28 %): none starts the content in the top quarter.
- *Options.* (a) **Height, as J7 is written** (passes today); record the end edges in the Outcome. (b) **End edge at
  most 203 px**: needs about 88 px off on Cabinets: the path collapsed to its parent on phones, Details moved into More
  and a shorter top bar together might reach it; a redesign of the phone header, a new step and re-captures. (c) **End
  edge at most a third (271 px)**, Q10's stated alternative: root and Todos pass, a three-step workstream (290) does not
  without a smaller change to the path (one line, scrolling sideways, about −32 px).
- *Recommendation.* (a): the fold, history and More on the name row are in as answered; the remaining gap is the top
  bar, which this slice does not change. If the end edge matters, (c) with the one-line path is the cheapest.
- *Impact.* (a) none; the J7 wording stays. (b) a new step before Gate 2. (c) a small breadcrumb change and J7 rewritten
  to the end edge. Does not block step 13; the sheet shows the header either way.
- *Answer (2026-11-24).* **(a).** The user delegated the question to the supervisor at Gate 2, who chose (a): J7 stays a
  height check (`header.project-header` at most 203 px); the measured end edges at 375 (Cabinets about 290 px, Todos
  about 267, a root page about 225) are recorded in the Outcome. The end edge is not tightened and no further phone-header
  work starts here.

## Revisions

- **First draft (2026-11-09, S81PLAN):** written from the code, the spec, the findings and the decisions.
- **Round 1 (2026-11-09, two cold reviewers: architecture and tests; spec, scope and questions; 21 substantive,
  10 minor; each checked against the code):**
  - *Architecture (R2):* the context is keyed and replaced, not cleared, because the two project route configs
    re-create the shell. Commands became registered handlers, so nothing replays. The sidebar stays
    presentational, with `AppShell` passing the context in. The popover and dialog need their own `@defer`
    blocks with `@error` states, since only the column was deferred. The popover anchors to the opener it is
    given, and triggers in the phone drawer close it first.
  - *Wrong premise corrected:* `ShellStore` already refreshes on `project.*` frames (`shell-store.ts:154-155`).
    The plan now exposes the existing `refresh()` for ordering instead of adding a reload.
    `ProjectColumnFocusRequest` also carries Open archive's landing, so it splits into `ArchiveFocusRequest`,
    and route-focus takes the §68 hand-off.
  - *New question:* Q13, because the toast and Undo change once creation navigates.
  - *Scope:* Slice 71's TH02 deferral (L5-008, L2-012, and L5-017's navigation half) was missing and is now
    claimed, with a forced-colours check. Slice 73's "drawer as a lift" is answered. `note-2026-10-15-004` and
    W2-030 now close through the Archive origin path, which was misread before. L7-022 is counted as advanced.
  - *Questions:* Q5 gains option (d), now the recommendation because it makes the current item's name equal the root page's `h1`, and the list of hard-coded sites. Q6 names §26's header rule. Q11 covers
    live work under an archived parent and an archived current root. Options that contradict the decision are
    marked (amends).
  - *Alternatives:* the keyboard model is a separate switch on every option. The specimens cover the shell and
    show the skip link. Measurements are replaced with ones that tell the options apart. The `archived-only`,
    `legacy-shelving`, 768 and forced-colours contexts were added.
  - *Evidence:* a finding→evidence table for every id. Expected census differences are listed, so the gate
    cannot fail by construction. Acceptance 4.1 is scoped to the tree's landmark and marked (pick). The depth
    count is corrected to eight. Core-task click counts and sticky width were added.
  - *Change list:* added `capture.ts`, `tasks.ts`, `live-panels.ts`, `route-focus.ts`, the page renderers,
    `archived-region`, the label sites, `shell-commands.ts`, and eight more decision entries.
  - *Steps:* "green" now includes the e2e specs a step breaks. The old steps 4–6 and 9 are re-split into
    4–11, so the column is deleted in the same step as the phone change.

- **Round 2 (2026-11-09, two cold reviewers: architecture and feasibility; spec, scope and questions; 11
  substantive, 13 minor; each checked against the code):**
  - *Data the tree never receives:* the domain hides archived projects and live work under an archived ancestor
    from the projects read, so Q11 is restated against what the shell can show (only while current, from the
    context). The context gains the current project, its ancestors, a missing state and the Add-blocked reason,
    which the tree and the title need.
  - *768 px is the phone pattern:* 48rem includes a 768 px viewport, so the 768 width claims, pairs and
    contexts are gone. The phone decision's stale "768 keeps the inline sidebar" is corrected in its amendment.
  - *Lifts:* the dialog already had its own `@defer`; both lifts now use `when` triggers with `@error`. The
    popover opens with `showPopover({ source })`, and the handler returns its open state for `aria-expanded`.
    From the drawer, `AppShell` passes Menu as the opener, because the hidden drawer's opener is still
    connected but inert. `closeWorkCreate` takes the opener.
  - *Route focus:* `route-focus.ts` has no column logic and does not run after a redirect. The §68 case is
    restated (focus stays on the pressed tree link), and that file leaves the change list.
  - *Titles:* the `TitleStrategy` gains an effect over the context, because the project name arrives after
    navigation and can be renamed live.
  - *Evidence:* Visual pairs now name real matrix cells or runtime contexts captured on both builds. Profile 81
    retires the old breadcrumb census exception. The core-task scripts get before/after locators, and T02's
    drop is defined. J1 checks the Archive origin and fallback notice for L7-003 and L6-006, and J11 checks the
    first section at 1024 for L1-013. L7-018 is closed only under Q6 (i). Acceptance 3 names the four missing
    specs.
  - *New questions:* Q14 (breadcrumb touch size), which a default had assumed; Q15 (Parent when the open
    workstream is ineligible), which a default had guessed.
  - *Consistency:* Option C's current-item and page-settings amendments are stated. Option A's Projects label is
    not a heading. Archived projects stays a Settings child, not L7-009's new destination. The breadcrumb is
    omitted on a root's first page. `nestedProjects` off is named as a behaviour change.
  - *Steps:* step 6 removes the column's gear and plus with the move, so no id is duplicated. The old step 8 is
    split into "the column goes" and "the phone pattern". Step 3 reviews until a round has no substantive
    findings. Steps now run 0–15.

- **Round 3 (2026-11-09, one cold reviewer of the whole plan; 5 substantive, 7 minor; each checked against the
  code):**
  - *Premise corrected again:* `ShellStore` reads archived projects and the web filters them (`shell-store.ts:66`);
    the domain drops only live work under an archived ancestor. R2 and Q11 now say so, and Q11 gains the
    web-only "always listed, muted" option.
  - *Evidence:* the findings table now names the captured matrix cells, not specimen contexts.
    `skip-link-focused` is after-only. The headline count states its Q6 condition.
  - *`kitchen-collapsed`:* the reviewer read it as the column; it is a section's "Collapse …"
    (`capture.ts:48`). The real risk, a tree disclosure matching the same locator, is guarded instead.
  - *Q6 (i)* now states the `h1` on the root's first page and on workstreams.
  - *The drawer:* Menu is the focus-return target, not the popover's `source`, because a source is exempt from
    light dismiss. A test covers it, and step 1 probes `showPopover({ source })` before step 6 uses it.
  - *Consistency:* Q3 says three amendments. Q4's impact carries the bundle risk. Question timing now agrees
    in the State header, the Open questions and step 0, with Q15 before step 0. The documentation sweep is step
    13. Step 0 says how the baseline is built and names the data files.

- **Round 4 (2026-11-09, one cold reviewer; 3 substantive, 6 minor; 18 citations sampled, all holding):**
  - *New question:* Q16. A root that is opened but not current has no page records anywhere: the decision's
    "each root expands to its pages" had no data source.
  - *Fixes:* the dialog row said Q15 (b) as if answered; it now says "per Q15". Q6 (ii) and Q11 (c) and (d) are
    marked (amends). The handler takes `{ source, returnFocus }`, so the drawer case can be expressed. The
    runtime contexts' "before" run is scheduled at step 13, and step 0's `testMatch` is named. R4's sums are
    corrected, with and without Q4 (b). The header rule covers only cells that have a header. Tests were added
    for More's "Pages…", Q9 (b) and Q16. Step 3 is told to rewrite J1 and J6 if C is picked. Two paths are
    corrected.

- **Round 5 (2026-11-09, one cold reviewer; 4 substantive, 3 minor; checked against the code):**
  - *Step 0 could not produce core-task counts:* since Slice 77 the counts come from the slice's verification
    file under `UX_OBJECTS=1`, not from `capture.ts`. Step 0 now creates `navigation-tree-verification.ts`
    with the core-task test and names the `testMatch`.
  - *Bundle:* Q4 (b) with Q16 (b) would reach about 1,150.3 kB. Q12 now says so, with the 2 kB margin, the
    small fallbacks, and that the question is re-asked at the pick if both are chosen.
  - *Add workstream's label:* one default. The visible name is "Add workstream", described by the root,
    because "to Home renovation" would contradict the preselected Kitchen. J5 and the specs follow it.
  - *Q16 (b)'s cost:* its §20 tension, the column-decision amendment, `root-pages.ts` and its spec are now stated.
  - *Minor:* the capture-scope sentence is fixed. The dialog's `.html` was added for Q15 (c). More's "Pages…"
    anchors to the More button.

- **Round 6 (2026-11-09, one cold reviewer; 1 substantive, 3 minor; the round-5 citations hold, the bundle
  sums hold, no boundary violation):**
  - *Substantive, fixed:* the before/after locators in `tasks.ts` and `capture.ts` key on `UX_BEFORE` directly.
    Following the existing `legacyBefore` idiom would never select the baseline's labels under `UX_OBJECTS=1`.
  - *Minor, fixed:* J5's focus return at 375 is Menu. The before run's core-task counts must equal step 0's.
    Q16 (b)'s cache names its frames, `project.page_*`.
  - *Stop rule:* the reviewer judged the plan ready once item 1 was fixed. Round 6 reached the brief's cap of
    about six rounds, so no seventh round ran. The fix is mechanical and changes no other section. Step 3 runs
    review rounds on the firmed-up plan after the pick anyway.

- **Acceptance (2026-11-09, user decision):** the user accepted the plan and answered the six questions due
  before step 0: "accept all except for #5 go with option b" (#5 is Q13). Q1 (a), Q2 (a), Q3 (a), Q12 (a) and
  Q15 (a), as recommended; **Q13 (b)**, not the recommendation: Undo from the create's toast returns to the
  parent and focuses its heading. Q4–Q11, Q14 and Q16 stay open until the pick after step 2.
  - *Recorded:* an Answer line under each of the six questions, options kept as asked; the Open questions intro.
  - *Conditionals settled:* the State header; R3 (Q15's default; a new "create's toast and its Undo" bullet for
    Q13 (b)); R4 (Q12's payment); Do not, Scope check, Findings closed and Explicit non-goals (Q1); Acceptance
    J5 (Q15's Parent on Legacy shelving; Q13 (b)'s toast, Undo, URL, focus and Redo link); the File-level
    change list (the dialog row, the workspace shell row, the history-store row now naming
    `core/history/receipt-undo.ts`, a new `project-creation-history.spec.ts` row, a new decision entry and the
    creation-history amendment, slice 81.1 queued); Implementation steps 0 and 7 (step numbers unchanged); the
    Test plan (the dialog row, and four rows replacing Q13's one).
  - *Q13 (b) specified against the code:* the landing keys on a committed transition, because the stale
    "no longer the latest change" result is also `tone: 'status'`; the generation change on navigation closes
    the toast, so the shell shows the create's toast and the Undo's result after each navigation; Redo stays
    reachable through "Open Pantry to redo", which opens Pantry's "Creation undone". The header's Undo and root
    creation are unchanged.
  - *Review of the amendment (one cold reviewer; 1 substantive, 5 minor; its code claims checked and holding):*
    the substantive one: the Undo result's "Open Pantry to redo" link closes with the toast after 8 s, and
    with `replaceUrl` nothing would then lead back to Redo. Settled by a default rather than a new question,
    because it changes no surface or step: the landing pushes, so Back reaches Pantry's "Creation undone"
    (Q13's Answer says the user may change it at the pick). Minor, fixed: `receipt-toast.ts`'s focus and
    `history-feedback.ts`'s sentence are in the change list and the "Where" bullet; the `ReceiptUndoResult`
    field is required, not conditional; the pre-navigation cross-owner toast is suppressed; the e2e row names
    the `:101` toast assertion; the test plan names the gone ("can no longer be undone") result and Back;
    `goals.md` names the answers.
  - *Second round (one cold reviewer; 1 substantive, 2 minor):* the Test plan row still said `replaceUrl`,
    contradicting the push; fixed. The e2e row now names `:103-105` too, and R3's bullet lists the same
    not-committed cases as Q13's Answer. The reviewer found no remaining shape-changing gap.

- **Step 0 (2026-11-10):** the rig, baseline, "before" capture, core-task counts and the Q12 (a) measurements
  are in the State header. Findings closed gains "Step 0's re-check": four ids reproduce only in part, and the
  slice claims only the remaining part. The plan's line citations into `capture.ts` and `tasks.ts` refer to
  `1a0fb0d`; the State header gives today's lines.
- **Step 1 (2026-11-10):** the specimens, the smoke spec, the alternatives rig and the probe; State header.
  - *Changed content:* R1's "adds nothing to the initial bundle" (the route entry costs +0.48 kB); R2 gains the
    probe's result (no light-dismiss exemption for `source`; `position-anchor: auto` needed), which step 3 resolves
    for step 6; the Steps 1–2 change list gains `specimen-model.ts`, `specimen-tree.*` and `what.md`.
  - *Specimen calls (defaults, AGENTS.md §4; for step 2's summary):* the specimens also take `home=` (Q5) and
    `q16=`, so the pick can see those answers; Q11 is shown as (a) only; option B, back at "‹ All projects" while
    inside a project, marks the current root `aria-current="location"` (going up does not navigate, so the page is
    not in view); option C shows the root's tab row on workstreams too (none current), so root scope reads the same
    there; the specimen does not re-read pages on live frames.
  - *Review (one cold reviewer over `3d2e64d`; 1 substantive, 4 minor, all checked against the code and holding):*
    substantive: a project read still in flight could land after the person moved to a destination, leaving two
    current items; fixed (the load token moves on leaving), with a spec case watched failing first. Minor, fixed:
    the old context is kept only for a move inside the same root (any other shows loading); a stale remembered press
    could swallow the next activation (cleared on every activation; C's tab-row button carries its id); Q16 (b)
    reads fire only in option A, the one that draws them; collapsing a row by its chevron while focus is below it
    hands focus to the row. The probe now asserts its findings (initial `normal`, the corner fallback, no source
    exemption, the command invoker's exemption and anchoring) rather than only recording them.
- **Step 2 (2026-11-10):** the captures, measurements, comparison sheet and summary; State header.
  - *Changed content:* an "After the specimens (step 2)" line under each of Q4–Q11, Q14 and Q16 (measurements and
    what the captures show; no answer is taken). Q5 notes that C needs (a) or (b); Q10 notes the folded header
    still ends at 34 % of the phone screen and proposes placing history and More on the name row.
  - *Measurement calls (defaults, AGENTS.md §4):* Website launch's first page is measured against a second root the
    rig creates in nested-projects (no seed has both); keys start with focus on the document; taps count Menu; the
    forced-colours check compares the current row's computed styles with Kitchen's, and the captures show the result.
  - *Review (one cold reviewer over `b0626b7`; 1 substantive, 5 minor, checked against the code and all holding):*
    substantive: axe and small targets ran only at Cabinets in light, while the summary read as general; every
    context capture now records its own scan, which found `color-contrast` on the muted archived rows in B and C
    (Q11's note). Minor, fixed: the forced-colours check now reads the indicator bar (`::before`); the builder fails
    on a context missing a whole view or on missing measurements (two cases, watched failing first); B's treeview
    figure to another root is shown to include a Tab back after the specimen drops focus; the Q5, Q10 and Q11 lines
    no longer overstate (Q5 was captured in A only; the wrap needs a disclosure; Q10's layout call is a
    recommendation); the State header names the commits.

- **Step 3 (2026-11-10):** the user picked **B** and decided four further points (R1's Outcome); the plan is
  rewritten for them; the specimens, their e2e rig, the sheet builder and its test are deleted.
  - *Changed content:* R1 gains its Outcome and "What B is"; R2 gains step 3's popover choice (`source` = the
    menu's button, `position-anchor: auto`, no remembered press); R3's current item (B's `location` while up a
    level), breadcrumb (themed pills; the origin path's inline variant), Add workstream and page settings
    (pencil menu + More), phone (no Close; a focus-visible "Close navigation"), header fold, archived colour and
    forced-colours shapes; R4's estimate for B (no `root-pages.ts`; +0.5–1 kB pencil menu; 1,143–1,148 kB);
    Done when and Acceptance item 6 accept **T08 +1 click**, a direct cost of decision 3; Acceptance J1, J4–J9 and
    item 5 made exact; Capture scope's region selectors and three after-only contexts; the change list (pencil
    menu, `_controls.scss`, More's two items, Q5 (d)'s sites and decision entry; `root-pages.ts` and `top-bar.*`
    dropped); steps 4–6 and 9–11, 13; the Test plan's pick rows; answers under Q4–Q11, Q14, Q16.
  - *Review (one cold reviewer over `a05a9b8`; 3 substantive, 5 minor, each checked against the code and holding):*
    substantive: Escape in the pencil menu would also close the phone drawer (`menuKeys` does not stop
    propagation; the drawer listens for Escape) — the menu now stops it, with spec and J9 cases; Acceptance item 6
    still forbade any task above baseline while accepting T08 +1 — fixed; the "settled" root-scoped-controls line
    contradicted the amendment — it now points to it. Minor, fixed: the bundle arithmetic (Q16 was never in the
    base range; now +4.3 to +9.3 kB, so the Q12 (a) payment may be needed, still under 1,150 kB); R2's superseded
    open-state/second-press text marked; L7-022 and the disclosure names restated for B; the tooltip's WCAG 1.4.13
    handling; the decision amendment names Q4, Q6, Q10 and Q14's answers.
  - *Defaults taken (AGENTS.md §4):* the chevron moves focus to the current root's row and there is no "back down"
    control without navigating; the tooltip is CSS from the accessible name, shown on hover and focus, no
    `title`; the origin path keeps content link style (it is content, not navigation); the Projects label is not
    a toggle in B; the drawer's hidden dismiss is the last Tab stop.

- **Step 4 (2026-11-12):** context, the two levels and the marker (State header).
  - *Changed content:* the change list gains `tree-model.ts`, drops `project-tree-item.scss` (the row is one global
    `.tree-link` in `_controls.scss`, to hold the bundle), and starts `navigation-tree.spec.ts` at step 4 with the marker's
    browser check, because unit tests load no global styles. `route-focus.spec.ts` gets a clean-body `beforeEach`.
  - *Defaults taken (AGENTS.md §4):* a failed or not-found project shows the top level with nothing marked; the feature
    does not register handlers until step 6 (step 5's no-op outputs need no handler); Settings' children are always listed;
    a place change is `projectId` + current kind, and a plain link activation also resets the level (choosing the current
    page navigates nowhere).

- **Step 5 (2026-11-12):** the tree's interaction (State header).
  - *Changed content:* R1's "Icon buttons reuse the header's `.icon-button` (32 px…)" was wrong about the class: the
    header's `.icon-button` is 40 px, so the tree uses `.icon-button--sm` (32 px, as New project) to keep the stated 32/44 px.
    The change list's `edit-project-menu.scss` is not created (the menu uses the global lift and menu styles; its anchor is
    an inline `position-anchor: auto`). The tooltip is CSS plus the sidebar's Escape listeners, not a directive, and
    draws the control's `aria-label`. The depth cap is a CSS descendant rule (no `depth` input), measured in the browser. Q12 (a)'s
    lazy `/settings` and `/search` are taken (State header). Step 5's "sticky scrolling" is the shell's existing layout
    (the sidebar and `main` scroll separately); a sticky action row was tried and removed for the bundle.
  - *Defaults taken (AGENTS.md §4):* workstreams with children start closed unless they hold the current item; a
    live re-publish re-opens the current item's ancestors; the "Archived" word is plain text in the muted colour
    (no pill, for the bundle); the pencil's browser checks use the Design Lab until step 6 renders it in the app.

- **Step 6 (2026-11-13):** stopped on the bundle ceiling (State header, Open question 18); the work is in a stash.
  - *Changed content:* Open question 18. No plan content changed yet: the deviations the stash makes (one deferred block
    and one `@error` for both lifts; More's items without an `@if`; the column's page-settings stories and spec cases
    moved to `page-settings-popover.spec.ts`; no popover story) are recorded here for the resumed step to keep or drop.
  - *Resumed (2026-11-13):* Open question 18 answered; step 8's deletion moved into step 6 (implementation sequence, step 8
    now empty); the stash's deviations are kept (one deferred block and one `@error`; More's items without an `@if`; the
    popover spec holds the gear cases; no popover story). More reads the place and calls the context itself (the trim),
    so `ProjectHeader` and `ProjectMoreMenu` lose their `rootName`/`addBlockedReason` inputs. `ProjectColumnFocusRequest`
    becomes `ArchiveFocusRequest`. E2E helpers live in `apps/e2e/project-tree.ts` (not in the change list before).
  - *Defaults taken (AGENTS.md §4):* the popover keeps the heading "Pages" (the menu item names the root); More's two items
    sit after Open archive, so the existing separator rule holds; a light dismiss leaves focus where the person put it,
    as the gear's popover did.

- **Step 7 (2026-11-13), stopped on the bundle.** No plan content changed beyond Open question 19 and the State
  header. The test plan's "`createWorkstream` returns the new id" is met as returning the create's report, which
  carries the id and the receipt the shell's toast needs.

- **Bundle audit session (2026-11-13), Open question 19 answered.** No step content changed. Q19 gains its answer; the State
  header and step 7's Next line point to the resumed stash. Commits `9320be1`, `eee3f85`.

- **Step 7 resumed (2026-11-13).** No step content changed. The shell gains a root-scoped `ProjectLandingRequest`
  (review finding), inside the File-level change list's shell row. Commits `6ad95a3`, `7c4e86b`.

- **Step 9 (2026-11-14).** No step content changed. *Defaults taken (AGENTS.md §4):* "lift tokens" means the
  lift's plane, blur, shadow and entrance motion (`--duration-base`, `--ease-out`, `--lift-enter-offset`
  sideways); the drawer keeps `--z-navigation` (31) rather than `--z-lift` (21), because the scrim and the modal
  drawer must stay above workspace tooltips and notices. The action row is 44 px at drawer width with any pointer,
  not only on touch, since the drawer is the phone pattern. The two toast-suppression checks (`feedback.spec.ts`,
  `ux/feedback-verification.ts`) dismiss with Escape instead of Close. J7's drawer half is in
  `navigation-tree.spec.ts` now; step 12 adds the rest of the journeys there. Commit `7f6650f`.
  - *Review (one cold reviewer over `7f6650f`):* substantive: the entrance used `@starting-style`, which never
    fires on a drawer that is only `visibility: hidden` when closed, so nothing animated; it is now a keyframe
    (`drawer-enter`), with no slide under reduced motion (as the lifts), checked by a new `phone-layout.spec.ts`
    case, and the drawer journeys wait for it to finish before measuring. Minor, fixed: the focused "Close
    navigation" is 44 px with any pointer at drawer width; J7 asserts focus before its Tab. Not taken: sizing the
    hidden button with `--border-hairline`, which is the shared `.visually-hidden` pattern of `_base.scss`.
  - *Step 10 (2026-11-14, S81S10):* no plan content changed. Small calls taken as defaults: the header's grid is
    by area, rows spaced by margins so an absent path or error adds nothing; the phone name takes `--font-size-lg`
    so a short name keeps one line inside Q10's budget; the origin path links every project on it to its own
    `/projects/:id`; the page link loses its `data-archived-origin-link` hook (specs use the last link in
    `[data-archived-origin]`).
  - *Review (one cold reviewer over `7001b17`):* no substantive findings. Minor, fixed: breadcrumb pills had about
    14 px between them where Q14 (a) says at least 24 px (the gaps are now `--space-3`); a workstream's origin
    linked Kitchen and "Work canvas" to the same URL (the page is text when it would repeat its project's link);
    `todos.spec.ts` asserts the page link's `href`; `navigation-tree.spec.ts`'s J7 comment points at step 12. Not
    taken: "no path on an unavailable root page" (`unavailable` is only a root without Home or a workstream without
    a canvas; a disabled page redirects, and a workstream keeps its path), and placing the zero-size dialog hosts in
    a grid area (their dialogs open in the top layer). Open for step 12: J4/J7's automated 44 px, pill and 203 px
    assertions (measured by hand here).

- **Step 11 (2026-11-15, S81S11).** No step content changed. *Defaults taken (AGENTS.md §4):* the header's
  `h1` holds the page name, as the step-2 specimen the user picked drew it (not a second `h1` in the page);
  a workstream's title is "&lt;workstream&gt; · &lt;root&gt;" (not every ancestor); while a project loads the previous
  title stays; `DocumentTitle` lives in `core/shell/` beside `NavigationContext` (the file list said
  `core/navigation/`, which does not exist); the page-settings popover keeps its fixed "Home" row (it lists
  page kinds; slice 9's vocabulary). Commit `34546ef`.
  - *Review (one cold reviewer over `34546ef`):* substantive, fixed: the skip link stayed focusable behind
    the open drawer (now inert with the top bar and `main`); a failed load and an undone creation were titled
    "Project not available" (`ProjectPlace.missingReason` now gives "Couldn’t load project" and "Creation
    undone"). Not taken: the pages' focus fallback reading `main h1[data-page-heading]` through `document`
    (the heading is the shell header's, outside the page's host, by Q6 (i)); the hidden skip link sized with
    `--border-hairline` (the shared `.visually-hidden` pattern); the brief stale title between projects
    (recorded in the decision entry).

- **Step 12 (2026-11-16, S81S12).** No step content changed; Open question 20 added. *Defaults taken (AGENTS.md §4):*
  "by keyboard alone" drives focus with Tab, arrow keys and `locator.press` (a key on the focused control), never a
  click; "a refused create (host fault)" is a routed 500, as `work-navigation.spec.ts` does, the host having no create
  fault; "the same row shape as Cabinets" compares class, height and the text's start (padding plus the current bar);
  the phone breadcrumb's wrapped rows are `--space-1` apart (a small layout call, so J7's 203 px holds). Commit `0834f9d`.
  - *Review (one cold reviewer over `0834f9d`):* substantive, fixed: J1's forced-colours comparison included the
    font weight, so a lost bar would still pass (now only the edge, and the current one must be solid); J8 left only
    Legacy shelving (now Legacy attic too); J9's Tab walk stopped two stops short. Minor, fixed: the keyboard menus
    use arrow keys instead of `focus()`; J11 polls the tree's position. Raised, not fixed: J7's height vs end edge
    (Open question 20). Not taken: J1's Q5 (d) and chevron parts and J4's drawer underline check at 375 (touch adds
    nothing to text and a desktop-only control; the drawer tree is the same component, checked at 1440); the fixed
    backdrop tap point (the drawer's width is a token, and J7 has passed since step 9).

- **Step 13 (2026-11-16, S81S13).** No step content changed. *Defaults taken (AGENTS.md §4):* the content region's
  census is read from each cell's ARIA snapshot (`main`'s children after its leading header run), compared as a
  multiset of role, name and text lines; the navigation rule applies where the region is rendered (at 375 only the
  open drawer, `phone-menu`; the closed drawer is noted, the open one is the `kitchen-menu-open` context too); three
  differences outside the plan's census list are listed, not failed, because they are this slice's own decisions:
  More's two mirrored items (decision 3), Add workstream's Parent moving `[selected]` to Kitchen (Q15 (a)), and page
  settings' content opening outside the deleted column. Reported, not failed: the skip link and the drawer's "Close
  navigation" at 1 px (hidden until focused; their focused size is the `skip-link-focused` and
  `drawer-dismiss-focused` contexts and J3, J7), the Lab's specimens repeating the "Workspace" and "Breadcrumb"
  landmark labels (`landmark-unique` on `/prototype/design`), and carried axe nodes whose structural anchor's sibling
  index rose by one under the skip link. Commits `8d9b74f`, `ecfce3b`.
  - *Review (one cold reviewer over `2e219ac..ecfce3b`):* substantive, fixed: the open drawer's landmark (inside
    `dialog "Navigation"`) was not found, so `phone-menu` was only noted, and a missing landmark at another width
    passed (now found at any depth; missing fails except the closed drawer at 375); a missing before task file
    skipped the step-0 comparison (now a failure); tests for those paths and for a before run that differs from step
    0. Minor, fixed: Archive's link rule names only the origin path's projects; the Parent rule accepts only a
    `[selected]` toggle; the page-settings allowance is limited to that state; an errored before context fails; the
    walkthrough's "tab" wording. Not taken: the header run's `term`/`definition` match (only the header's facts sit
    in that run today) and a neighbour comparison in the forced-colours context (J1 asserts it).

- **Step 14 (2026-11-21, S81S14).** One wording change: Acceptance item 6 says "no new dead end" (T10's predates the
  slice, recorded at step 0). *Reviews:* three cold reviewers over `1a0fb0d..HEAD` and one over the step's own diff.
  Substantive, fixed: an unmatched `/projects/…` URL kept the tree's project level (the place now clears on any route
  without a `projectId`); after a not-found project the next one was published as missing until its load answered
  (`ProjectWorkspaceStore.loadedFor`); a live write or a re-created shell reopened an ancestor closed by hand (the
  sidebar's ancestor effect is keyed on the loaded place). Minor, fixed: J4's ring compared with the rest style; J9
  names its stops; J5's unexplained skip of More on Legacy shelving removed (it passes); spec §26/§31 present-tense
  "column"; the umbrella inventory; three decision amendments and the index status. *Not taken:* the pencil doing
  nothing while a place loads (sub-second; hiding or disabling it would flicker on every move between projects;
  noted for real use); "a reload leaves the work-create lift registered" (a test showed no stale close and no focus
  pulled, so the claim does not hold); J1's chevron/Q5 (d) parts and J4's drawer underline check at 375 (already
  "not taken" at step 12); J11's scroll check and J4's background token (the token lint covers literals). The file
  list's small deviations (`document-title.ts` in `core/shell/`; no `edit-project-menu.scss`, its styles in
  `_controls.scss`; `work-create-dialog.html`/`.stories.ts`, `project-more-menu.spec.ts` and `settings-page.ts`
  needed no change) go to the Outcome. Commits `dbadbf7`, `3526b18`, `38178e1`.

- **Gate 2 (2026-11-24).** The user passed Gate 2 on the sheet at `52d6918` (194 pairs, zero gate failures, 932.12 kB)
  and delegated Open question 20 to the supervisor, who answered (a): J7 stays a height check, the end edges go in the
  Outcome. No step content changed. The user asked to keep moving, so the weekly Claude limit is used before the next
  reset: step 15 (real use, then the close) follows in the same chain.

## Outcome

The user passed Gate 2 on 2026-11-24 on the sheet at `52d6918` (194 pairs, zero gate failures), and Slice 81 closes
as built, with one small fix from real use. The project column is gone. The sidebar holds **one navigation tree**:
outside a project it lists Home, Calendar, Search, the live roots and Settings; inside one it shows the root's
row, its enabled pages and its workstreams. It has a back-chevron "All projects" and a pencil "Edit project" menu
(page settings and Add workstream, also in More), and exactly one `aria-current="page"`. Phones get one Menu and a
drawer with no Close button. The project header carries a themed breadcrumb, and pages have document titles, a skip
link and one `h1`.

**Deliverables**
- The tree: [`sidebar.html`](../../../apps/web/src/app/core/shell/sidebar/sidebar.html),
  [`project-tree-item.ts`](../../../apps/web/src/app/core/shell/sidebar/project-tree-item.ts),
  [`tree-model.ts`](../../../apps/web/src/app/core/shell/sidebar/tree-model.ts),
  [`edit-project-menu.ts`](../../../apps/web/src/app/core/shell/sidebar/edit-project-menu.ts), with the rows in
  `_controls.scss`. The phone pattern is in `AppShell` (no Close; a focus-visible "Close navigation" last stop).
- The breadcrumb ([`shared/components/breadcrumb/`](../../../apps/web/src/app/shared/components/breadcrumb/)), the
  header's phone fold, and [`document-title.ts`](../../../apps/web/src/app/core/shell/document-title.ts) with the skip link.
- Add workstream from the open work (Q15 (a) parent; Q13 (b) Undo returns to the parent), and Q11 (a) archived places.
- Evidence: [`navigation-tree.spec.ts`](../../../apps/e2e/navigation-tree.spec.ts) J1–J12, the moved
  `phone-layout.spec.ts` cases, profile 81 in `build-sheet.mjs`, and the sheet at `apps/e2e/ux-output/slice81-sheet/`.
- **Bundle: 932.25 kB** initial (932.12 kB at Gate 2; +0.13 kB from the real-use fix). The ceiling stays
  **1,150 kB**, and `apps/web/angular.json` is unchanged since `14ea6ec`. The drop from 1,139 kB is the bundle audit
  (Zod as a namespace, prefetched lazy routes), not this slice's code.
- Core tasks: everything is at or under baseline except **T08, at 4 clicks: the accepted +1** (page settings
  moved behind the pencil, decision 3). **T10 stays the known dead end** recorded at step 0. It predates this slice
  and is not a new one.

**Step 15, real use (2026-11-24).** The host ran on a scratch file, `.prototype/real-use-slice81.json`, on port 4360,
with the production build served on 4261. Headless Chromium was driven by Playwright scripts in
`apps/e2e/ux-output/real-use-81/` (git-ignored), and every step was screenshotted and looked at. The developer's
`data.json` was not touched, and no server was left running.
- **`nested-projects`** at 1440 mouse, 1440 keyboard and 375 touch. It covered the tree, with Kitchen and Cabinets;
  the breadcrumb, Cabinets at 375 included; the skip link and titles; the pencil's and More's Add workstream
  ("Created Pantry under Kitchen.", Undo back to Kitchen, "Open Pantry to redo", Redo); page settings (hide and show
  Reflections); the drawer (no Close, backdrop, Escape, chevron); the Details fold; Legacy attic and Legacy shelving;
  root Archive; `/settings/agents`; and an unknown id.
- **`busy-week`** in all three modes. It covered a root with one workstream, enabling Todos from the pencil, the
  chevron, More's Add workstream, archiving the new workstream (marked "Archived" while current), More's Open archive,
  and Restore ("Restored Module 4 as Active.", back in the tree).
- **MCP.** A real Streamable HTTP client with `prototype-user-a-readwrite` called `create_project` under Kitchen
  twice: once with the 1440 tree open, once with the 375 drawer open. Each time the new row appeared from the live
  frame in about 30 ms, with no reload.
- **Result.** One defect, fixed test first in `18efc35`: in the drawer, the archived Legacy attic row broke its name
  inside a word ("Lega / cy attic"). The "Archived" mark now sits inside the name's text, and J8 checks that no word
  splits. After the fix, `navigation-tree`, `phone-layout` and `work-navigation` were re-run (63 tests). One load
  hang (`navigation-tree.spec.ts:163`, forced colours, 6 min) passed alone in 1.5 s. The rest of Acceptance item 3's
  list and the full `pnpm e2e` were not re-run after this fix: they last passed at step 14. No console errors. Notes `note-2026-11-24-001` to `-006` are in `.prototype/notes.json`. Apart from the
  fixed one, they predate the slice or follow answered choices, and they join the comb list.
- **Header (Open question 20 (a)).** J7 stays a height check (`header.project-header` at most 203 px). The end edges
  at 375 recorded at step 12 are about **290 px on Cabinets, 267 on Todos and 225 on a root page**. This rig measured
  the header box at 72–274 px on Cabinets (202 tall), 72–250 on Todos and Kitchen, and 72–208 on the root
  (`note-2026-11-24-006`). The end edge is not tightened, by the answer.

**Deliberate choices**
- B, the focused tree that drills in, picked on 2026-11-10 with Q4–Q11, Q14 and Q16. Q1 (a), Q2 (a), Q3 (a),
  Q12 (a), Q13 (b) and Q15 (a) were answered before step 0. Open question 18 (a) moved the column's deletion into
  step 6. Open question 19 became the bundle audit
  ([decision](../../decisions/2026-11-on-demand-loading-and-prefetch.md)). Open question 20 is answered (a).
- Decisions: [one navigation tree](../../decisions/2026-10-one-navigation-tree.md),
  [document titles and skip link](../../decisions/2026-11-document-titles-and-skip-link.md),
  [a root's first page is named by its project](../../decisions/2026-11-a-root-first-page-is-named-by-its-project.md),
  and amendments listed under Revisions (step 13 and step 14).
- Rejected: a separate project column beside the tree, which is two trees, and a visible Close in the drawer
  (decision 4).

**Deviations from the plan** (all in Revisions): the column's deletion came forward into step 6; the bundle audit
came before step 7; `document-title.ts` lives in `core/shell/`; the pencil menu's styles are in `_controls.scss`, not
a file of their own; `work-create-dialog.html` and `.stories.ts`, `project-more-menu.spec.ts` and `settings-page.ts`
needed no change; and step 15 made the one fix above.

**Deferred**
- To the umbrella's [§8 comb list](../completed/70-ui-ux-overhaul.md#8-comb-list) (items 18–22): the current item keeps its own
  workstreams collapsed, so an agent's new child arrives hidden; Legacy shelving cannot be reached from the tree;
  focus falls to `body` after header Undo or Redo of a creation (true on the pre-slice build too); "1 items" on
  Archive; and the phone header's end edge, should the comb want it, with the measurements above. Leftover comb
  items 1–17 stay there. Item 1 closes with this slice: the tree draws no "No workstreams yet" under a root.
- **Slice 81.1**, the six TH13 content-layout findings, stays queued, as Q1 (a) said.
- Accepted at Gate 2 and not raised again: hiding and re-enabling Reflections takes one extra click; T08's +1; and
  T10's dead end.

**Open questions:** none blocks. The comb list holds what real use surfaced.

**Documentation updated:** spec §23, §26, §27, §31 and §69; the decisions above and their index; `web/core`,
`web/projects`, `web/why.md` and `testing/{what,how}.md` under `docs/architecture/`; the first-milestone
walkthrough; `goals.md`; and the umbrella's handoff and inventory.
