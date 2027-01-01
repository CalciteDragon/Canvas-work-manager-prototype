<!-- plan id="101" status="active" summary="Use the existing root recovery dialog for every archive entry point and retire its page-wide renderer" -->
# Slice 101 - Calva chunk 2: single archive dialog

## Goal

All project Archive recovery happens in one native dialog without replacing the canvas or writing data merely to open it.

## Spec sections

§23 (shell and navigation), §26 (project workspace and history), §31 (archive/recovery), §68 (routing). Apply the owner's later backlog decision over the existing always-visitable page decision; preserve the domain's root-wide projection and write-free open.

## Build

- Keep the header's existing ProjectArchiveDialog and route the section-removal, task-removal and Todos toast callbacks to that same modal via an explicit header opener method (no second modal or separate recovery store). More, Details and root facts continue to use it.
- Remove Archive from the project page renderer registry and navigable pages. A legacy root /projects/:id/pages/archive URL replaces itself with the root canonical Home URL and opens the same modal after the correct root and header have loaded; closing the popup leaves Home and returning Back does not reopen the retired page. Retain the existing workstream URL fallback and explanatory notice. Do not hide or mutate any archived item or old page record.
- Anchor focus to the action pressed (with header fallback if it disappeared), close on navigation, preserve the underlying canvas and drafts, and preserve root read-only and write-pending guards. Archive restore origin/history links navigate canonically as before, closing the modal even when Angular reports ignored same-URL navigation. Never steal focus from the destination or a new user choice. A disappeared toast opener falls back to the header More button. For an archived root the modal directs the user to close it and restore the root from its banner, since the banner is inert while modal.
- Update affected route and UI expectations, the existing decision/spec and project architecture. No other Chunk 2 features here.

## Done when

In synthetic nested-projects seed, remove a content-bearing section or task, open archive from the toast, inspect and restore the item, close and verify the original page and retained focus/history. More, Details and facts use exactly one dialog; root-wide data and guards remain unchanged. Existing legacy root Archive URLs recover through the modal without rendering an archive-only page; unavailable/child URLs still land safely. Unit, lint/docs, and focused browser verification pass.

## Do not

- Schema or data migration; change domain/archive contracts, archive write or restore permissions, stored page preference, Settings > Archived projects, history semantics, MCP capabilities, deployment or main merge.
- Markdown autosave, formatting, emoji picker, other backlog work.

## Acceptance check

1. Root canvas: remove content-bearing section, assert one exact removal history step, click toast Open archive, assert same URL, title remains root, one native open dialog, restored row visible, no duplicate recovery reads/surfaces, Close/Escape return to opener or More fallback; verify restore writes the canonical operation and origin link closes popup on navigation.
2. Child canvas and Todos: remove task then open; same URL, root projection, no write on open, no draft loss. Archived child can open root recovery; archived root restores remain blocked.
3. More, Details and root facts open same dialog. Details draft survives; navigations close it. Legacy root Archive direct/bookmarked URL canonicalizes to Home and opens root modal, no history mutation. Child legacy URL fallback still points to root controls; missing/unauthorized project discloses no archive.
4. Test-first route resolution and shell behavior; adapt affected browser tests from page assumptions to dialog lifecycle rather than remove safety checks. Run pnpm lint, pnpm docs:check, pnpm test and targeted Playwright including desktop/phone. Compare marked evidence.

## File-level change list

