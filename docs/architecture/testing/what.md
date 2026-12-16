# What the testing system is made of

Slice 79's isolated `ux/slice79.config.ts` rig runs `ux/empty-archived-verification.ts`: its
`ROWS`, `CONTEXTS` and `WRITE_CONTROLS` are the evidence for sheet profile 79, whose own copy of
the plan's context table, views, write controls, pairs and cost limits `build-sheet.test.mjs` pins
against the rig. `apps/e2e/empty-archived-editing.spec.ts` walks the same journeys in the
ordinary suite: first run, archived pages and their restore, the archive refusal, the digest's
overdue line, a kept Markdown draft and the Task List count.

Slice 78 adds `apps/e2e/states.spec.ts` for failures and loading: T12's lifted read recovering
through Try again with no empty sentence, the real provider failing only the digest, Go to Home
from an unavailable project, the sidebar's loading line, keyboard reach of Try again and Details,
and every pinned failure's edge, clearance, press, dismissal and navigation at 1440 and 375 touch.
`mcp.spec.ts` checks the null digest over HTTP MCP. The isolated `ux/slice78.config.ts` rig runs
`ux/states-verification.ts`, whose context table is the only source of profile 78's state
exemptions; `build-sheet.test.mjs` pins that table. Lab plane boxes name their `data-panel`, so a
specimen that overflows its panel is still gated as that panel's.

Slice 77 adds `ux/slice77.config.ts` and `ux/objects-verification.ts` for isolated genuine
before/after captures, title alignment, unchanged regions, the named visual inventory and
T01–T09/T11. Sheet profile 77 requires both runtime files and all pairs, removes the row
census exceptions, and gates new axe nodes and geometry outside the row changes. Its
fixture cases in `build-sheet.test.mjs` exercise missing evidence, target sizes, title
alignment, task regression, shell/Lab scope and 1 px tolerance.

The Slice 77 collector uses the opt-in content-coordinate mode of `ux/layout.mjs`; its
`harness.test.mjs` tests keep frozen profiles on viewport coordinates. Open-surface boxes
and runtime-only persona/Preview census and axe scans have independent gate fault tests.

Slice 76 adds `section-chrome.spec.ts` for named headings, roving tools, pointer/touch rename,
insertion hit areas, resize separation and optimistic collapse. Its isolated capture/runtime
rig uses `ux/slice76*.config.ts`, `ux/chrome-verification.ts` and sheet profile 76; the census
collects sliders as well as native controls. Browser evidence remains Chromium-only.

Slice 75 adds `apps/e2e/placement.spec.ts` for the browser-only facts of pending and placement:
the pending row within 100 ms and the refused second submit, a failed or unconfirmable add, the
empty-title and blank-name refusals with native validation out of the way, row failures, the
drawer's Saving…/Saved/revert, reveal and focus after a section or shortcut create, the list held
still below Recent Activity, and the per-card agent failure, at 1440 and 375 touch. It runs on the
regular servers or on the isolated rig through `ux/slice75-behavior.config.ts`.

Slice 74 adds `apps/e2e/feedback.spec.ts` for local receipt Undo, keyboard/touch focus, the
timer, cross-owner staleness and no-write Archive visits. Its opt-in
`ux/feedback-verification.ts` measures the toast's content-track clearance, focus, blur,
fallbacks and phone suppression in both themes at 1440 and 375. Profile 74 of the sheet builder
gates these measurements, closed-state geometry, phone overflow and T05/T09 task costs.

`apps/e2e/archived-projects.spec.ts` covers Settings recovery, persona isolation and the
hidden-Archive path beside `archive.spec.ts`'s ready-only root projection. Host acceptance
scripts check exact IDs over HTTP and both MCP transports; focused contract and domain tests
pin the structural eligibility and read result shapes.

Slice 69's untitled-source receipt label is checked in `mcp-acceptance.mjs` on both transports,
including the following history summary. Contracts pin `shortcutNameOf`'s title and owner
fallbacks; service tests pin every placement label, the add Activity summary, owner rename
capture and archived/hidden-source removal. Frame and canvas specs cover control names and
keyboard move announcements; browser journeys distinguish local and shortcut names, including
the seeded same-project Reflections source.

