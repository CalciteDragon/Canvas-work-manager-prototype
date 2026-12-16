# How the web app works

The top-right gear opens `/settings`, where Appearance offers Dark, Light and Match device.
Both Settings and the top-bar profile link open `/settings/account`. That read-only route
uses the same identity provider as the shell, including in the hosted build.

Settings routes `/settings/archived-projects` to `ArchivedProjectsPage` outside project
navigation. Its store reads `projects.archived()` via the gateway, keeps each row's status
(`statusFor`, Active until chosen otherwise, Slice 79; each row renders `RestoreStatusChoice`), reports the existing project write to history and refreshes after success or refusal. Its
`error()` holds Archive's four failure states in Archive's precedence (Slice 78), said of "this
list": a committed restore whose refresh failed ("Restored “X”, but this list couldn’t refresh.",
Retry refresh), a refused restore ("Couldn’t restore “X”. The list may have changed.", or the
reach sentence for `unreachable`), a stale list ("This list may be out of date.", polite) and a
load failure, each one `FailureMessage` (`data-archived-error`) whose read-only Try again stays
busy on `retryPending()`. Restore stays paused under all four until a read succeeds; the quiet
re-read before a refusal ends in the refusal, and Try again hands a refusal over to its read.
Project frames and reconnects refresh the workspace list. Committed Restore opens one toast
naming the project and resulting status, "Restored X as S.", with Go to it and Undo: the page provides
`ProjectHistoryStore` as `RECEIPT_UNDO` and loads the restored project's history before it shows the
toast, since a load starts a new generation (Slice 82.3); the workstream count opens from View details. Focus
moves to its first action only when the removed Restore control or body still owns focus;
dismissal falls back to the restore choice (its status) of the row now at the restored row's
place, or the heading. While a restore runs its row's Restore reads "Restoring…", is
`aria-disabled` and keeps focus; the other rows are disabled. Failed Restore, Try again and Retry
refresh retain the existing bounded list-focus recovery, and a person who moved focus elsewhere keeps it. A later
failed read keeps the committed-unrefreshed state so the committed write stays acknowledged.

## Runtime flow

1. `pnpm dev:web` runs `ng serve` (`@angular/build:dev-server`) on `:4200`.
   `main.ts` bootstraps `App` with `appConfig`, which provides the router with
   component-input binding and the four adapters behind their tokens. The hosted build
   (`ng build --configuration production,hosted`) bootstraps `HostedApp` with
   `hostedAppConfig` from `main.hosted.ts` instead. It provides three adapters (no
   `PROTOTYPE_CONTROL`), `PROTOTYPE_API_BASE_URL = ''`, and `hostedRoutes`.
2. `App` renders `AppShell` and mounts `DevPanel` once, so Ctrl/Cmd+Shift+D works on
   every route; its controls are deferred until the modal opens. `AppShell` owns `ShellStore`, which loads the project tree through the
   gateway and renders `Sidebar` and `TopBar` as presentational children.
3. `PrototypeIdentityProvider` reads `GET /api/me`; an app initializer constructs
   `ThemeService`, which applies the device or saved browser theme as `data-theme` on `<html>`;
   `PrototypeLiveUpdates` opens the `EventSource`
   scoped to the persona. Hosted, `HostedIdentityProvider` and `HostedLiveUpdates` do the same
   on the same origin with the session cookie, and send the browser to `/auth/sign-in` on a 401
   ([core / how](core/how.md)).
4. A route activates a page component, which provides its store; the store reads through
   `WORK_MANAGER_GATEWAY` and subscribes to `LIVE_UPDATES`. Writes paint optimistically
   where §63 asks, guarded by an in-flight counter so a live frame cannot overwrite them. Task
   and reflection stores receive strict `{ task|reflection, operation }` write envelopes and
   unwrap the row they render.
5. A frame arrives; each store routes on `type`, `projectId` and `rootProjectId` and
   re-reads quietly. Compound task/reflection Add transitions also refresh section existence on
   open project surfaces. A `prototype.reloaded` frame reloads the tab.

