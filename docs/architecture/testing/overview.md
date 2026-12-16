# Testing

Slice 45 closes Slice 34 with a ledger: every Undo/Redo and Archive coverage row has a named
domain assertion plus browser or MCP evidence. It adds canonical Restore races and MCP-path faults
at the host commit boundary, both-transport row, layout and race journeys, a stdio concurrency
case, and a 375 px containment check. Slice 44's exact-ID parent-first Archive and workspace
archived-project checks remain, with read grants separate from Restore grants.

Slice 58 adds `phone-layout.spec.ts`: the global drawer by tap, Enter and Space with a real focus
trap and `inert` workspace, route and create closing, the drawer's pencil lifts returning to Menu (Slice 81),
Task List Delete beside an open details drawer, no horizontal overflow on five pages in both
themes, and a non-mobile resize context for focus across the breakpoint.

Slice 52 adds SDK transport evidence on isolated JSON files: both clients observe atomic failed
commits for task creation and Undo, then recover a successful Undo whose response never arrived.
The stale-revision refusal and independent history read show that one committed transition remains
one transition across reconnection; HTTP also checks frame count and persisted state at delivery.

Slice 53 adds an SDK stdio expiry journey on one isolated `agent-heavy` file. A shared injected
clock advances beyond the removal receipt's 24-hour expiry; the refused Undo leaves settled bytes,
history and Activity unchanged. Archive retains the exact Markdown prose through restart, and
canonical Restore records once and remains readable after another reopen.

How the prototype is verified (§69): fast offline unit and contract suites in every
package, component specs and Storybook in the web app (including the missing-history-summary
Retry), four acceptance scripts that run a real host (including project-creation same-file restart
and expiry), a Playwright suite that starts both processes on its own data file (including project
creation Undo/Redo, same-URL recovery, expiry fallback and ancestor projection refresh), and the
lints that hold the architectural boundaries mechanically. `pnpm test` is offline and
browser-free by design; the browser-driven checks are separate commands, run
deliberately.

**Code:** `*.test.ts` in every package and the host; `*.spec.ts` and `*.stories.ts` in
`apps/web`; `apps/prototype-host/scripts/*.mjs`; `apps/e2e`; the lint scripts under
`scripts/`, `packages/domain/scripts/` and `apps/web/scripts/` ·
**Package:** `@cwm/e2e` for Playwright · **Depends on:** `vitest`, `@angular/build`'s
unit-test builder, `@playwright/test`, `@modelcontextprotocol/client`, `storybook`

## Responsibilities

- **Domain unit tests** (§69): every rule, over `InMemoryDataStore` and a frozen clock.
- **Contract tests** for schemas (accept/reject) and for every MCP tool (success under
  minimal grants, denial per grant, store assertion) with no socket.
- **Host tests**: routes, errors, auth, hub, SSE, MCP handler and stdio, all in-process; plus
  integrated recovery acceptance that composes seed builders, services and JSON
  store over temp files, and the compound row Add fault matrix.
- **Component tests** for stores and components with fake gateways; **Storybook** for
  the variant sets §4 names, with a theme toolbar.
- **Acceptance scripts** for four slices' *done when*, against a second host on a temp
  file.
- **End-to-end**: the web path, direct canvas editing, section and row Undo/Redo, MCP, and the
  todos, archive and reflections journeys, each seeding the host itself from a freshly prepared
  current-version (6) scratch document. Slice 43 covers one-gesture cascade removal, old-input rejection,
  independent task moves, and task Delete on Task List and Todos. Slice 57 checks the committed
  recovery cue, owner route and root Archive path after those Deletes.
- **Hosted mode** (Slice 87): `hosted-host.test.ts`, `config.test.ts` and `auth/authkit.test.ts`
  run the hosted host in-process against a fake AuthKit (`apps/prototype-host/test/fake-issuer.ts`),
  inside `pnpm test` and offline. `pnpm acceptance:hosted` builds the hosted web app and runs
  `apps/e2e/playwright.hosted.config.ts` against the hosted host and that fake issuer. `pnpm e2e`
  collects no hosted spec.
- **Root tooling tests**: roadmap Outcome and built Compodoc anchor guards, using Node's built-in test runner.
- **Lints**: package imports, no direct `Date`, design tokens, and the documentation
  structure.

## Not responsible for

- Design evaluation: passing tests are not evidence that a design feels right; §77's
  step — load a seed, use the feature, write the friction down — is a separate
  obligation recorded in `.prototype/notes.json`.
- Exhaustive coverage of the disposable parts (§71).

## Read next

- [Why it exists and is shaped this way](why.md)
- [What it is made of](what.md)
- [How it works and how to change it](how.md)

Slice 70 adds an opt-in Playwright/axe capture harness in apps/e2e/ux, separate from ordinary tests. Its selected surface matrix and explicitly uncaptured states support the UI/UX audit; generated evidence stays git-ignored. See [operation](how.md#opt-in-ui-evidence-slice-70).

Slice 71 adds an isolated blur measurement in `apps/e2e/ux/spike`, also outside ordinary
tests. It compares injected glass variants on realistic seeds before the user chooses a
product blur rule.

Slice 73 adds the native-lift keyboard and touch journeys in `lifts.spec.ts`, plus an opt-in
`UX_LIFTS=1` evidence collector for focus, blur layers, solid fallbacks and reported muted-text
contrast. The before/after sheet's profile 73 gates closed-state geometry and open-lift semantics;
open-lift and Design Lab geometry changes are reported. Native top-layer behaviour is proved in
real browsers; component specs stub the native methods and test the component rules.

Slice 75 adds `placement.spec.ts` for pending rows, failures on their objects, reveal after create
and the held canvas; `ux/placement-verification.ts` measures them for profile 75's sheet.

Slice 74 adds `feedback.spec.ts` for receipt Undo, confirmation focus, timer and suppression,
and Archive visits without writes. `ux/feedback-verification.ts` records clearance, blur,
fallbacks and focus in both themes at desktop and touch sizes. Profile 74 pairs the matrix,
maps the twenty findings, and audits the required feedback pictures separately from its gates.