## The layers

`apps/e2e/task-interaction.spec.ts` covers Task List and Todos complete/reopen, exact owner
history, routed and injected refusals, keyboard focus, selection, drawer title edits and
read-only rows. `phone-layout.spec.ts` adds title-tap selection, Close focus return and reopen
at 375 px by touch in both themes. Transport reopen evidence lives in `api/routes.test.ts`
and `mcp-tools/src/contract.test.ts`, proved sensitive by a reverted timestamp-clear fault.

`apps/e2e/work-navigation.spec.ts` covers page settings and explicit-parent Add workstream from
the tree's Choose pages… and + Workstream, stale parents, real create refusal, transport failure,
archived-root blocking and two-tab tree/Todos refresh; `apps/e2e/project-tree.ts` holds the shared
tree helpers (`addWorkstreamButton`, `choosePages`; Slice 85.2 R16). Creation-history journeys
create through Add workstream and inspect the navigation tree; phone-layout covers the drawer's
Choose pages… and + Workstream at 375 px with touch, where each lift opens as a sheet and returns
focus to Menu (Slice 81, Slice 85.2).

```mermaid
flowchart TB
  subgraph offline["pnpm test — offline, browser-free; isolated localhost ports and temp files"]
    roadmap["root: roadmap and documentation guards (node:test)"]
    c["contracts: schema accept/reject"]
    r["repositories: store, unit of work, integrity, query semantics"]
    d["domain: every rule over InMemoryDataStore + PrototypeClock"]
    m["mcp-tools: registry, contract per tool, activity, errors"]
    p["prototype-data: seeds parse and match snapshots; Activity identity"]
    h["host: routes, errors, auth, hub, SSE, MCP handler, stdio, concurrency, live frames"]
    w["web: stores and components with fake gateway and fake live updates"]
  end
  subgraph lint["pnpm lint"]
    tsc["tsc --noEmit in every workspace (app, spec and storybook configs in web)"]
    imp["check-package-imports.mjs (domain, mcp-tools)"]
    date["check-no-direct-date.mjs (domain)"]
    tok["check-design-tokens.mjs + expect-failure.mjs (web)"]
    docs["check-docs.mjs (documentation structure)"]
  end
  subgraph real["Run deliberately"]
    acc["acceptance scripts: second host on a temp file"]
    sb["Storybook: TaskRow, ProjectSectionFrame, canvas, history controls, creation recovery, recovery notice, navigation, pages, shortcuts, archive"]
    e2e["Playwright: web, task interaction, project creation history, section edit/removal Undo, MCP, todos, archive, reflections — own servers, own data file"]
    use["§77: use it in the real app; notes.json"]
  end
```

## The e2e suite

```mermaid
sequenceDiagram
  participant PW as Playwright
  participant W as ng serve ([::1]:4200)
  participant H as host (127.0.0.1:4310, e2e-data.json)
  participant S as seed.ts
  PW->>W: webServer[0]: pnpm --filter web start (reuseExistingServer: false)
  PW->>H: webServer[1]: pnpm --filter @cwm/prototype-host start, CWM_DATA_FILE absolute
  PW->>S: before each spec
  S->>H: POST /prototype/seed (127.0.0.1, not localhost)
  PW->>W: drive the journey
  PW->>H: (mcp.spec) real MCP client creates a task
  W-->>PW: the task appears with no reload, the feed names the agent
```

## The hosted e2e run

```mermaid
sequenceDiagram
  participant R as pnpm acceptance:hosted
  participant PW as Playwright (playwright.hosted.config.ts)
  participant I as fake AuthKit (localhost:4601)
  participant H as host, CWM_MODE=hosted (localhost:4312)
  R->>R: ng build --configuration production,hosted
  R->>R: hosted/prepare.ts deletes .prototype/e2e-hosted/
  PW->>I: webServer[0]: hosted/fake-issuer-server.ts
  PW->>H: webServer[1]: prototype-host start, issuer and WorkOS base URL pointed at I
  PW->>H: browser sign-in through I, owner and non-owner
  PW->>H: create a connection, copy /mcp/c/id, SDK client runs OAuth (CIMD, PKCE) through I
  H-->>PW: 39 tools, create_task appears live, revoke gives 401, a gone session goes to sign-in
```