Markdown rendering escapes HTML, disables images and retains markdown-it unsafe-link
validation; Angular sanitizes the `innerHTML` binding again. Headings nest under the section
title, links get safe new-tab attributes, and table alignment uses classes.
`ViewEncapsulation.None` reaches inserted markup with every style scoped beneath
`.markdown-renderer`, using design tokens including `--font-mono`. The parser loads lazily.

Shared feedback uses `Toast` and root `ToastSlot`. A second claim closes the first; navigation
closes feedback, and modal suppression hides it without dropping it. Status toasts dismiss after
eight unattended seconds; hover, focus, suppression and an open details view pause and restart
that timer. Alerts and pending Undo never time out. `ReceiptToast` in core composes this presentational layer with the
workspace's inert-default receipt port. The toast docks in the content track with a matching
reserve and becomes solid whenever another lift is open. Its height cap,
`--toast-max-block-size`, is 12rem, and 16rem on touch, where the 44 px actions would otherwise
clip the message; the shell's clearance follows the token.
**A toast says one short `message`**
([decision](../../decisions/2026-11-toasts-say-it-short-with-view-details.md), Slice 79 Q9). Its
longer `reason` (the full sentence), `lines` (one per repair) and `detail` (a failure's raw
reason) never render inside it: with any of them the toast adds **View details**
(`[data-toast-details-open]`, `aria-haspopup="dialog"`) before Dismiss, which opens a modal
`dialog.lift--dialog[data-toast-details]` beside the popover, labelled by the message as its
heading, with one Close. Focus goes to Close and comes back to View details; Escape closes the view
only (stopped there, so neither the toast nor a document handler sees it); a toast that closes,
is suppressed or loses its reason closes its view. The live regions announce the message, the
reason and the lines; the `detail` is never announced. Every toast host binds `reason`, `lines`
and (the canvas) `detail` from its `ReceiptUndoResult`. A long `message` itself (a status naming
a long user title) still shrinks and scrolls inside the cap, slice 74's rule.
**Where the toast sits (Slice 85.1 C4).** At 48rem and up the anchored toast sits at the track's bottom-end
corner, `right: calc(anchor(right) + var(--space-4))`, at most `--layout-drawer-width` wide, so it covers no
mid-canvas control. Below 48rem `Toast.narrow` (from `matchMedia`, false in jsdom) draws one row, wrapping as below,
`.lift--toast-narrow`: `.toast__body` holds the `.toast__message` and, when there are details, View details as
a link-styled button inside it; then the owner's actions (Undo) and an icon Dismiss (`aria-label="Dismiss"`).
**The narrow toast wraps (Slice 85.4 RT, CO85-001).** The narrow row is `flex-wrap: wrap`, and `.toast__body`'s
flex basis is `--toast-message-min-inline-size` (7rem, `styles/_tokens.scss`): actions that would leave the body
narrower than that (Undo, Open archive and Dismiss at 320 and 375) go to a second row, at the end
(`margin-inline-start: auto`), and Undo with Dismiss keep one row. The body's `overflow-wrap: anywhere` then breaks
only a string wider than the toast; on their own row the body's block size is capped above the actions
(`--toast-max-block-size` less the hit target, the gap and the padding) and scrolls, so the actions stay inside the
toast. While the message overflows (at any width), `Toast.bodyScrolls` makes it a tab stop (`tabindex="0"`), measured
after each render and on a `ResizeObserver`, so its scroll area is in a keyboard's reach (Slice 85.4 step 6, axe
`scrollable-region-focusable`); a message that fits is no tab stop. Covered by `apps/e2e/close-out-fixes.spec.ts` JT and `comb-fixes-85.spec.ts` JC4.