| File | Change | Responsibility |
|---|---|---|
| apps/web/src/app/features/projects/project-header.ts and .html, .spec.ts | modify | Existing modal owns opener; public opener method for shell, fallback focus |
| apps/web/src/app/features/projects/project-workspace-shell.ts and .html, .spec.ts | modify | All callbacks route to modal, legacy root URL replacement and deferred opener, no writes; test focus and stale navigation |
| apps/web/src/app/features/projects/project-page-registry.ts and .spec.ts | modify | Remove Archive as navigable/renderable page; legacy root redirect with explicit modal intent |
| apps/web/src/app/features/projects/project-page-contract.ts | modify | Callback documentation |
| apps/web/src/app/features/projects/project-archive-dialog.ts and pages/archive-page.* | modify only if necessary | Reuse root-wide projection and restore, verify fallback/links/navigational close; no second projection |
| apps/e2e/*.spec.ts / hosted if needed | modify | Existing Archive recovery assertions remain but account for dialog and canonical URL; add normal toast entry point journeys |
| docs/architecture/web/projects/{overview,why,what,how}.md, spec, docs/decisions/2026-10-archive-is-always-visitable.md, decisions index, related core docs if stale | modify | Record popup-only decision, preserve append-only historical entries, correct behavior |
| docs/roadmap/active/101-calva-chunk-2-archive-dialog.md, progress.md | modify | Active plan; do not complete until review/merge |

## Test plan - tests first

| Test | Proves |
|---|---|
| project-page-registry.spec.ts: legacy root archive resolves to canonical Home with modal request | Optional enabled, disabled, absent page all recover, no page renderer |
| project-workspace-shell.spec.ts: all remove callbacks open one modal without navigating/writing | Root/child, route/store preserved; root-only read, focus fallback and navigation closes |
| project-header.spec.ts: programmatic opener uses same dialog and preserves supplied opener | More/details/facts unchanged, close returns focus, disappeared opener falls back to More, duplicate request ignored; restore and same-URL origin/history navigation close safely |
| project-workspace-shell.spec.ts: legacy root opening and competing navigation | Transient exact route + project request, consumed after correct Home render; cancel and competing navigation discard it, unavailable root reveals nothing |
| e2e: removal toast on root + child + Todos, legacy direct URL, desktop/phone | Real application popup preserves URL/history, resolves root scope, restoration succeeds and canonical links close modal |

## Boundaries touched

Project UI remains over existing gateway interfaces; no data shapes, domain or transport changes. Modal uses existing design tokens/native focus conventions. Legacy page metadata remains in contracts and persistence for compatibility, but no longer affects navigation/rendering.

## Explicit non-goals

- Complete all Chunk 2; change other backlog items.
- Migrate or delete legacy records.
- Production deploy or merge. This is a local stacked dev branch over the verified Chunk 1 head, pending owner's later main authorization.

## Open questions

- Default legacy root URL behavior is redirect to root Home and open dialog (rather than silently redirect without recovery). This preserves access to saved bookmarks without retaining the old page. Existing child route fallback remains explanatory.

## Revisions

- Round 1 (2026-12-31): reviewer identified same-URL NavigationSkipped, disappeared toast opener/fallback, inert archived-root guidance and stale legacy request risks. Added explicit tests and one-shot request, guarded navigation/focus, and modal-specific guidance.

- Round 2 (2026-12-31): no substantive planning blocker. Consume legacy request only after its own successful canonical NavigationEnd; retain exact receipt/header Undo tests by closing modal first or using its own receipt Undo. Broad browser suite required before release.

## Outcome

**Deliverables:** Toast, More, Details and root facts now open one recovery dialog on the original canvas. Legacy root Archive URLs replace themselves with canonical Home and open the dialog once; child legacy URLs retain their safe fallback. Recovery remains a root-wide read over the existing contracts, with write/restore guards unchanged. The former page-wide renderer is absent from the project page registry.

**Deliberate choices and review:** The existing header owns one modal and the actual opener, with fallback to More. Read-only archived-root guidance asks the user to close the dialog and recover from the banner or Settings. Review found a deferred-open race: a navigation before a cold dialog mounts could leave the header's pending opener alive. The new unit test failed before the fix; the header now cancels mounted and pending recovery on completed or ignored same-URL navigation. The archive bookmark request is consumed only after canonical navigation succeeds.

**Verification:** Complete browser-free `pnpm test` passed on the exact staged code in the isolated cloud checkout (4,441 Vitest tests; script tests 8 passed, 1 skipped); `pnpm lint` and docs check passed (415 documents, 19 system folders, design token self-tests). Targeted Angular archive/shell/header/registry tests: 173/173. Actual isolated Windows Chrome desktop/phone flows: 3/3; marked-review capture reruns passed. Broad affected browser regression run: 296/296 passed (7.6 min), including archive, Todos, history, recovery, navigation, accessibility, narrow layouts, task arrival and cross-owner views. Not a full 645-test browser rerun; unaffected cases were covered by Chunk 1's preceding verification. No live deployment, data mutation, or schema migration.

**Deferred:** Owner visual review and explicit main merge approval are pending; Slice 101 remains active. Markdown autosave, formatting and emoji pickers remain later Chunk 2 work. The unrelated dev-panel CURRENT_SLICE pin was not changed.

**Documentation:** Updated project architecture, product specification and the dated amendment to the always-visitable Archive decision; no contract or host changes.