There is no `ng serve`: the hosted host serves the built app, as in production. The origin is
`http://localhost`, which Chromium treats as secure.

## Inventory

| Part | Path | Role |
|---|---|---|
| Package suites | `packages/*/src/*.test.ts`, `apps/prototype-host/**/*.test.ts` | vitest, in-process |
| Root tooling suite | `scripts/roadmap.test.mjs`, `scripts/check-docs.test.mjs` | node:test, roadmap Outcome and built Compodoc anchor validation |
| Blur spike | `apps/e2e/ux/spike/blur-spike.mjs`, `variants.css` | Opt-in Slice 71 measurement, injected V0–V4, isolated static build and host, raw traces and paired captures outside every test command |
| Test support | `packages/domain/test/test-support.ts`, `packages/mcp-tools/test/harness.ts` | Store, clock, actor builders; persist counting; foreign-workspace injection |
| MCP transport fault child | `apps/prototype-host/mcp/test/fault-stdio.ts` | `startStdio` composition for one-shot persist failure and post-commit/pre-reply child exit; driven by the SDK stdio client in `stdio.test.ts` |
| Data-file ownership | `packages/repositories/src/data-file-ownership.test.ts`, `apps/prototype-host/data-file-ownership.test.ts`, `apps/prototype-host/test/owner-child.ts`, `packages/prototype-data/src/seed-cli.test.ts` | Slice 54: the owner-record primitive with injected liveness and filesystem errors, then real host, stdio, owner-child and CLI processes on temp files |
| MCP stdio clock child | `apps/prototype-host/mcp/test/clock-stdio.ts` | `startStdio` composition with one clock advanced from the exact receipt expiry; SDK client proves expiry, retained Archive, Activity and same-file restarts |
| Web specs and stories | `apps/web/src/**/*.spec.ts`, `*.stories.ts`; `apps/web/src/test-setup.ts` (empty storage before every test) | `ng test` (vitest under `@angular/build:unit-test`, non-isolated); Storybook |
| Fakes | `apps/web/src/app/core/gateway/testing/`, `core/live/testing/`, `prototype/control/testing/` | What every web spec injects |
| Import lint | `scripts/check-package-imports.mjs` | AST allowlist; `--allow`, `--label`, `--root` |
| Date lint | `packages/domain/scripts/check-no-direct-date.mjs` | §45; `time-lint.test.ts` proves it |
| Token lint | `apps/web/scripts/check-design-tokens.mjs`, `expect-failure.mjs` | §21; the self-test pins each fixture |
| Docs check | `scripts/check-docs.mjs`, `scripts/roadmap.mjs check` | The documentation protocol's rules |
| Slice 85.5 rig and motion harness | `apps/e2e/ux/slice85-5.config.ts`; `apps/e2e/ux/motion.ts` with `motion.check.ts` under `ux/motion.config.ts`; `apps/e2e/ux/spike/canvas-motion-spike.mjs` | The container layout pass's captures on 4267/4371; the K1–K6 motion readings (box diff, frame timing, animation census, settled state, token durations) and their self-check on a page of their own; step 0's View Transition and FLIP spike |
| Slice 85.4 rig | `apps/e2e/ux/slice85-4.config.ts`, `apps/e2e/ux/comb-verification.ts` (`task-remove-feedback`), `build-sheet.mjs --profile 85.4` | The close-out fixes' Gate 2 sheet on 4266/4368: the after matrix, its 320 run and the task-removal toast at 375 and 320, against `CX`'s capture |
| Slice 85.3 rig | `apps/e2e/ux/slice85-3.config.ts`, `apps/e2e/ux/comb-verification.ts` (`choose-pages-open` in place of `edit-project-menu-open`) | The targeted close-out's recapture at one commit (`CX`), on 4265/4365: the matrix, its 320 run, the core tasks and the ten runtime surfaces |
| Slice 85 rig | `apps/e2e/ux/slice85.config.ts`, `apps/e2e/ux/comb-verification.ts` (the `agents` group) | The second comb's recapture at one commit, on 4262/4362: the matrix, its 320 run, the core tasks and the ten runtime surfaces |
| Slice 82 rig | `apps/e2e/ux/slice82.config.ts`, `apps/e2e/ux/comb-verification.ts` | The comb's recapture at one commit: the whole matrix, the core tasks and the runtime surfaces (`SURFACES`), selected by `UX_COMB` |
| Slice 81 rig | `apps/e2e/ux/slice81.config.ts`, `apps/e2e/ux/navigation-tree-verification.ts` | The navigation tree's before/after matrix, runtime contexts and core-task counts, gated by `build-sheet.mjs --profile 81`; the tasks' before/after locators (`navLocators`) |
| Slice 80 rig and journeys | `apps/e2e/ux/slice80.config.ts`, `apps/e2e/ux/cascading-archive-verification.ts`, `apps/e2e/cascading-archive.spec.ts` | The group archive's capture contexts, gated by `build-sheet.mjs --profile 80`, and its browser journeys |
| Acceptance | `apps/prototype-host/scripts/{acceptance,agent-acceptance,mcp-acceptance,live-acceptance}.mjs` | Slices 5, 13, 15, 16; `mcp-acceptance` also carries Slice 80's group archive (refused, named, Undo, Redo, restore) on both transports, Slice 33's recovery, foreign-actor, grant-removal and revocation checks on both transports, Slice 37's `restore_section` and shortcut-tool envelopes and chains, Slice 38's `set_project_page_enabled` journey — receipt and `null` envelopes, exact ids, `projects.write` alone, another connection's not-found and a revoked connection's page receipt — Slice 39's project-update block on both transports, and Slice 45's task add → complete → rename → Delete chain with exact fields and cascade markers, reflection add/archive/restore, layout and progress Undo/Redo, and (Streamable HTTP, whose host has a simulated clock) Archive Restore after a removal's history expired; Slice 53's SDK `stdio.test.ts` adds the same expiry and durable recovery evidence for stdio; Slice 65 adds a Work-canvas shortcut on a created workstream to both scripts and, in `mcp-acceptance`, a forward cross-root move refused for splitting a placement; Slice 67 adds exact Markdown source read-back from SDK and disk after update/Undo and descendant task reopen with owner history and exact timestamp Undo/Redo on both transports; Slice 68 removes a split placement by the id parsed from the described refusal and proves the same description on a refused Undo of the move, on both transports; Slice 69 checks the untitled-source receipt label and following history summary |
| Recovery acceptance (host) | `apps/prototype-host/recovery-undo-acceptance.test.ts`, `live-updates.test.ts`, `page-history-acceptance.test.ts` | Seeded nested-projects files prove actor-owned cursor, revision and action persistence across restart, and durable Archive after history expiry and pruning; Slice 66 removed the conversion cases and legacy fixtures; `live-updates.test.ts` adds commit-before-publish and the compound row Add fault matrix; `page-history-acceptance.test.ts` adds the optional-page commit boundary — recorder, action-update, cursor-update and persist failures in both directions, each asserting unchanged file bytes, history and zero frames — plus the applied/undone reopen at the current version. Slice 45 adds canonical Restore races — task, subtask, reflection, section and project Restore under an archived owner, parent or ancestor over HTTP and the MCP registry — a removal Redo refused by a new row, and recorder/persist faults through the MCP tool path, each with unchanged memory, disk bytes and zero frames. Part of `pnpm test` |
| Row history chains | `packages/domain/src/row-history.test.ts`, `packages/prototype-data/src/activity-identity.test.ts` | Task and reflection Undo/Redo chains, grants, compound containers and later-dependent refusals — since Slice 45 also task Delete over live and independently archived descendants, Undo of a task Restore, Undo Add absent from Archive, the task no-op and the reflection transition grant; since Slice 48 task edit, completion, reopen, move and reparent refusals under an archived current or target section, each with its exact conflict list and its recovery after a Restore; Slice 49 adds archived completion and reopen history, section/parent cascade deduplication, combined repair and field-order evidence; seed Activity identity capture |
| Slice 49 repair checks | `packages/domain/src/task-service.test.ts`, `operation-execution.test.ts`, `operation-history-service.test.ts`, `packages/mcp-tools/src/contract.test.ts` | Archived destination reparent refusal and `tasks.write` preservation; all eight conflict `nextStep` wordings, retirement and five-item cap; `history_conflict:` versus `history_retired:` guidance; MCP registry archived section/task refusal and recovery |
| E2E | `apps/e2e/playwright.config.ts`, `prepare-data.ts`, `seed.ts`, `web.spec.ts`, `task-interaction.spec.ts`, `canvas-editing.spec.ts`, `section-edit-undo.spec.ts`, `removal-undo.spec.ts`, `row-history.spec.ts`, `canvas-history.spec.ts`, `page-history.spec.ts`, `project-history.spec.ts`, `project-creation-history.spec.ts`, `history-controls.ts`, `mcp.spec.ts`, `todos.spec.ts`, `archive.spec.ts`, `archived-projects.spec.ts`, `reflections.spec.ts`, `phone-layout.spec.ts`, `primitives.spec.ts`, `lifts.spec.ts`, `task-lifts.spec.ts`, `navigation-tree.spec.ts` | §69's journeys; `pree2e` refreshes the scratch document; Slice 36 adds browser commit boundaries, shared row history, live projections and compound implicit-container Undo/Redo, Slice 37 adds placement, Restore and duplication history with two-tab reconciliation, Slice 38 adds the optional-page toggle, its Open archive boundary, route fallback and blocked creation inverse, Slice 39 adds header project history and cross-root reparent refresh on Todos and Archive, Slice 41 adds header Undo/Redo, Slice 42 adds creation Undo, same-id Redo, same-URL recovery and cross-owner not-found, Slice 43 adds one-step removal and task Delete on both task surfaces, Slice 44 adds workspace Settings recovery, parent-first Archive and narrow touch checks, and Slice 45's `project-history.spec.ts` closure journeys add header controls with Archive disabled, populated off Home, contained and tapped at 375 px in both themes beside another persona, the exact-field task chain on a moving Clock, and layout, progress and shortcut-move history with Archive recovery after expiry, and Slice 47 adds the stale root-Archive pause through a held quiet frame and keyboard Retry, and Settings recovery focus (remaining row, revealed child, Retry, moved focus) by keyboard and tap in both themes; Slice 57 adds committed Task List and Todos Delete recovery cues and owner/Archive routes; Slice 58 adds the phone navigation drawer, column re-collapse, stacked details drawer, overflow and resize evidence; Slice 65 adds a shortcut on Kitchen's Work canvas in `canvas-editing.spec.ts` — insertion, keyboard resize and reorder, collapse, header Undo/Redo in Kitchen's history, Open source and removal; Slice 67 adds the literal six-type picker and both-theme Markdown touch editing at 375 px plus span-4 Grid code scrolling and containment; Slice 81's `navigation-tree.spec.ts` holds the one tree's current marker and interaction styles, then journeys J1–J12 (one current item named by the `h1` and the title, one tree with no project column, Skip to content, the breadcrumb, Add workstream opening the new workstream with Undo to its parent, page settings from the pencil and More, the phone drawer's dismissals, archived places, keyboard order, depth, width at 1024 and document titles); Slice 58's column re-collapse checks went with the column |
| Hosted suites | `apps/prototype-host/hosted-host.test.ts`, `config.test.ts`, `auth/authkit.test.ts`, `mcp/stdio.test.ts` (hosted refusal), `test/fake-issuer.ts`; `apps/web/src/app/app.hosted.spec.ts`, `hosted/*.spec.ts`, `features/settings/agents/agent-client-settings.spec.ts` | Slice 87: hosted config, sign-in, session-only identity, CSRF, static serving, per-connection OAuth and discovery, the private stream, the hosted web adapters and the `oauth` dialog; offline, inside `pnpm test` |
| Hosted e2e | `apps/e2e/playwright.hosted.config.ts`, `apps/e2e/hosted/{hosted.spec,fake-issuer-server,ports,prepare}.ts` | `pnpm acceptance:hosted`; ignored by `playwright.config.ts` |
| Milestone walkthrough | `docs/guides/first-milestone-walkthrough.md` | The manual click-path for every §81 bullet |

## Visual audit evidence

apps/e2e/ux-capture.config.ts reuses the e2e servers on isolated ports. ux/matrix.ts names selected cells, ux/capture.ts collects screenshots/axe/ARIA/console/layout evidence, ux/evidence.mjs preserves partial failures, and ux/tasks.ts records scripted task costs. The axe Playwright adapter is a development-only dependency of the e2e package. ux/walk/ is the disposable interactive audit rig used for Phase 1: per-auditor isolated hosts, a persistent headless page driven over HTTP, and the orchestrator's reproduction scripts.
`ux/layout.mjs` collects keyed plane-container boxes; its node:test fixture proves repeated frames retain distinct indices.

Slice 71 adds `ux/depth-verification.ts` for live fallback/focus/Lab/device evidence and `docs/roadmap/70-ui-ux/tooling/build-sheet.mjs` for paired captures, strict box comparisons and contrast reporting. Eighteen Node regressions in `build-sheet.test.mjs` protect slice 72's `--profile 72` (geometry movement reported, not gated, while corrupt geometry and a changed set of planes still fail; the control census, axe names, 375 overflow of the document and of product scroll regions, and the listed exceptions gated; forced-colours pairs read from `primitives-verification.json` by surface and theme) and, under the default `--profile 71`, evidence completeness, the narrow Lab exceptions (including the single uniform shift of the original Lab knobs), and the contrast backing model: panes and sheets are measured over the ground and its art glows, lifts also over busy content, and missing art tokens fail the sheet. An optional fourth argument takes the verification run from a later commit. The verification run asserts `data-theme` and the focus-ring colour at every capture, because CDP media resets can otherwise repaint a labelled theme. Slice 72 adds the testable control census (`collectControls` in `ux/layout.mjs`, two `harness.test.mjs` cases), axe `target-size`, and `ux/primitives-verification.ts` for forced-colours captures.

Slice 73 adds native browser suites lifts.spec.ts and task-lifts.spec.ts plus four
shared/lifts/lifts.stories.ts interaction stories. Unit suites pin route-focus policy, opener
fallbacks, one-lift ownership, draft commits and task selection while stubbing native methods.
The opt-in lifts-verification.ts collector records six lift kinds in both themes; slice73.config.ts
owns separate static/host ports and a scratch file. Profile 73 in build-sheet.mjs compares closed
geometry, validates roles/names and phone product overflow, requires complete lift/focus/fallback
evidence and checks T03/T04/T08 against baseline budgets. Open-lift and Lab movement is reported;
existing prototype scroll-region exceptions and reported-only contrast stay explicit.

Slice 75 adds `placement.spec.ts`, `ux/placement-verification.ts` and the isolated
`ux/slice75*.config.ts` rig; profile 75 gates its runtime facts and T03 and pairs the visual
acceptance rows against the baseline and pre-73 builds.

Slice 74 adds `feedback.spec.ts`, the five `shared/feedback/toast.stories.ts` browser stories,
`ux/feedback-verification.ts` and the isolated `ux/slice74*.config.ts` production rig.
`ux/feedback-visual-pairs.mjs` supplies reproducible supplemental baseline/after screenshots,
separate from measured runtime focus records.
Profile 74 gates closed-state geometry, overflow, feedback clearance/focus/blur/fallbacks and
T05/T09 task costs; its gallery maps twenty findings and lists required visual pairs.
Task List and Todos component regressions also hold an Undo response behind a returning live
row, proving that the acting toast survives and shows the transition result.