Failures are a `Failure { sentence, reason }` from `readFailure(error, subject)`,
`headedReadFailure(error)` (for a read whose heading already says "Couldn’t load …") or
`writeFailure(error, sentence, options)` in `shared/feedback/failure.ts`, which reads `code` and `message`
structurally and imports nothing from `core/`. A write's sentence is "Couldn’t &lt;verb&gt; “X”." and `writeFailure`
finishes it: "Try again." for a transient failure (none with `retry: 'button'` or `'none'`), or, for the five refusal
codes (`conflict` is transient), why in product words and that trying again won't change it, with `refused: true`,
which hides the retry beside it (Slice 85.2 R21). `subject` opens the `not_found` clause ("The Kitchen workstream is no longer there, …"; without it, "It’s no longer there, …"). A caller that re-reads the rule a `rule_violation` broke passes it
as `rule` (`refused-add.ts`: an archived holder, a page turned off). `FailureMessage` renders one: a region weight in
place of a body, page or widget, or an inline weight on a row or field; the host carries the
caller's `data-*-error` hook, `sentenceId` names the only element a control should describe itself
by, and the reason sits beside it in a native `<details>`. Slice 78 is moving every store to it;
until a store has moved, its own message still ends with the host's reason.

A successful Try again removes the message and its button. If the button held focus, focus moves
to the nearest `data-recovery-focus` element before the message in the same landmark (`main`,
`nav` or a dialog), else to the first one that landmark shows after recovery (also when every one before it has gone). That is a region's
heading (with `tabindex="-1"`) or, in the sidebar, the Projects button. A recovering region marks
its heading; a page with its own hand-off (Settings › Archived projects) marks none, and its
hand-off runs first. Focus someone moved elsewhere during the read stays there
([decision](../../decisions/2026-11-focus-after-try-again-goes-to-the-heading.md)).

