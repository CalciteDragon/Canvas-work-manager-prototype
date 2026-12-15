<!-- completed-record id="70" closed="2026-12-15" summary="The UI/UX overhaul: Gate 0 baseline, Gate 1's Depth direction, the redesign slices with their Gate 2s, two §8 combs and a targeted close-out; closed at 0 open S2 after Slices 85.4 and 85.5" -->
# Slice 70 — UI/UX overhaul — evidence and direction

## Goal

Establish reproducible evidence and a user-approved direction for a coherent frosted-glass web-app redesign (Phases 0–2, through Gate 1), then carry it out as redesign slices under this umbrella until the [overhaul protocol's](../../guides/ui-ux-overhaul-protocol.md) §8 stop rule holds.

Phases 0–2 are complete and Gate 1 is answered (see the Outcome). The Build, Done when, Do not and Acceptance check sections below are the frozen Phase 0–2 contract. Each redesign slice carries its own plan; current status and the next slice are in the handoff at the end of this file.

## Spec sections

§21 tokens, §22 both themes and live tuning, §26 project canvas, §67 Design Lab, §68 route coverage, §69 verification, §77 design-first use, §79 friction notes; the [overhaul protocol](../../guides/ui-ux-overhaul-protocol.md) governs Phases 0–2.

## Build

Phase 0 inventories code, captures surfaces and core-task metrics on disposable e2e data, and presents Gate 0. Phase 1 uses independent cold-start task and seven lens auditors, with orchestrator reproduction before inclusion. Phase 2 clusters verified findings by root cause and layer, writes 5–8 design principles, and presents three visual alternatives and a motion demonstration. The umbrella stays active at Gate 1.

## Done when

Phases 0–2 (met at Gate 1): the user can inspect the baseline and its coverage, reproduced findings and measured task costs, ordered themes, proposed direction, and side-by-side alternatives.

The umbrella as a whole: every redesign slice in the sequence is complete with Gate 2 accepted, and the protocol §8 stop rule holds after a fresh comb. The closing Outcome links the baseline and final contact sheets.

*Note, 2026-12-10:* after the second comb, a targeted close-out ([Slice 85.3](../completed/85.3-targeted-close-out.md)) replaces a
third fresh comb: a re-capture, the core tasks, the axe tally and a live re-check of the routed records, with the
second comb's severity mix standing for "mostly S3" ([decision](../../decisions/2026-12-targeted-close-out-after-85-1.md)).

## Do not

Change domain, contracts, host, persistence, gateway behavior or production page styling. No redesign slices before selection. No unverified audit claims or invented usability metrics.

## Acceptance check

- Run the standalone capture command against the existing e2e server configuration and prepared scratch data. Capture all six seeds, both themes and 1440×900 / 1024×768 / 375×812 touch; use selected meaningful surface/state combinations rather than a Cartesian explosion.
- Each capture index entry names route, seed, persona, theme, viewport, state, screenshot, axe results, console errors and accessibility tree. Clock is SEED_NOW, animations disabled, network idle awaited. Index includes explicit unavailable/not-captured coverage rather than implying completeness.
- Script 8–12 core tasks from spec and notes; record successful and blocked steps, interaction counts, surfaces, dead ends. Discoverability remains an independent observer judgement, not a claim derived from a script's success.
- Show baseline as a private contact-sheet page and obtain Gate 0 inventory confirmation before audits count as complete.
- Task walkthroughs provide a full 8–12 tasks × three personas ledger, including explicit blocked or inapplicable outcomes, plus a separate 375 px touch pass and keyboard-only completion attempts for every core task; auditors narrate expectations before actions. Seven independent auditors each receive only their lens, inventory, capture locations and cold brief. Findings use the protocol JSON schema and no proposed fixes. Orchestrator reproduces every admitted finding; unreproduced claims remain excluded.
- At Gate 1 show 8–15 evidence-backed themes (or explain a smaller observed set), ordered tokens → primitives → patterns → shell → page; 5–8 principles; 2–3 distinct alternatives for every substantially changing visual theme, with a theme-to-alternative mapping when holistic directions cover multiple themes, and at least one transform/opacity motion demo. Glass constraints include AA over busy backing content, both preferences and no-filter fallback, long-canvas/phone performance, limited blur layers, token-only values and live Lab tuning.
- Run harness checks, e2e typecheck, docs:check and lint; relevant existing phone/browser journeys and build budget for any actual web-tooling change. Record all unrun checks honestly.

## File-level change list

| File | Responsibility |
|---|---|
| `docs/roadmap/completed/70-ui-ux-overhaul.md` | Only plan; inventory, review rounds, evidence ledger and gate state |
| `docs/roadmap/goals.md`, `docs/roadmap/progress.md` | User-requested direction and generated board |
| `apps/web/src/app/prototype/dev-panel/dev-panel-store.ts` | CURRENT_SLICE 70 |
| `apps/e2e/seed.ts`, `apps/e2e/ux/isolation.ts` | Optional test host override and browser-only forwarding to isolated ports 4311/4201 |
| `apps/e2e/ux-capture.config.ts` | Separate Playwright entry, reuse existing servers and preparation |
| `apps/e2e/ux/report.ts` | Private contact sheet, raw diagnostic summary and explicit verification limits |
| `apps/e2e/ux/coverage.ts`, `apps/e2e/ux/coverage.test.ts`, `apps/e2e/ux/matrix.test.ts` | Every inventory row and target-state clause exported honestly; missing-axis and duplicate-path checks |
| `apps/e2e/ux/capture.ts`, `apps/e2e/ux/matrix.ts`, `apps/e2e/ux/tasks.ts` | Capture driver, selected coverage, scripted 8–12 core tasks |
| `apps/e2e/ux/harness.test.mjs`, `apps/e2e/ux/tasks.test.ts`, `apps/e2e/ux/evidence.mjs` | Offline harness contract tests, run explicitly |
| `apps/e2e/package.json`, `apps/e2e/playwright.config.ts`, `pnpm-lock.yaml` | Opt-in capture command, axe dependency, exclude capture from normal e2e |
| `.gitignore` | Commit-keyed screenshot/report output |
| `docs/roadmap/70-ui-ux/` | Evidence JSON, direction and comparison assets; no separate plans |
| `docs/architecture/testing/overview.md`, `docs/architecture/testing/how.md`, `docs/architecture/testing/what.md` | Capture harness responsibility, operation, dependency |
| `README.md` | Explicit opt-in capture command |
| `.prototype/notes.json` | Only observations made during actual use |
| `apps/e2e/ux/walk/` (`walkd.mjs`, `walk.mjs`, `static.mjs`, `env.sh`, `repro/r1–r10.js`) | Phase 1 interactive audit rig: per-auditor isolated hosts, persistent headless page, orchestrator reproduction scripts; outside every test command |
| `docs/roadmap/70-ui-ux/findings/*.json`, `walkthroughs/*.json` | Raw independent auditor output: eleven finding files, four walkthrough ledgers |
| `docs/roadmap/70-ui-ux/reproduction.json`, `themes.json` | Orchestrator verdict per finding; admitted findings clustered into ordered themes |
| `docs/roadmap/70-ui-ux/direction.md` | Proposed principles and glass constraints, awaiting Gate 1 |
| `docs/roadmap/70-ui-ux/alternatives/gate1.html`, `tooling/` | Generated Gate 1 page (alternatives, contrast readout, motion study) and the builders that regenerate it and the ledgers |

If feasible, alternatives use existing Lab exported tokens; otherwise isolated static mockups with an interactive motion study avoid implementing an unchosen design. Any necessary prototype-only source/token files are named here and reviewed before editing. Decisions/spec changes await actual user choices.

## Test plan — tests first

| Test | Proves |
|---|---|
| `ux/harness.test.mjs`: matrix axes and unique keys | All required seeds/themes/viewports represented, no overwritten capture evidence |
| `ux/harness.test.mjs`: coverage ledger | Unreachable/deferred states explicitly represented, no silent omission |
| `ux/harness.test.mjs`: task definitions | 8–12 named core tasks with counting rules and no manufactured discoverability |
| `ux/harness.test.mjs`: partial evidence failure | A failed screenshot, axe scan or tree is recorded as incomplete with its reason, never successful coverage |
| Real capture smoke before full matrix | Own data file, theme after identity, fixed clock, evidence artifacts produced |
| Existing phone layout journey | Harness/tooling work did not change product behavior |

Write meaningful harness tests first and observe their red result, then implement. Pure inventory and images use inspection, not tests that mirror prose.

## Boundaries touched

Web UI and its verification tooling only. Browser scripts may use existing rig API for fixtures but interactions use accessible roles. No components acquire transports, no types are duplicated, core never imports prototype. Glass prototypes remain isolated proposals; eventual values belong in `_tokens.scss`, never scattered component literals. Scripts do not write the developer's data file. Existing pnpm test and e2e remain separate from captures.

## Explicit non-goals

Implementation plans for themes; replacing product styling; API/MCP changes; production infrastructure; automatic accessibility or performance certification from screenshots; claiming synthetic script counts measure novice discovery.

## Open questions

Gate 0 inventory completeness and Gate 1 direction/priority/alternative choice belong to the user. These gates do not block preparation of concrete reviewable artifacts. Private publication capability will be checked before choosing a delivery mechanism.

## Revisions

**Round 1 (2026-10-12):** Reviewer required a full task × persona ledger rather than sparse persona coverage, explicit keyboard-only core-task attempts, and alternatives mapped to every substantially changing theme. Acceptance now names all three. The final first-round finding added a fault-injection test for incomplete screenshot/axe/tree evidence reporting. **Round 2:** Reviewer confirmed all four findings resolved with no remaining substantive findings; inventory has now been appended from code. harness implementation has not begun.

**Diff review round 1 (2026-10-12):** Reviewer found missing Undo/Restore postconditions, uncatalogued assertion failures, browser-clock drift in tasks, and unreconciled state coverage. Tasks now assert restored controls/removed Archive entries and record any failing postcondition; browser Date is fixed. Coverage exports every inventory row and semicolon-separated target state as individually unverified rather than inferring coverage from page presence. Matrix tests reject missing axes/duplicate paths. Internal scrolling now gets additional captures because fullPage cannot expose the shell's nested scroll regions. Diff review round 2 required settled disappearance before Undo and persisted date after reload; both were added. Round 3 returned no remaining substantive correctness or boundary findings, contingent on the corrected run. The first task execution exposed two script assumptions (root default parent and Rename-prefixed region name), corrected without treating them as accepted UX findings.

**Phase 1 execution (2026-10-13):**

- **Rig.** Playwright-MCP and the built-in browser are each a single shared browser, so parallel auditors could not use them. A small interactive rig (`apps/e2e/ux/walk/`) gave every auditor its own host and a persistent page instead. The production build was served statically, because the machine has 8 GB and `ng serve` per auditor did not fit.
- **Rig fault.** It crashed twice when an auditor's `page.route` raced the forwarding route. The daemon was hardened and the rule is now documented.
- **Interruptions.** Four auditors hit a usage limit mid-run and were resumed with their own context. None was replaced or merged into another.
- **Exclusions.** The orchestrator reproduced findings with ten scripts on its own host. Claims that did not reproduce were excluded rather than softened.

## Surface inventory

Paths in this checklist are relative to `apps/web/src/app/` unless stated otherwise.
States are code-supported coverage targets, not claims that captures have been completed.
Each HTML source has its corresponding component TypeScript file unless noted.

| Check | Surface | Source paths | States and reachability |
|---|---|---|---|
| [ ] | `/` redirect | `app.routes.ts` | Redirects to `/app`. |
| [ ] | Global shell, desktop sidebar, phone navigation drawer, top bar | `core/shell/app-shell.html`, `core/shell/sidebar/sidebar.html`, `core/shell/sidebar/project-tree-item.ts`, `core/shell/top-bar/top-bar.html` | Dark/light; identity present/absent; project group expanded/collapsed; empty/populated/error tree; active route; phone drawer open/closed; inline New project form and creation error. All routes. |
| [ ] | `/app` dashboard | `features/dashboard/dashboard-page.html` | Loading/error; populated; no visible widgets; unimplemented-widget fallback. Empty, personal, busy, overdue and agent seeds; no-widgets/fallback require configured persona fixture. |
| [ ] | Dashboard widgets | `features/dashboard/widgets/registry.ts`; child folders `today/`, `upcoming/`, `active-projects/`, `recent-progress/`, `daily-digest/`, `fun-fact/`, `recent-agent-activity/`; `widget-frame/dashboard-widget-frame.html` | Seven implementations: Today, Upcoming, Active Projects, Recent Progress, Daily Digest, Fun Fact, Recent Agent Activity. Empty/populated/dense content as applicable; widget size variants. Calendar and work-summary types render unavailable fallback. |
| [ ] | `/projects/:projectId` and `/projects/:projectId/pages/:pageKind` workspace | `features/projects/project-workspace-shell.html`, `features/projects/project-page-registry.ts` | Root defaults Home; workstream resolves sole Work canvas. Loading/error/missing; navigation lazy-load placeholder/failure; unknown/disabled page fallback notice; enable-disabled-page action; missing canonical page unavailable; workstream page URL redirect. |
| [ ] | Project header and More menu | `features/projects/project-header.html`, `features/projects/project-more-menu.html` | Root/workstream labels; optional description/date; progress absent/zero/positive; completed/archived; More open; rename/description/status/date editing; inline archive confirmation; write error; Archive opening retry. |
| [ ] | Navigation tree, pencil menu, page settings and breadcrumb (Slice 81) | `core/shell/sidebar/sidebar.html`, `core/shell/sidebar/edit-project-menu.html`, `features/projects/page-settings-popover.html`, `shared/components/breadcrumb/breadcrumb.html` | Top level and a root's level; current page/location marker; workstream disclosures and depth cap; archived current and archived ancestor; pencil menu and More's mirrored items; page settings open, saving/refusal/retry; Add workstream blocked on an archived root; breadcrumb path and inline origin variant. Nested seed supplies hierarchy. |
| [ ] | Project history controls and feedback | `features/projects/history/project-history-controls.html`, `features/projects/history/project-history-feedback.ts` | Nothing available; undo/redo/both; saving/loading/unavailable/retry; blocked archived ancestor; successful/refused transition; conflict lines; other-owner Open link; dismiss. Writes, undo/redo and `#history-controls`. |
| [ ] | Creation-undone recovery | `features/projects/project-workspace-shell.html` | Missing project with captured creation; Redo available/pending/blocked by ancestor; history retry/feedback. Create then undo, or story fixture. |
| [ ] | Home and workstream Work canvases | `features/projects/project-canvas.html` | Empty/populated/dense; flow/grid; loading/error; section write error; partial placement-order notice; missing deep-link target; selected/focused target; drag/drop, keyboard movement, resizing and insertion points; unknown section fallback. |
| [ ] | Canvas insertion and section chrome | `features/projects/canvas-chrome/insertion-point.ts`, `features/projects/canvas-chrome/section-resize-handle.ts`, `features/projects/sections/section-frame/project-section-frame.html` | Hover/focus chrome; expanded/collapsed; title edit; move/resize; full/half spans; drag preview/placeholder. Settings inspector branch exists but no registered section currently supplies an inspector component. |
| [ ] | Section creation dialog | `features/projects/section-create-dialog.html` | Section/shortcut modes; type and title; pending/error; insertion anchor gone. Canvas insertion point; shortcut option only canonical Home/Work. |
| [ ] | Workstream creation dialog | `features/projects/work-create-dialog.html` | Root/nested parent choices; draft; pending/refused; parent note. Add workstream in project navigation. |
| [ ] | Shortcut picker | `features/projects/shortcuts/shortcut-picker.html` | Available sources; empty; already placed; loading/unreadable; adding/error. Creation dialog's Add shortcut. |
| [ ] | Shortcut frame | `features/projects/shortcuts/shortcut-frame.html` | Read-only section projection; expanded/collapsed; movement/resize/removal; nested source breadcrumb; archived/hidden/permission-denied source; unsupported source fallback. Nested seed supplies shortcuts. |
| [ ] | Markdown section and source editor | `features/projects/sections/markdown/markdown-section-body.html`, `features/projects/sections/markdown/markdown-source-editor.html`, `shared/components/markdown-renderer/markdown-renderer.ts` | Rendered/empty/unreadable; edit/preview; saving/refused; changed elsewhere; read-only shortcut; long/narrow prose, tables, safe-link/HTML/image handling. |
| [ ] | Task List section | `features/projects/sections/tasks/task-list-section.html` | Empty/populated/dense; loading/error; add draft; read-only shortcut; selected task; drag reorder; pending completion/delete; committed deletion recovery. |
| [ ] | Task row | `features/tasks/task-row.html` | Normal/overdue/completed/cancelled/high priority; selected/compact; inline title editing/error; completing/reopening/deleting. Section and fixtures. |
| [ ] | Task detail drawer | `features/tasks/task-detail-drawer.html` | Selected task; description present/absent; title draft/validation; priority/due date/estimate editing. Open task row; Design Lab embeds fixture. |
| [ ] | Progress section | `features/projects/sections/progress/progress-section.html` | Loading/error; unavailable/zero/positive percentage; count/weighted/manual selection and input; read-only projection. |
| [ ] | Reflections section and composer | `features/projects/sections/reflections/reflections-section.html`, `features/projects/sections/reflections/reflection-composer.html` | Empty/populated/loading/error; compose idle/armed/subject-linked/read-only; pending/refused; inline edit/cancel; edited entry timestamp. |
| [ ] | Timeline section | `features/projects/sections/timeline/timeline-section.html` | Empty/populated/dense; loading/error; selected/expanded detail; point/range dates; reversed source-range warning. |
| [ ] | Recent Activity section and shared feed | `features/projects/sections/activity/recent-activity-section.html`, `features/activity/activity-feed.html` | Empty/populated/dense; loading/error; human/agent actors and retained removed-entity labels. Agent and nested seeds. |
| [ ] | `/projects/:root/pages/todos` | `features/projects/pages/todos-page.html` | Empty/mixed chronology/dense; loading/unreadable; completion pending/refused; write/refresh errors; task delete recovery; descendant owner history links; archived-root writes blocked. |
| [ ] | `/projects/:root/pages/reflections` | `features/projects/pages/reflections-page.html` | Journal empty/full/unlinked; no/multiple containers; container, picker and journal loading/errors; refresh failure; subject candidates empty/populated; retained reopened/archived subjects; composer/read-only. |
| [ ] | `/projects/:root/pages/archive` and archived items | `features/projects/pages/archive-page.html`, `features/projects/archived-region/archived-region.html` | Empty/populated/dense; loading/read error/lazy content loading; ready restore/restoring/refused; archived root blocked; parent-first recovery; workstream status choice; Markdown/unknown/container recovery descriptions; descendant history links. |
| [ ] | Section removal/recovery feedback | `features/projects/section-recovery-notice.html` | Removed-to-Archive; failed removal; committed removal with failed refresh; retry/dismiss/Open Archive. Inline canvas status. |
| [ ] | `/calendar` | `features/calendar/calendar-page.ts`, `shared/components/placeholder-page/placeholder-page.ts` | Current placeholder. |
| [ ] | `/search` | `features/search/search-page.ts`, `shared/components/placeholder-page/placeholder-page.ts` | Current placeholder. |
| [ ] | `/settings` | `features/settings/settings-page.ts` | Entry page with links to agents and archived projects. |
| [ ] | `/settings/agents` | `features/settings/agents/agent-connections-page.html` | Empty/loading/error; populated permissions; busy/disabled; revoked; last-used variants. Agent seed supplies connections. |
| [ ] | `/settings/archived-projects` | `features/settings/archived-projects/archived-projects-page.html` | Empty/loading/populated; chosen status; restoring; refused/read retry; success followed by refresh error; ready roots/workstreams. Nested seed has archived hierarchy; root archive can be induced. |
| [ ] | `/prototype/design` | `prototype/design-lab/design-lab-page.html`, `prototype/design-lab/panels/live-panels.html`, `prototype/design-lab/panels/primitive-panels.html`, `prototype/design-lab/design-lab-fixtures.ts` | Token controls/reset/CSS export; copied/clipboard-unavailable/partial result. Live TaskRow, section frame/states, dashboard widget, sidebar, drawer, activity. Representative buttons, inputs, cards, project cards, menus, empty/loading/error. Fixtures independent of seed content. |
| [ ] | `/prototype/state` | `prototype/dev-panel/state-inspector-page.ts` | Shared prototype controls; layout experiment flag off; no projects/loading/error; flow/grid per-project saving states. |
| [ ] | Global development dialog | `prototype/dev-panel/dev-panel.html`, `prototype/dev-panel/dev-panel-controls.html` (the layout control deleted in Slice 85.5) | Ctrl/Cmd+Shift+D; open/closed/loading/import error; controls error/busy; persona/seed/date/theme/AI/delay/failure/flags; note draft/saved; agent empty/populated/revoked/token copied. |
| [ ] | `**` not-found | `shared/components/placeholder-page/not-found-page.ts` | Unknown route. |
| [ ] | Toast/popover reconciliation | Feedback, More menu and page-settings sources above | No dedicated toast/popover implementation found. Inline project/history/recovery/page notices and More/page-settings surfaces are the implemented equivalents; select/date/title browser UI remain native. |
| [ ] | Storybook | `apps/web/.storybook/main.ts`; story paths below | Nineteen files. Component fixtures cover rare pending/refused/read-only conditions; route integration requires separate capture. |

### Storybook files

Relative to `apps/web/src/app/`:

```text
shared/components/markdown-renderer/markdown-renderer.stories.ts
shared/components/breadcrumb/breadcrumb.stories.ts
core/shell/sidebar/sidebar.stories.ts
features/tasks/task-row.stories.ts
features/settings/archived-projects/archived-projects-page.stories.ts
features/projects/work-create-dialog.stories.ts
features/projects/shortcuts/shortcut-picker.stories.ts
features/projects/shortcuts/shortcut-frame.stories.ts
features/projects/project-canvas.stories.ts
features/projects/project-creation-recovery.stories.ts
features/projects/section-create-dialog.stories.ts
features/projects/section-recovery-notice.stories.ts
features/projects/archived-region/archived-region.stories.ts
features/projects/history/project-history-controls.stories.ts
features/projects/pages/archive-page.stories.ts
features/projects/pages/reflections-page.stories.ts
features/projects/pages/todos-page.stories.ts
features/projects/sections/markdown/markdown-section-body.stories.ts
features/projects/sections/reflections/reflection-composer.stories.ts
features/projects/sections/section-frame/project-section-frame.stories.ts
```

### Seed and state fixture anchors

Source: `packages/prototype-data/src/seeds.ts`.

- `empty`: no projects.
- `personal-workspace`: `project-personal`.
- `busy-week`: `project-launch`, `project-home`, `project-course`, nested `project-launch-comms`.
- `nested-projects`: `project-renovation` → `project-kitchen` → `project-cabinets`; sibling `project-garden`; archived `project-legacy` → `project-legacy-child`; separate-owner `project-alex-private`; shortcuts, reflection page container and archived Markdown.
- `overdue-chaos`: `project-client-migration`, `project-admin`.
- `agent-heavy`: `project-work-manager`, `project-agent-ops`, activity and agent connections.

Overloaded is a data-density condition, not a separate template branch. Busy/overdue/nested
seeds supply meaningful density; stronger overload requires deterministic fixture expansion.
Prototype delay/failure controls expose loading and error states. Domain-specific refusal,
malformed configuration, unknown section, and committed-write/failed-refresh states require
targeted fixtures or stories rather than an assumption that a seed reaches them.

## Outcome

**Gate 0 checkpoint (2026-10-13), inventory approved by the user.** The code-derived
inventory has 38 rows and names all 19 Storybook files. The opt-in harness produced 182
successful selected capture cells, with screenshots, axe scans, console logs, ARIA snapshots
and layout measurements. A subsequent run added scroll-region frames for busy-week,
agent-heavy, Design Lab and the task drawer. The full inventory/state denominator remains
explicitly unverified rather than inferred from page screenshots. Storybook variants,
transient drag states and rare failure/race fixtures are coverage gaps, not successes.

Ten expert task paths ran: nine completed; connecting an agent is recorded as blocked
because the existing page only manages seeded connections. Counts include text-field focus
when needed; native date keystrokes are unmeasured, not zero-cost evidence. Discoverability,
all-persona and keyboard/touch walkthroughs require Phase 1. The durable
[baseline ledger](../70-ui-ux/baseline.json) retains task steps and limits; generated captures
remain in `apps/e2e/ux-output/c94f0f0e97a3004ac8e2359a116bed6bc1fdf0fc`.

The capture servers use 4201/4311, preserving the developer's occupied live host and data.
The first standard-port attempt refused safely. Independent plan/diff review findings were
repaired and re-reviewed to no substantive findings. The task helper's usage-limit failure
was completed by the orchestrator; no independent audit was claimed on that basis.

**Verification:** both capture runs and the final task-only run passed; seven standalone
harness/counter/matrix/coverage checks, e2e TypeScript, documentation structure and all 11
focused dev-panel-store tests passed. Final offline-suite/lint results are recorded below.
No full ordinary e2e, Storybook run, production build, MCP walkthrough, glass contrast or
blur-performance assessment has been claimed. There is no production styling change.

**Deferred:** Phase 1 task/persona, keyboard and touch walkthroughs; seven fresh-context lens
audits and orchestrator reproduction; Phase 2 synthesis, principles, alternatives and motion
study. No redesign slices have been planned. The umbrella remains active through Gate 1.

**Documentation updated:** goals and generated board, testing overview/how/what, README,
and this plan. No taste decision or spec amendment is recorded before user selection.

**Final checks (2026-10-13):** pnpm test passed: 2,969 workspace tests plus nine root tooling tests, zero skipped. pnpm lint passed including docs:check. A first concurrent lint saw the documentation test's intentional temporary broken-link fixture; the sequential rerun passed after its cleanup. Private publication initially hit automatic-review rejection; the user explicitly approved the exact destination and seeded artifacts on 2026-10-13. Publication status is recorded below.

**Private Gate 0 publication:** [Baseline contact sheet](https://canvas-ux-baseline-oct12.wholecup17.chatgpt.site), verified succeeded on 2026-10-13. Site appgprj_6acdf2662edc8191881a5b7ef190e42a remains owner-private. Source packaging used installed Git Bash and TAR_OPTIONS=--force-local for the Windows drive path. The user subsequently confirmed "the inventory looks good" on 2026-10-13. Gate 0 inventory approval is recorded; it does not certify uncaptured states or approve a redesign.

**Gate 1 checkpoint (2026-10-13), awaiting the user's choice.**

*Phase 1 (independent comb).* Twelve fresh-context auditors drove the running app or read the
captures. Each got only its brief, the inventory, the capture locations and the finding schema,
and none saw another's output.

- **Walkthroughs:** Demo with mouse at 1440, plus T02 and T07 at 1024; a 375 px touch pass; a
  keyboard-only pass; Alex and Sam with mouse.
- **Lenses:** hierarchy, consistency, affordance, states, accessibility, copy and IA.
- **Persona ledger.** All ten tasks were run for every persona. Demo completed T01–T09 in all
  three input modes, and T10 (connect an agent) was blocked every time. For Alex and Sam,
  T01 completed and T02–T10 were inapplicable, because their workspaces lack the referenced
  objects. Their own-content equivalents completed, except T10, which was blocked.
- **No leaks.** No Demo data reached the other personas.

*Reproduction.* Every finding received an orchestrator verdict from live scripts r1–r10, from
full-resolution captures or from source.

- **Totals:** 318 filed, 296 admitted (5 S1, 142 S2, 149 S3), and 22 excluded: 3 not reproduced,
  1 not reached and 18 unverified. [reproduction.json](../70-ui-ux/reproduction.json) gives the
  method and verdict for each.
- **S1:** all five S1 findings are one problem. Connecting an agent exists only in the dev panel.
- **Corrections to auditor claims:** restoring is not silent (a header status appears, out of
  view of the row). The placeholder passes contrast at 4.56:1. The "body required" error clears
  on a filled save.

*Phase 2 (orchestrator synthesis).* [themes.json](../70-ui-ux/themes.json) clusters the admitted
findings into fifteen root-cause themes, in layer order:

- tokens: TH01–03
- primitives: TH04–06
- patterns: TH07–10
- shell: TH11–13
- content and page: TH14–15

[direction.md](../70-ui-ux/direction.md) holds eight principles and the glass constraints.

*The Gate 1 page.* [alternatives/gate1.html](../70-ui-ux/alternatives/gate1.html), published as a
private Claude artifact (https://claude.ai/artifact/SZ5TSfguMziAvFtRNEjYBq), shows:

- three alternatives side by side: A Frost, B Depth and C Pane;
- dark/light, desktop/phone, busy-backing, reduced-transparency and no-backdrop-filter toggles;
- a worst-case contrast readout for each alternative;
- a transform/opacity motion study with slow-motion and reduced-motion modes;
- a theme-to-alternative map and six product questions.

*Measured result.* Under the strict worst-case model, frosted surfaces need a tint alpha of
0.82–0.88 for AA on muted text. A and C meet it in both themes. B does not, and is presented
with that cost. The private ChatGPT Site from Gate 0 could not be updated from this tool
environment, so Gate 1 is a separate private page.

*Not done.* No `.prototype/notes.json` entries were added, because the orchestrator did not use
the app as a person, and inventing friction is barred. The other checks not run, and why, are
on the Gate 1 page under "Method and limits". No redesign slice has been planned. No decision
entry or spec amendment was written before the user's choice.

**Gate 1 approved (2026-10-14).** The user chose **B, Depth**, kept the theme priority and all
eight principles, and answered the six product questions. The answers are recorded as seven
decision entries, amendments to ten reopened entries, and corrections to §21, §22, §23, §26, §53
and §67:

- [Depth direction](../../decisions/2026-10-frosted-glass-depth-direction.md)
- [agent connections are a product surface](../../decisions/2026-10-agent-connections-are-a-product-surface.md)
- [prototype scaffolding stays](../../decisions/2026-10-prototype-scaffolding-stays-for-now.md)
- [split accents stay](../../decisions/2026-10-accents-stay-split-per-theme.md)
- [the theme follows the device and persists](../../decisions/2026-10-theme-follows-device-and-persists.md)
- [one navigation tree](../../decisions/2026-10-one-navigation-tree.md)
- [creation defaults](../../decisions/2026-10-creation-defaults-follow-the-open-work.md)

[direction.md](../70-ui-ux/direction.md) is marked approved. The Gate 1 page is unchanged and
still records the options as they were presented.

**The overhaul closes (2026-12-15).** Every redesign slice is complete with Gate 2 accepted, and the §8 stop rule
holds at the owner's stricter bar, 0 open S2. The second comb ([Slice 85](../completed/85-overhaul-comb-2.md)) routed
its records to [85.1](../completed/85.1-comb-fixes-2.md) and [85.2](../completed/85.2-comb-fixes-navigation-words-states.md);
the targeted close-out ([85.3](../completed/85.3-targeted-close-out.md)) measured the stop rule at `CX` (`cb37f55`):
no S1, 11 open S2, the core tasks at or below baseline with no dead end, 0 serious or critical axe, "mostly S3". The
owner then asked for all 11 to be fixed: [Slice 85.4 — Close-out fixes](../completed/85.4-close-out-fixes.md) fixed
them, and [Slice 85.5 — Container layout pass](../completed/85.5-container-layout-pass.md), which he asked for before
85.4's real use, added the flow and grid picker, the reviewed add-section and resize controls, animated moves and
resizes, and flow only on mobile. At 85.4's `CY` (`69ef4c5`, with 85.5 in it) the re-measure counts **0 open S2**:
all 14 routed records `gone`, the guards holding (axe over 62 touched cells, T05, both T07 re-walks), and openS1, the
core tasks, axe and "mostly S3" carried from `CX` ([tally](../70-ui-ux/close-out-85-4/tally.json),
[ledger](../70-ui-ux/close-out-85-4/ledger.json)). The evidence, first to last:
- the Gate 0 baseline: [Baseline contact sheet](https://canvas-ux-baseline-oct12.wholecup17.chatgpt.site) (owner-private);
- the final contact sheet, the capture at `CX`: https://claude.ai/artifact/NAawNbhPSjuUAqZv3DWcvh;
- 85.4's Gate 2 sheet, every cell that changed after `CX`: https://claude.ai/artifact/M8cu963maKcDwCzNJbFnDP;
- 85.5's Gate 2 sheet, the container layout pass: https://claude.ai/artifact/R3z531dsyJc1ELqGwcXnCt.

Left open, by decision or as S3: the TH12 S3 records that stay open by decision under the
[scaffolding decision](../../decisions/2026-10-prototype-scaffolding-stays-for-now.md), the unrouted S3 records
C85-L2-019, C85-L3-002, CO85-002 and CO85-004, and real use's icon-only history controls on touch screens in a narrow
header (`note-2026-12-15-002`). The touch and real-device work is [Slice 86](../planned/86-touch-and-real-device-follow-up.md).

## Next-chat handoff — Phase 3 (slice plan)

**Slice 71 completed (2026-10-14):** [Depth tokens and theme](../completed/71-depth-tokens-and-theme.md); Gate 2 accepted.

**Slice 72 completed (2026-10-15):** [Primitives](../completed/72-primitives.md), redesign slice 2 (TH04, TH05); Gate 2 accepted. TH06 stays with slice 3, except W1-004 and W3-007 (focus into the New project field), which slice 72 closed; slice 3 must not re-plan them. Its Outcome lists what it deferred to slices 3–9.

**Slice 72.1 completed (2026-10-15):** [Primitives follow-ups](../completed/72.1-primitives-follow-ups.md) answered 72's open questions: ghost buttons keep a faint edge at rest, the token lint reads style values held in TypeScript, and the stdio and domain import-lint timeouts grow with the child processes they start.

**Slice 73 completed (2026-10-17):** [Lifts and focus](../completed/73-lifts-and-focus.md), redesign slice 3 (TH06 plus L2-006); Gate 2 accepted. Quick-add no longer opens details; redesign slice 4 keeps scroll-into-view and feedback. Its Outcome lists the deferrals to slices 4, 5, 7 and 9 and the open questions: 57 bytes of bundle headroom, reported muted-on-lift contrast, and core tasks T07 and T10 blocked since the baseline.

**State.** Phases 0–2 are complete and Gate 1 is answered. Redesign slices 1–3 are
[71](../completed/71-depth-tokens-and-theme.md), [72](../completed/72-primitives.md) and
[73](../completed/73-lifts-and-focus.md), all complete. Slice
[74](../completed/74-feedback-toast-and-undo.md) completes redesign 4a and
[75](../completed/75-feedback-pending-and-placement.md) completes 4b, so redesign slice 4 is done.
The umbrella stays active. The
user raised the bundle's hard ceiling to 1100 kB after slice 73
([decision](../../decisions/2026-08-initial-bundle-budget.md)); the 850 kB warning still reports.

**Redesign slice 4 is split (2026-10-17, the user's choice).** TH07's 38 findings would not fit
one sheet. [Slice 74](../completed/74-feedback-toast-and-undo.md) (completed, Gate 2 accepted) delivers the toast,
inline Undo and confirmations, 20 findings. [Slice 75](../completed/75-feedback-pending-and-placement.md)
takes pending, saved, row failures and new items in view, 13 findings, plus the four TH15 quick-add
findings slice 73 implemented. L3-016 goes to slice 5, L3-017, L3-012 and W4-031 to slice 6, and
L3-023 to the agent connections slice. The user also answered W4-020: Archive is always
visitable, and its toggle only shows or hides it in navigation, so opening it records no Undo step.
Later slices keep their numbers in the sequence below, not roadmap ids.

**Slice 74 completed (2026-10-18).** The user accepted Gate 2 after the short Archive-label
revision. One content-track toast confirms writes and offers receipt-specific Undo; Archive
visits write nothing. Its record contains the independent reviews, 194-cell zero-gate sheet,
sixteen visual pairs, twenty finding mappings and 185 passing browser journeys. Busy-week and
nested-projects desktop/touch use is recorded in `.prototype/notes.json`. Slice 75 remains
planned and is the next feedback slice; pending/saved cues and placement remain deferred.

**Slice 75 completed (2026-10-20).** The user accepted Gate 2, including a listed 24 px rise on
project pages: the canvas live region left the grid. Pending rows paint within 5 ms. Failures sit
on their row, field or card, and the drawer says Saving… and Saved. Created sections and shortcuts
are revealed with focus, and the working list holds still under growing activity. TH07 is closed
with the four TH15 quick-add findings. Its record lists the deferrals: a row error below the fold,
agent Revoke, and the drawer's raw facts. The next redesign slice is 5.

**Slice 76 completed (2026-10-21).** The user accepted [Section chrome](../completed/76-section-chrome.md)
at Gate 2: 194 pairs, zero gate failures, fourteen findings fully closed and two partly closed.
Tools stay quiet and visible; headings name sections; insertion owns the full plus; Add is
persistent; collapse answers within 7.2 ms in the delayed-write evidence. T03/T05/T06 retain
their budgets. Inert shortcut rows remain with slice 6, the project-header edge with slice 7
and default names with slice 9. Initial bundle headroom is 1.13 kB; redesign slice 6 is next.

**Redesign slice 6 is split (2026-10-21, the user's choice).** 6a Objects is
[Slice 77](../completed/77-objects-one-row-shape.md) (TH09 plus the row items deferred to slice 6).
L1-027 moves to the agent connections slice. 6b States (TH10, the Markdown editor's Cancel and
Preview, L4-023's count half) follows it. The user also raised the initial-bundle ceiling to
1150 kB, recorded by slice 77.

**Slice 77 completed — Gate 2 accepted (2026-10-25).** A task has one row anatomy on every
surface; rows outside their owner open its section, Timeline and shortcut rows link or stay
static, and the picker groups sources with one Preview. The accepted sheet has 194 pairs and zero
gate failures; T11 now completes in one click. The initial bundle is 1,101.98 kB under the 1150 kB
ceiling. The drag explanation's layout shift (`note-2026-10-22-002`) is open; redesign slice 6b
is next.

**Slice 78 completed — Gate 2 accepted (2026-11-01).** [States: failures and loading](../completed/78-failures-and-loading.md),
redesign slice 6b-1 (TH10), closes ten findings (9 S2, 1 S3).
- **Gate 2:** the user accepted the sheet (194 pairs, zero gate failures).
- **Real use** found two problems. A recovered project kept a bare header Retry, which is fixed.
  Focus fell to the top of the page after a successful Try again.
- **The user's answers (2026-11-01):** Q11, focus now moves to the recovered region's heading.
  Q12, the 375 sidebar failure stays inside the closed Menu.
- **Bundle:** the initial bundle is 1,140.75 kB, under the 1,150 kB ceiling.
- **Deferred:** Slice 79 takes the header archive refusal's sentence. The §8 comb takes the
  history Retry left by a write that failed while the workspace was unreachable.

**Slice 79 completed — Gate 2 accepted (2026-11-05).** [States: empty, archived and editing](../completed/79-empty-archived-and-editing.md),
redesign slice 6b-2 (TH10), closes twelve findings (11 S2, 1 S3). Redesign slice 6b is done, and with
it the patterns layer (TH07–TH10).
- **Gate 2:** the user accepted the sheet (194 pairs, 34 visual pairs, zero gate failures), with the
  archived-only sidebar's link reworded to "View archives".
- **Real use** found nothing broken in the slice's scope and changed no code. It raised four wording
  or consistency points.
- **The user's answers (2026-11-05):** Open question 10, option (b): those four go to the §8 comb and
  the slice closes as built. Open question 11: the Todos intro sentence goes to the comb too.
- **Bundle:** the initial bundle is 1,149.69 kB, only 0.31 kB under the 1,150 kB ceiling.
- **Not current:** the full `pnpm e2e` and the Storybook build were not re-run after Q9, the review
  fixes and the sidebar wording; the slice's Outcome says exactly what ran.

**Completed: [Slice 80, cascading project archive](../completed/80-cascading-project-archive.md)
(user decision 2026-11-05, Gate 2 passed 2026-11-09).** Archiving a project with live workstreams is now
one confirmed "Archive X and its N workstreams", and the restore brings back only what was archived with
it.
- **What changed.** The caller names the whole live subtree. The workstreams come down marked with their
  statuses, as one action. Every restore, Undo and Redo moves exactly that group, in the web and through
  MCP. A marked workstream comes back only through its owner.
- **The rule it reverses.** Slice 25.0 and §31's no-cascade rule. The decision is
  [Cascading project archive](../../decisions/2026-11-cascading-project-archive.md), with amendments
  across the archive decisions and spec §23, §26, §31, §39 and §54.
- **Bundle:** 1,139.37 kB initial, with the ceiling unchanged at 1,150 kB, because
  `/settings/archived-projects` became lazy.
- **Real use (step 13, 2026-11-09).** It ran on `nested-projects` at 1440 by mouse and keyboard, at 375
  by touch, and through a real MCP client. It found no defect and changed no code. Its wording points are
  comb items 12–17 below; two more predate the slice and are in its Outcome.

**Slice 81 completed — Gate 2 accepted (2026-11-24).** [One navigation tree](../completed/81-one-navigation-tree.md),
redesign slice 7 (the user's choice, 2026-11-09; alternative B picked 2026-11-10).
- **What changed.** The project column is gone. The sidebar holds one tree with one current item, a back-chevron
  and a pencil "Edit project" menu (page settings, Add workstream, both also in More). The phone has one Menu and a
  drawer with no Close. The header has a themed breadcrumb, and pages have document titles, a skip link and one `h1`.
- **Bundle:** 932.25 kB initial, with the ceiling unchanged at 1,150 kB (the bundle audit paid for it).
- **Accepted:** T08 +1 click; T10's dead end, which predates the slice; Open question 20 (a), the phone header
  checked by height.
- **Real use (step 15, 2026-11-24).** It ran on `nested-projects` and `busy-week` at 1440 mouse, 1440 keyboard and
  375 touch, plus MCP `create_project` under Kitchen (the live frame refreshed the tree). One defect fixed
  (`18efc35`: an archived row's name broke inside a word in the drawer). Comb items 18–22 below.
**Completed: [Slice 82, the protocol §8 comb](../completed/82-overhaul-comb.md).** The user passed
[Gate 3](../70-ui-ux/comb-82/gate3.md#gate-3-answers) on 2026-11-26.
**Completed: [Slice 82.1 — Comb fixes](../completed/82.1-comb-fixes.md)** (Gate 2 passed 2026-12-01): a typed due date
saves once, and task links land on their row. **Completed: [Slice 82.2 — Comb fixes: canvas, focus and
forms](../completed/82.2-comb-fixes-continued.md)** (Gate 2 passed 2026-12-02): touch chrome says what it does,
selection differs from focus, failures offer their retry, and dialog footers end with the commit. **Completed:
[Slice 82.3 — Comb fixes: links, archive and names](../completed/82.3-comb-fixes-links-and-names.md)** (Gate 2
passed 2026-12-02, confirming L7-009 and W4-016 closed): links lead where they say, the root's first page has one
name, archive and restore say one thing one way, invalid states are repaired on load, and Add a section offers a
visible Shortcut choice. **Completed: [Slice 82.4 — Repair-on-load comb](../completed/82.4-repair-on-load-comb.md)**
(2026-12-03, the user's backlog request): live work under an archived project is now an integrity invariant, and the
reads, guards and banner sentence that handled it are gone; nothing a person sees changed. **Completed:
[Slice 83 — Agent connections](../completed/83-agent-connections.md)** (redesign slice 8; Gate 2 passed 2026-12-04):
Settings › AI & Agents connects an agent (name, preset read grants, a setup step with the token, HTTP settings and
stdio line), every live card reopens its setup, Revoke is confirmed and permanent, a revoked card shows no grant,
and a permission change says it saved. It closes every open S1 (T10's dead end) and, by the user's Gate 2 answer
to Open question 5, W4-022 and C82-W4-011. Real use configured an HTTP and a stdio MCP client from the setup step.
**Completed: [Slice 84 — Vocabulary](../completed/84-vocabulary.md)** (redesign slice 9; Gate 2 passed 2026-12-04):
statuses, priorities, owners, kinds of work, removals and activity lines read as product words, and every date reads
"4 Sep 2026" (native date inputs excepted); removing a task is Remove task and says Removed, while an agent still
reads Archived. It closes the 24 routed TH14 S2 records. Real use on three seeds, three input modes and an MCP client
fixed one feed line ("Task removal undone"). **Done (2026-12-04):** the small follow-up the user asked for at Slice 84's
Gate 2. At 1024 px the Home dashboard's Today rows squeezed the task title beside the meta line, so titles wrapped
inside words ("Export legacy record s", `note-2026-12-04-005`). Home's widget rows now put the title on its own line
above the meta at every width, and activity rows put the event's words above the badge and time
([decision](../../decisions/2026-12-widget-rows-put-the-title-above-the-meta.md), `note-2026-12-04-006`). It was a small fix outside a slice, so it has no plan file. **Completed: [Slice 81.1 — Dashboard and Archive layouts](../completed/81.1-dashboard-and-archive-layouts.md)**
(Gate 2 passed 2026-12-05): an Archive item reads name, facts, then its restore control at every width; Home and the
Archive page keep one gutter, the workspace's; the Markdown editor opens with its Save in view; and, from the Gate 2
feedback, the phone project header gives the name its own row; after the gate, real use moved a phone row's tools
under its title so no Task List title breaks inside a word. It closes its 25 routed S2 records (the thirteen PR #14
answered and L5-018 confirmed by evidence and Gate 2). It was the last routed slice: every Gate 3 route is taken.
**Completed: [Slice 85 — Protocol §8 comb, second pass](../completed/85-overhaul-comb-2.md)** (Gate 3 passed
2026-12-07, the owner's "go with recommended"; [answers](../70-ui-ux/comb-85/gate3.md#gate-3-answers)). The comb
recaptured everything at `C85` (`7488a64`). It admitted 216 findings: no S1, 28 S2 and 188 S3, so it is mostly S3
(87%). The stop rule fails on three criteria:

- **Open S2:** 35 after Gate 3 closed L6-001, L7-013 and L6-023, against fewer than 15. That is 9 open by decision
  plus 26 C85 S2.
- **Core tasks:** a keyboard dead end in T07 (C85-W3-006).
- **Axe:** the Design Lab's section tool specimen.

**Closed 2026-12-09: [Slice 85.1 — Comb fixes](../completed/85.1-comb-fixes-2.md)** (Gate 2 passed), planned from the [planning brief](#slice-851-comb-fixes--planning-brief) below, with
C85-W3-006 first. Its plan was accepted on 2026-12-07 (the owner, "go with recommended", Open questions 1 to 7 (a)): it
builds the canvas, overlay and layout records, and [Slice 85.2 — Comb fixes: navigation, words and states](../completed/85.2-comb-fixes-navigation-words-states.md)
takes the rest, each with its own Gate 2 ([decision](../../decisions/2026-12-second-comb-routes-to-85-1.md), amended). **Closed
2026-12-10: [Slice 85.2](../completed/85.2-comb-fixes-navigation-words-states.md)** (Gate 2 passed; real use recorded; its Outcome lists the 15 ledger ids). **Closed
2026-12-12: the targeted close-out, [Slice 85.3](../completed/85.3-targeted-close-out.md)**
([decision](../../decisions/2026-12-targeted-close-out-after-85-1.md), amended 2026-12-12). It measured the stop rule at
`CX` = `cb37f55`, and all five criteria hold:
- no S1;
- **11 open S2**, against fewer than 15: the 9 open by decision, C85-L3-001 (`partly`) and CO85-001;
- T01–T12 at or below baseline, with no dead end;
- 0 serious or critical axe results;
- "mostly S3", carried.

Its [sheet](../70-ui-ux/close-out-85/sheet.md) and the final contact sheet are published as private pages
(https://claude.ai/artifact/1xXerDYEXen7newdbcAdKa, https://claude.ai/artifact/NAawNbhPSjuUAqZv3DWcvh). The owner
answered on 2026-12-12: "just keep going until you fix all the serious issues, and go with recommended otherwise". So
the umbrella does not close yet.

**Closed 2026-12-15: [Slice 85.5 — Container layout pass](../completed/85.5-container-layout-pass.md)** (Gate 2 passed,
with the owner's one change, flow only on mobile; real use recorded) **and [Slice 85.4 — Close-out
fixes](../completed/85.4-close-out-fixes.md)** (Gate 2 passed; real use combined with 85.5's). 85.4's re-measure at
`CY` = `69ef4c5` counts 0 open S2: the 14 routed records, C85-L3-001 (the phone Undo label), CO85-001 (the 320
removal toast), the 7 Design Lab records at phone width and the Calendar and Search records (L7-011, C82-L7-005, with
the joined C85-L6-001 and C85-L7-004, and C82-L6-016) are all `gone`, and the guards hold. **This umbrella is closed**
(see the Outcome's last paragraph). The touch and real-device work is
[Slice 86](../planned/86-touch-and-real-device-follow-up.md) (planned).

The §8 stop rule requires fewer than 15 open S2 records, including the 9 that were open by decision, so the close-out
passed with 11 (at most 5 other S2 records could stay open). The owner's 2026-12-12 answer goes further: 0 open S2
before the umbrella closes ([S2 threshold](../../decisions/2026-11-overhaul-s2-stop-threshold.md), amended). T08's four-click exception lapsed at Slice 85.2 (R16's Choose
pages… makes its path 3 clicks, at its baseline; [decision](../../decisions/2026-11-t08-baseline-exception.md)), so
no task stands as an exception, and T10's baseline is Slice 83's path, 3 clicks and 3 typed characters
([decision](../../decisions/2026-12-t10-baseline-is-the-connect-path.md)).

### §8 comb list

The second comb's re-verified [comb list](../70-ui-ux/comb-85/comb-list.json) is the current one. Item 1, the
Reflections page's own padding inside the project track, is open as C85-CL-01 (S3), and Gate 3 routed it to Slice 85.1; the split moved it to Slice 85.2 (2026-12-07).
Item 2, phone rows with a tool, is closed. The earlier [C82 list](../70-ui-ux/comb-82/comb-list.json) is history: its
item 1 was closed at C82, and C82-CL-02 to -22 went to 82.1.

### Slice 85.1 (Comb fixes) — planning brief

Slice 85's Gate 3 (2026-12-07) routed the second comb's open S2 records here. The slice is [completed](../completed/85.1-comb-fixes-2.md) (closed 2026-12-09; created 2026-12-07 with `roadmap.mjs new 85.1 …`); its planning session runs the five AGENTS.md steps with the protocol §6
extras (findings closed, capture scope, visual acceptance, behaviour versus appearance).

- **Sources.** The [Gate 3 digest](../70-ui-ux/comb-85/gate3.md) holds the routing table, and
  [`reproduction.json`](../70-ui-ux/comb-85/reproduction.json) holds each record's verdict, classification and
  `decisionCitation`. The findings are in `comb-85/findings/`, the themes in `themes.json` and the ledger in
  `ledger.json`. The crops are in the git-ignored
  `apps/e2e/ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/` (only in the container that captured
  them). Each record can be reproduced by its `repro` steps or by `apps/e2e/ux/walk/repro/c85-4b-*.js`.
- **First: the T07 dead end, C85-W3-006** (S2). In Add a shortcut, Tab from a source's Preview wraps to the dialog's
  first control, and Shift+Tab reaches Cancel, which closes the dialog. Its sibling is C85-W3-007.
- **The other S2 defects, by routing row** (all `C85-`; S3 siblings in brackets):
  2. Closing the Pages popover outside also acts beneath, and the canvas jumps 24 px: W1-014, W2-007 [W2-008, L3-016,
     W4-009, L5-006].
  3. The task drawer dims the page but is not modal at desktop width: L5-001.
  4. The sticky add-task bar covers the first row: W2-004 [L1-021, L2-028].
  5. The dashboard grid is a ragged left column: L1-001 [L1-002].
  6. The empty dashboard is a page of empty widgets: L1-004 [L4-013].
  7. High-priority and overdue row edges are the same red: L1-005 [W1-010].
  8. Phone section chrome outweighs content: L1-006 [W2-012, L2-031, W2-011]. The fix must keep a readable way to
     identify the tools on touch (the C82 Gate 3 rule in
     [section chrome](../../decisions/2026-10-section-chrome-is-quiet-at-rest.md)).
  9. Phone header: the h1 is the fourth row: L1-007 [L6-030]. Check the 320 More menu here too
     (`note-2026-12-06-001`: it opens at x 235, 288 px wide, so its items are cut). Record a finding and severity only
     once it is verified.
  10. Archive items are flat stacks: L1-013 [L5-004, L2-026].
  11. Tree indentation stops after Level 2: L1-014, L7-001 [L1-015].
  12. The unlabelled "All projects" chevron swaps the sidebar: L7-002 [L3-004].
  13. Reflections lives in two places, and the journal mislabels where entries live: L7-003 [L6-021].
  14. Home's progress disagrees with the project's figure: L2-001, L6-004.
  15. Progress formula controls show two numbers at rest, with a weak selected state: L3-013 [L1-011, L4-008, L6-023].
  16. The sidebar pencil means "Rename" elsewhere: L2-008 [W1-005, L3-003, L6-032, L7-006].
  17. Undo hides what it reverses: L3-001 [L3-002, L5-007, L6-028].
  18. The task title does not look tappable: L3-010.
  19. The drawer's description and status read as editable but are not: L3-011, L6-006 [L1-025].
  20. Project load failure names nothing and loses the place: L4-001 [L4-002, L2-025].
  21. A refusal reads as a transient failure: L4-003.
  22. Date fields read month first beside "18 Sep 2026": L6-005 [W1-009, W2-006, W3-003, L1-023, L2-005].
- **Comb list.** C85-CL-01, the Reflections page's padding (S3) [L1-012, L2-019]
  ([one gutter](../../decisions/2026-12-pages-keep-one-gutter.md)).
- **Riding along (answer 2): five clusters introduced since C82,** all S3 and all `C85-`:
  - the Section-mode help line: W1-006, L1-022, L3-014, L4-004, L6-015;
  - the "Linked" chip: W1-016, W2-010, W3-004, W4-002;
  - agent setup copy (TH16): W1-015, W3-008, W4-006, L6-035, L3-023, L4-012, W4-011, L3-019, L6-034;
  - the toast covering controls: L1-026, L3-020, L4-011;
  - the "Undone: Removed…" wording: W1-011, W4-003.
- **The axe criterion (answer 6).** Raise the at-rest opacity of the section tools in the product and in the Design
  Lab's specimen together. C85-L5-002 measured the icon at 2.48:1 against 3:1. The specimen's `.tool__word` failed
  axe at 3.64:1 and 3.56:1. The product needs 3:1 for the icon, and the Lab needs zero serious axe results in both
  themes at 375 and 320. See the [2026-12-07 amendment](../../decisions/2026-10-section-chrome-is-quiet-at-rest.md).
- **Totals.** 26 S2 records (22 defects, two of them pairs), C85-CL-01, and 63 S3 records (62 under answer 2, plus
  C85-L5-002). Severity stays as filed (answer 3). The ledger marks the 15 prior records that these still match as
  `open-routed` to 85.1. A record this slice closes should close its prior match too, in the slice's Outcome.
- **Not 85.1.** The 9 records open by decision under
  [prototype scaffolding](../../decisions/2026-10-prototype-scaffolding-stays-for-now.md), and C85-L6-001 and
  C85-L7-004, which joined two of them. Every other S3 stays in the ledger.
- **Questions to put at planning.**
  1. *Split?* Gate 3 chose one slice, not the two-slice split (answer 1 (a)). If the review sheet would not fit
     (protocol §6), propose a split at the scope check, keeping W3-006 first.
  2. *Row 8 against the touch rule.* How should phone chrome lose weight while touch keeps a readable name for each
     tool?
  3. *Rows 14 and 15* touch the progress formula. Which number is canonical, Home's or the project's?
- **Constraints carried.**
  - The initial bundle is 966.68 kB at `C85`, under the unchanged 1,150 kB ceiling.
  - Contrast is reported outside the stop rule except as axe measures it.
  - Motion uses only transform and opacity.
  - Ports are never 4200 or 4310, with at most two browser jobs at once.
  - In this container every browser job exports `UX_CHROMIUM=/opt/pw-browsers/chromium`.
- **What follows.** After 85.1's Gate 2 comes the targeted close-out
  ([decision](../../decisions/2026-12-targeted-close-out-after-85-1.md)). Plan it as its own short step under this
  umbrella, reusing Slice 85's rig and `build-comb.mjs --comb 85`.

### Redesign slice 6b (States) — planning brief

Historical brief: 6b was created as [slice 78](../completed/78-failures-and-loading.md), completed as 6b-1;
[slice 79](../completed/79-empty-archived-and-editing.md), completed, is 6b-2. The plan carries the protocol §6 extras: findings closed, capture scope, visual acceptance, and
behaviour versus appearance.

- **Scope: TH10**, "Empty, loading, error and archived states are accidental" (patterns layer), in
  [themes.json](../70-ui-ux/themes.json); the root cause and each finding are in
  [reproduction.json](../70-ui-ux/reproduction.json). Of its 22 findings, slice 77 closed three
  (L4-016, W1-042, W2-025: the shortcut rows). Nineteen remain: W1-001, W4-001, L4-020, L4-001,
  L4-002, L4-003, L4-018, L4-022, L4-027, L4-014, W4-024, L4-007, L4-008, L4-012, L4-017, L1-028,
  W4-034, L6-003 and W4-028 (the digest's overdue line). Re-count S2/S3 at the scope check.
- **Assigned to 6b by earlier records:** L3-012 and W4-031, the Markdown editor's Cancel and
  Preview (slice 74's split, then slice 77's scope check); L4-023's count half (slice 77).
- **Candidates to decide at planning:**
  - The drag explanation pushes the list down as a drag starts (`note-2026-10-22-002`, slice 77's
    open item): reserve its space here, or leave it for a small follow-up.
  - A row failure on the last visible row can land below the fold (slice 75's open question:
    should an off-screen row error be brought into view?).
  - Todos' workstream Complete keeps a pre-existing `[disabled]` (slice 75 deferral).
- **Decisions TH10 reopens:** [reactivating under an archived ancestor](../../decisions/2026-09-reactivating-under-an-archived-ancestor.md)
  and [project nesting and archive rules](../../decisions/2026-08-project-nesting-and-archive-rules.md).
  Archived work keeping live controls is a behaviour question; amend those entries, never rewrite.
  Also read [Archive is always visitable](../../decisions/2026-10-archive-is-always-visitable.md)
  and [feedback stays on the object](../../decisions/2026-10-feedback-stays-on-the-object.md),
  whose failure placement any new error state must respect.
- **Not 6b:** task reordering (Slice 20); navigation, breadcrumbs, document titles and the
  project-header edge (slice 7); agent card, Revoke failures, L1-027 and L3-023 (slice 8); product
  words, default section names and the drawer's raw facts (slice 9). TH12 scaffolding stays.
- **Comb after 6b (answered by the user, 2026-10-25): yes.** 6b finishes the patterns layer
  (TH07–TH10). Once 6b closes, and before agent connections, run protocol §8: the full re-capture,
  the core-task scripts and a fresh comb on changed surfaces with new auditors, then Gate 3 if the
  direction needs amending. No comb has run since Gate 1. 6b's plan does not include the comb;
  it is its own step under this umbrella.
- **Question to put to the user while planning:**
  1. *Split?* Nineteen findings plus the editor may not fit one review screen (protocol §6).
     Slices 74/75 and 77 were split by the user's choice; propose a split at the scope check if
     the sheet would not fit.
- **Constraints carried:** initial bundle 1,101.98 kB under the 1150 kB ceiling (48 kB headroom);
  contrast is reported, not gated; motion is transform/opacity only (direction principle 7); local
  prototype data is disposable, so seeds change and nothing migrates.
- **Evidence path, reusable as is** (slice 77's `ux/slice77.config.ts`, `objects-verification.ts`
  and sheet profile 77 are the newest model):
  - Before: export the last closing commit outside `apps/e2e/`, link `node_modules`, build it with
    `ng`, and serve that build in place of `apps/web/dist/web`. Playwright collects specs from
    anything under `apps/e2e/`.
  - [`build-sheet.mjs`](../70-ui-ux/tooling/build-sheet.mjs) takes a new `--profile`; each profile's
    gate exceptions are slice-specific, so re-scope them with a failing test first.
  - Capture labelled by theme must lock it through the real toggle and assert `data-theme`; CDP
    media emulation resets the device-followed theme.
  - Run capture jobs on their own ports (never 4200/4310), at most two browser jobs at once on this
    machine, and kill a stopped run's web and host children before the next.

### Read first

1. AGENTS.md.
2. The [overhaul protocol](../../guides/ui-ux-overhaul-protocol.md), §6–§8.
3. This plan's Gate 1 checkpoint and the paragraph above.
4. [direction.md](../70-ui-ux/direction.md), [themes.json](../70-ui-ux/themes.json) and the seven
   Gate 1 decision entries.

Each redesign slice is an ordinary roadmap slice under this umbrella. Create it with
`roadmap.mjs new`, run the five AGENTS.md steps, and add the protocol §6 extras: findings
closed, capture scope, visual acceptance, and behaviour versus appearance.

### Proposed slice sequence (layer order; re-confirm at planning)

1. **Depth tokens, Lab and blur spike** (TH01, TH02 token part, TH03).
   - Plane, glass, motion, focus-ring, z-index, breakpoint and font-weight tokens; fix the
     undefined `--font-weight-medium`.
   - Design Lab knobs and plane specimens over busy backing.
   - **First, a measured spike on per-sheet blur**: busy-week and agent-heavy at 1440 and at a
     375 px touch emulation. It answers the Depth decision's open budget question, and its
     result goes to the user. Implement Depth's demo tints as shown; contrast is reported, not tuned up.
   - The theme follows the device and persists (a behaviour change with tests first).
2. **Primitives** (TH04, TH05). Buttons (primary, secondary, ghost, danger), icon button,
   field, select, checkbox, pill and tool. Replace browser-default controls. Targets of 24 px or
   more (44 px on touch); one focus ring.
3. **Lifts and focus** (TH06). The task drawer becomes a lift that takes focus and closes on
   Escape. More becomes a menu. A page-settings popover. Focus returns after dialogs, menus and
   route changes.
4. **Feedback pattern** (TH07, plus the task-add part of TH15). An inline Undo toast at the point
   of action, pending within 100 ms, new items scrolled into view and focused, a saved
   indicator, transform/opacity motion. Slice 73 already makes adding a task preserve selection
   without opening its drawer.
5. **Section chrome** (TH08). Tools quiet at rest, a persistent add-section affordance, the full
   insertion hit area, headings that name their section (not "Rename X").
6. **Objects and states** (TH09, TH10). One task-row shape across surfaces; inert-looking rows
   become openable or stop looking openable; designed empty, loading, error and archived states;
   errors that clear.
7. **One navigation tree** (TH11, TH13, and the Add workstream part of TH15). Shell alternatives
   first, since the decision leaves the exact shape open; then implement with §77 test changes.
   Includes the phone pattern, document titles, a skip link and breadcrumbs.
8. **Agent connections.** A cross-system slice within §80. Its token mechanism is the first design
   question. Address the T10 blocker first. Gate 3 routed five C82 S1 records and their five Gate 1
   predecessors, plus three S2 records. *Completed by [Slice 83](../completed/83-agent-connections.md), 2026-12-04.*
   - Existing agent-connection and revoke flow: C82-L7-006, C82-W1-001, C82-W2-012, C82-W3-008, C82-W4-010, C82-L6-008.
   - Unresolved Gate 1: L3-023, L7-015, W1-052, W1-053, W2-031, W3-020, W4-023.
9. **Vocabulary** (TH14). Product words for IDs, enums, dates and casing. Gate 3 routed 24 S2 records. *Completed by [Slice 84](../completed/84-vocabulary.md), 2026-12-04.*
   - Drawer ids, enum labels and estimate units: C82-L2-004, C82-L6-001, C82-L6-003, C82-W1-006, C82-W2-007, C82-W3-004, C82-W4-003.
   - Timeline statuses, reflection dates, archive provenance, progress vocabulary and activity naming: C82-L6-004, C82-L6-005, C82-L6-010, C82-L6-012, C82-L6-015, C82-L6-017, C82-L6-019, C82-W1-005, C82-W2-009.
   - Unresolved Gate 1: L2-003, L2-004, L6-004, L6-005, L6-007, L6-011, L7-016, W1-025.

**Slice 81.1** (25 S2 records). Gate 3 kept the additional dashboard and Archive layout groups here. *Completed by [Slice 81.1](../completed/81.1-dashboard-and-archive-layouts.md), 2026-12-05.*
*Note, 2026-12-04.* The title-wrap fix after Slice 84 ([decision](../../decisions/2026-12-widget-rows-put-the-title-above-the-meta.md)) stacked Home's widget and activity rows. That should
answer C82-L1-001, the six Recent Progress records (C82-L2-006, C82-L3-009, C82-L4-005, C82-L5-009, C82-L6-018,
C82-L7-009) and the six Recent Agent Activity records (C82-L1-009, C82-L2-008, C82-L3-010, C82-L4-006, C82-L5-010,
C82-L6-020). They stay counted until 81.1 or the next comb re-captures them. 81.1 builds on the stacked rows rather
than reopening them; its Archive rows and the six unresolved Gate 1 records are untouched.
- Existing Archive item title and dashboard task layout debt: C82-L1-001, C82-L1-002, C82-L2-007, C82-L3-008, C82-L6-009, C82-L7-010.
- Extend the queued dashboard layout work to Recent Progress and Recent Agent Activity: C82-L1-009, C82-L2-006, C82-L2-008, C82-L3-009, C82-L3-010, C82-L4-005, C82-L4-006, C82-L5-009, C82-L5-010, C82-L6-018, C82-L6-020, C82-L7-009.
- Archived Markdown recovery row at phone width: C82-W2-001.
- Unresolved Gate 1: L1-004, L1-018, L5-018, W2-015, W2-022, W2-028.

**Open by decision** (12 S2 records, counted in the stop rule; Slice 83 closed C82-W4-011 and W4-022, the agents
empty state's seed sentence, at Gate 2 on 2026-12-04).
- Design Lab phone overflow and prototype scaffolding, including placeholder guidance: C82-L1-003, C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011, C82-L7-005, C82-L7-008.
- Unresolved Gate 1: L1-024, L6-001, L6-023, L7-011, L7-013.

After each layer group: re-capture (`pnpm --filter @cwm/e2e ux:capture`), run a fresh comb with
new auditors (the rig in `apps/e2e/ux/walk/`), and hold Gate 3 if the direction needs amending.
Stop rule: [protocol §8](../../guides/ui-ux-overhaul-protocol.md#8-phase-5--iterate-and-stop). Count all open S2 records, including TH12, against the agreed threshold of fewer than 15.

### Answered after Gate 1 (2026-10-14)

- **Creation defaults.** The interpretation is confirmed: Parent defaults to the open workstream. A newly created workstream also opens itself.
- **Agent connections** move ahead of the navigation-tree slice, so the order becomes 1–6, then 8, then 7, then 9. *Superseded 2026-11-09:* the user chose redesign slice 7 ([Slice 81](../completed/81-one-navigation-tree.md)) next, then the §8 comb, then slice 8.
- **Comb after the patterns layer (answered 2026-10-25).** The protocol §8 re-capture and fresh comb run after 6b closes and before agent connections.
- **Contrast.** The user accepted Depth's demo tints. Worst-case AA is reported on every sheet but no longer gates the work. The fallbacks and principles 4–5 still hold ([decision](../../decisions/2026-10-frosted-glass-depth-direction.md)).

### Previously waiting on the user (now answered)

- **Creation defaults.** Confirm the reading of "adding a workstream should default open" as
  "the Parent defaults to the open workstream". Say whether a newly created workstream should
  also open itself (W1-014, W2-007, not yet decided).
- **Agent connections.** Whether that slice runs before the shell slice.

### Operational traps (carry forward)

- Run docs lint after the root documentation tests, never concurrently. The documentation test
  temporarily creates an intentionally invalid Compodoc link.
- Audit and capture servers must never use 4200/4310. The rig uses 4201 and 4320 and up.
- In rig page routes, use `route.fallback()`, never `route.continue()`.
- This machine has 8 GB. Run at most about four rig browsers at once, and serve a production
  build statically instead of running one `ng serve` per auditor.
- The production build is 1101.98 kB initial after slice 77, above the 850 kB warning and under
  the user-approved 1150 kB hard ceiling ([budget](../../decisions/2026-08-initial-bundle-budget.md)).
- **Gate 0 baseline.** The private Gate 0 baseline is a ChatGPT Site (project
  `appgprj_6acdf2662edc8191881a5b7ef190e42a`). It can only be updated from the Codex environment
  with its Sites skill, and its audience must not be broadened.
- **Gate 1 page.** Gate 1 is a private Claude artifact:
  https://claude.ai/artifact/SZ5TSfguMziAvFtRNEjYBq . Rebuild it with
  `node docs/roadmap/70-ui-ux/tooling/build-gate1.mjs`; rebuild the ledger with `build-ledger.mjs`.