An inline write failure whose sentence is off screen can be pinned to its scroll port's edge.
`PinnedFailureDirective` (`[appPinnedFailure]`, on the row or frame that owns the failure, with
`pinnedFailureSubject` and `pinnedFailureSentence`, the sentence's id) registers each failure
occurrence with the root `PinnedFailures` registry and watches the sentence with an
`IntersectionObserver` rooted at the nearest scrolling ancestor, shrunk by the measured clearance.
`PinnedFailureSlot`, which the app shell renders inside `.workspace`, draws one copy per edge —
the most recent, "and N more" — clear of a stuck `[data-pin-clearance]` control and an open
toast, and centred on the toast's content track. Pressing a copy is the only thing that scrolls:
it brings the sentence (and the control about to take focus, when both fit) into the clear port
and focuses the control whose `aria-describedby` names it (the sentence itself when that control
is disabled). Close dismisses that occurrence only; a replacement failure re-arms. The trap: the
sentence id must be unique and inside the host, and the clearance hook is opt-in, so a sticky
control without it is not measured. What registers: `TaskRow` (canvas Task List rows), Todos rows,
the section and shortcut frames' collapse failures, and the Task List section's drag-receive
banner (on `.task-list-section`, subject the list's name). Read banners, page-level failures and
restore rows do not. The Task List's sticky quick-add carries `data-pin-clearance`.

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `App` | component | Composition root of the view | [API](../../api/components/App.html) |
| `appConfig` | const | The local composition root, one of the two files naming concrete adapters | [API](../../api/miscellaneous/variables.html#appConfig) |
| `hostedAppConfig` | const | The hosted composition root (Slice 87) | [API](../../api/miscellaneous/variables.html#hostedAppConfig) |
| `HostedApp` | component | The hosted bootstrap: `AppShell` without the dev panel | [API](../../api/components/HostedApp.html) |
| `hostedRoutes` | const | `routes` without `prototype/*` | [API](../../api/miscellaneous/variables.html#hostedRoutes) |
| `routes` | const | §68's map | [API](../../api/miscellaneous/variables.html#routes) |
| `AppShell` | component | §23's layout; owns `ShellStore` | [API](../../api/components/AppShell.html) |
| `WorkManagerGateway` | interface | The one dependency every store has | [API](../../api/interfaces/WorkManagerGateway.html) |
| `ArchivedProjectsPage` | component | Settings recovery route | [API](../../api/components/ArchivedProjectsPage.html) |
| `ArchivedProjectsStore` | injectable | Workspace-scoped recovery state, retry and live refresh | [API](../../api/injectables/ArchivedProjectsStore.html) |
| `SECTION_REGISTRY`, `DASHBOARD_WIDGET_REGISTRY`, `PROJECT_PAGE_REGISTRY` | consts | The three open-ended lists | [API](../../api/miscellaneous/variables.html#SECTION_REGISTRY) |
| `MarkdownRenderer`, `renderMarkdown` | component / function | Safe source presentation | [API](../../api/components/MarkdownRenderer.html) |
| `Icon` | component | Shared decorative SVG marks (`shared/components/icon`) | [API](../../api/components/Icon.html) |
| `Breadcrumb` | component | The path to a place, and its inline variant in a sentence (`shared/components/breadcrumb`) | [API](../../api/components/Breadcrumb.html) |

| `Toast` | component | Presentational feedback, live regions and timer | [API](../../api/components/Toast.html) |
| `FailureMessage` | component | One failure form: sentence, optional recovery, reason under Details | [API](../../api/components/FailureMessage.html) |
| `RestoreStatusChoice` | component | The one restore control: "Restore as" over the restore statuses, Active preselected, `aria-disabled` and "Restoring…" while pending (`shared/projects`); Archive's workstream rows and Settings render it | [API](../../api/components/RestoreStatusChoice.html) |
| `Failure`, `readFailure`, `headedReadFailure`, `writeFailure` | interface / functions | The one error-to-sentence translation | [API](../../api/interfaces/Failure.html) |
| `calendarDate`, `instant`, `dateRange` | functions | Every displayed date and instant in words, composed from UTC parts (`shared/dates/date-words.ts`, Slice 84); templates use the pipes in `date-words.pipe.ts`, and each Timeline end is its own `<time datetime>` | [API](../../api/miscellaneous/variables.html#calendarDate) |
| `DateField`, `parseDayFirst` | component / function | The one date control, a day-first text field with a calendar button, and what its text means (`shared/controls/date-field.ts`, Slice 85.2 R22) | [API](../../api/components/DateField.html) |
| `projectStatusLabel` | function | A project status's one display casing (`shared/projects/project-status-label.ts`, Slice 82.3) | [API](../../api/miscellaneous/functions.html#projectStatusLabel) |
| `taskOwnerLink`, `OwnerLink` | const / interface | The one link to a task's owner, naming the task (`shared/projects/task-link.ts`, Slice 82.1) | [API](../../api/miscellaneous/variables.html#taskOwnerLink) |
| `ToastSlot` | injectable | One visible toast, navigation dismissal and modal suppression | [API](../../api/injectables/ToastSlot.html) |
| `PinnedFailures` | injectable | Registry of off-screen write failures: most recent per edge, occurrence dismissal, clearance | [API](../../api/injectables/PinnedFailures.html) |
| `PinnedFailureDirective` | directive | Registers a reference's failure and watches its sentence in the scroll port | [API](../../api/directives/PinnedFailureDirective.html) |
| `PinnedFailureSlot` | component | Draws the pinned copies at the port's clear edges; press reveals, close dismisses | [API](../../api/components/PinnedFailureSlot.html) |

Each subsystem's `how.md` lists its own.

## Dependencies

**Depends on**

- `markdown-it` 15, imported only by the lazy shared renderer.

- [contracts](../contracts/overview.md) — every type the gateway returns and every input
  a form builds; `zod` for the `GatewayError.details` parse.
- [prototype-host](../prototype-host/overview.md) — over HTTP only, at
  `PROTOTYPE_API_BASE_URL` (`http://127.0.0.1:4310`); never an import.
- `@angular/core`, `common`, `forms`, `router`, `platform-browser`; `@angular/cdk`
  (drag-drop, overlay); `rxjs` for the router only.

**Depended on by**

- [testing](../testing/overview.md) — Storybook renders its components; Playwright
  drives it.

## Invariants and lints

- **No component names a transport.** `fetch`, URLs and status codes exist in
  `core/gateway/prototype-work-manager-gateway.ts`, `core/identity/prototype-identity-provider.ts`,
  `core/live/prototype-live-updates.ts` and `prototype/control/prototype-http-control.ts`,
  and in the hosted build `hosted/hosted-identity-provider.ts`, `hosted/hosted-live-updates.ts`
  and `hosted/sign-in.ts`, only. A reviewer's boundary pass checks this.
- **Two composition roots, no mode branch.** `app.config.ts` and `app.config.hosted.ts` are the
  only files that name concrete adapters. `core/` reads no mode. `app.hosted.spec.ts` asserts the
  hosted root provides the hosted identity and live updates, no `PROTOTYPE_CONTROL`, and no
  `DevPanel`.
- **`core/` does not import `prototype/`.** The dev panel attaches at `App`.
- **No literal colours, spacing or radii in component styles** (§21) —
  `scripts/check-design-tokens.mjs` in `pnpm --filter web lint`, with
  `expect-failure.mjs` proving the lint catches its fixtures. In a `.ts` file, `styles:` is read
  as CSS and every other string as markup, so a story decorator is checked like a template; a
  `${…}` inside a `style` attribute or a `<style>` block must name a module-scope string `const`
  that no parameter or inner variable shadows, or it fails as `unresolved-style`.
- **One flag service** (§47) — `PrototypeSettings`; there is no `if (prototypeMode)`.
- **Registries are pinned** — `registry.spec.ts` in sections, widgets and pages fails on
  an unlisted or reordered entry.
- **Optimistic writes are guarded** — a store increments `pendingWrites` around a write
  and defers live re-reads behind it.
- **`LIVE_UPDATES` is provided** — `app.spec.ts` asserts the token is not on its inert
  default, because forgetting it leaves a silently dead app.

## Commands

```bash
pnpm dev:web                      # ng serve on :4200
pnpm --filter web test            # ng test --no-watch (vitest under @angular/build)
pnpm --filter web lint            # tsc on app, spec and storybook configs; the token lint and its self-test
pnpm build                        # ng build with the 850 kB warning / 1100 kB error budgets
pnpm --filter web exec ng build --configuration production,hosted   # the hosted build, served by the hosted host
pnpm storybook                    # :6006
pnpm storybook:build              # apps/web/storybook-static (git-ignored)
```

## Changing it

- **A new section type:** a folder under `features/projects/sections/`, a component
  implementing `SectionContentComponent`, one line in `SECTION_REGISTRY`; if it owns rows,
  `SECTION_OWNERSHIP` in contracts. See [projects](projects/how.md).
- **A new widget:** a folder under `features/dashboard/widgets/`, one line in
  `DASHBOARD_WIDGET_REGISTRY`, `queryFrom` if it needs a query. See
  [dashboard](dashboard/how.md).
- **A new gateway method:** the interface in `work-manager-gateway.ts`, the adapter, the
  fake in `core/gateway/testing`, and the host route — in that order, each with its test.
- **The trap:** an inline arrow in a template passed as a callback input to a component
  mounted through `NgComponentOutlet`. `setInput` runs every change-detection pass and
  only `Object.is` stops a re-render; in a zoneless app a fresh arrow each pass is a
  self-feeding loop. Pass class-property arrows, build input records in `computed()`.


**Controls (slice 72).** A control takes its look from a class in `_controls.scss`; the component's SCSS keeps only layout (grid placement, gaps, inline size, margins). Emulated encapsulation makes a component's `button {…}` (0,1,1) and `.x {…}` (0,2,0) beat a global `.button` (0,1,0), so adopting a primitive means **deleting** the component's control paint, never overriding it. Each control class sets `--control-fill`, `--control-edge`, `--control-ink` and their hover/pressed partners; `_control-states.scss` holds the hover, pressed, field-hover and focus-ring mixins that the real states and the Design Lab's forced specimens both include, so a specimen cannot drift. Every interactive primitive is at least `--size-target-min` and grows to `--size-hit-target` under the app's touch query; heights follow the density knob, targets never do. Forced colours returns checkbox, radio and select to `appearance: auto`. Selected (a pressed, checked or open-row control, and the selected Task List row) is one look, `--control-selected-ring` over `--control-selected-fill`, drawn in `--control-selected-edge` (the text colour, never the accent, so it never reads as focus; Slice 82.2). Under forced colours those controls paint `SelectedItem`, a selected row draws a `Highlight` outline, and overdue rows draw their start edge `double` (Slice 82.2; high priority lost its edge in Slice 85.1 R7, so the rule is overdue only). An overdue row's "Overdue" word is `.object-row__overdue` in `--color-danger` on every surface (Task List, Todos, dashboard widgets). A title button that opens details is underlined at rest in the muted text colour and darkens on hover and focus (Slice 85.1 R18). A choice among a few options is a `.choice-group` (F2, Slice 85.2): a `role="group"` of `aria-pressed` `.button`s joined into one control (shared edges, outer corners only), the pressed one in the selected look with a leading `app-icon name="check"` its template draws; the Add a section dialog's Section/Shortcut pair and Progress's formulas use it.

Depth planes use only --plane-*-background/filter in container styles. `_tokens.scss` resolves solid fallbacks for reduced transparency, unsupported backdrop filters and forced colors, and caps reduced-motion durations at 80ms. `_breakpoints.scss` holds CSS-free Sass constants; the token lint checks the two TS queries against it and rejects literal z-index, weight, query lengths and non-endpoint opacity.

**Lifts (slice 73).** The global _lifts.scss is imported after controls and supplies the
shared lift/menu classes. Owners use native auto popovers for menus/settings, a manual popover
for desktop task details and modal dialogs for phone details and project edits. Shared
[LiftFocus](../../api/classes/LiftFocus.html) remembers the real opener, preserves focus
moved outside and chooses a named fallback if the opener vanished;
[LiftStack](../../api/injectables/LiftStack.html) coordinates the single transient slot.
[menuKeys](../../api/miscellaneous/functions.html#menuKeys) supplies menu keyboard movement.
Creation dialogs keep their existing CDK traps and join the same stack. Native focus, light
dismissal and inertness require browser checks; unit specs stub native methods.
[RouteFocus](../../api/injectables/RouteFocus.html), started from the composition root,
recovers body focus after eligible navigation without overriding a connected control.
Lift paint and enter/leave motion use tokens; reduced motion crossfades. CSS anchor positioning
has fixed placement fallback. **Trap:** each popover names its opener with `anchor-name` and
`position-anchor` (More in `project-header.scss`); `PageSettingsPopover`, opened by script with
`showPopover({ source })`, sets inline `position-anchor: auto` to anchor to that source instead;
Chromium does not resolve the invoker's implicit anchor, and an unresolved popover lands at the
viewport's top-left. A popover too wide for either side of its opener falls back to the
`--lift-gutter` position, below or above it. `lifts.spec.ts` pins both openers. The shell reserves desktop drawer width outside the lift. *Slice 82.2:* `.lift__actions` is every dialog's footer (flex, wrapping, end-aligned, `--space-3` gap): Cancel first, the committing action last, `.lift__actions-start` for a Back that keeps the start edge ([decision](../../decisions/2026-11-dialog-actions-end-with-the-commit.md)). *Slice 85.1:* [wrapTab](../../api/miscellaneous/functions.html#wrapTab) and [tabStops](../../api/miscellaneous/functions.html#tabStops) (`shared/lifts/focus-wrap.ts`) are the one Tab rule for the create dialogs, which are not native modals: a `summary` is a stop, closed `details` content is not, the browser moves focus between stops, and from anywhere else inside the surface the helper moves it by document position. [guardLightDismiss](../../api/miscellaneous/functions.html#guardLightDismiss) (`dismiss-guard.ts`) swallows the one click of a press that light-dismissed More, Pages or a touch Section menu (the tree's pencil menu until Slice 85.2); a press on any `[popovertarget]` opener or inside `[data-light-dismiss-passes]` (the header's Undo and Redo, the dev panel) is not swallowed; an armed guard outlives its lift; a keyboard activation's click (`detail` 0) goes through and the guard stays armed (Slice 85.2 K1). The scrim is `dialog.lift:modal::backdrop`, so the non-modal desktop drawer dims nothing. Below 48rem `.lift--gutter-narrow` (More) takes the gutter placement as its base with `position-area`, bounded by the larger room above or below its opener, and scrolls.
