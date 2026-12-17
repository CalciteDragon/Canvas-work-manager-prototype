<!-- completed-record id="89" closed="2026-12-16" summary="Inline sidebar, Account and Settings, explicit hosted sign-in, named pages, workstream promotion, Todos and Journal sections and archive dialog" -->
# Slice 89 — One sidebar and flexible project pages

## Goal

Keep the workspace in view and let people build project pages from sections.

## Spec sections

§§11, 23, 26–31, 34, 68, 77 and hosted identity in Slice 87.

## Build

- [x] Expand projects inline on the single workspace sidebar, showing their tabs.
- [x] Put Settings on a top-right gear and remove its sidebar row.
- [x] Keep signed-out users on sign-in after refresh.
- [x] Add an account page with basic identity details.
- [x] Move dark/light to Settings and remove the clock emoji from the top bar.
- [x] Remove optional-page management and direct Add workstream UI.
- [x] Offer a single plus to create a named base page.
- [x] Make a base page into a workstream in place.
- [x] Offer Todos and journal functionality as sections alongside existing sections.
- [x] Open the project archive in a popup from project details.

## Done when

The following checks work in local and applicable hosted surfaces.

## Acceptance check

Run pnpm test, lint, build and targeted Playwright journeys. Expand two projects, add a named page, insert a section, promote and reload with content intact. Inspect archive from details, close back to the canvas. Visit Account and toggle theme from Settings. Sign out on the hosted fixture and reload without a new login.

## File-level change list

- apps/web/src/app/core/shell/sidebar/sidebar.*, app-shell.*, navigation-context.ts and top-bar/top-bar.* for the tree, plus and gear.
- apps/web/src/app/features/settings and app.routes*.ts for account and theme.
- apps/web/src/app/hosted/sign-in.ts and apps/prototype-host/auth/routes.ts for explicit sign-in.
- apps/web/src/app/features/projects/project-workspace-shell.*, project-workspace-store.ts, project-header.*, project-details-dialog.*, work-create-dialog.*, project-page-registry.ts and sections/registry.ts for creation, promotion, archive and embedded pages.
- packages/contracts/src/{project,inputs}.ts and packages/domain/src/project-{service,history}.ts for persistent page role and history.
- Associated specs, apps/e2e, prototype/dev-panel/dev-panel-store.ts, spec, roadmap, docs/architecture/{contracts,domain,web,prototype-host} and decisions index.

## Test plan — tests first

Exercise signed-out refresh, identity and gear routes, independent expansion, blank names and refused adds, promotion and undo, archived read-only state, scoped Todos and journal rendering, archive dismissal and recovery.

## Boundaries touched

Use gateway interfaces, shared Zod contracts, Clock and token styles. Keep existing project ownership and canonical canvas IDs. Store base pages as child canvases with a persisted role so promotion preserves all sections and links.

## Explicit non-goals

No data migrations, provider replacement or removal of compatibility reads for old links.

## Open questions

Use root-wide rollups for the derived sections and preserve legacy deep links for existing data.

## Revisions

- Round 1. Hide work status, dates and progress on base pages while retaining task rollups. Reject promotion on roots, archived pages and without permission. Cover undo/redo in packages/contracts/src/project-history.ts and domain tests. Test anonymous deep links before explicit login, safe identity fields, mobile drawer focus, hidden legacy prompts and root archive from children. Index decisions in web/core and web/projects why.md.
- Round 2. Review cleared the revised plan.

## Progress

- Published the backlog on the feature branch. Hosted sign-in now waits for a click on anonymous visits. All 29 hosted host tests passed.
- Added page storage, promotion, history and Todos filtering. The two targeted domain files passed 105 tests, including promotion refusal, Undo and Redo.

- Integrated the single sidebar, Settings gear, read-only Account, named pages and promotion. Removed page toggles and the parent picker. The extra sections are Todos and Journal. The archive popup uses the root even from child details.
- Chromium passed flexible-pages.spec.ts with the nested-projects seed. It verified creation, both section types, promotion, persisted URL and content after reload, opening the archive from child details and keyboard focus on dismissal. The local production build passed. Broader verification in progress.
- Review found old recovery messages pointing to removed controls and standalone canvas previews without a workspace provider. Removed the obsolete directions and made the two views show their unavailable state outside a routed workspace. The browser checks for independent expansion, keyboard and touch creation controls passed.
- Review fixes distinguish base pages in dashboard, timeline and archive recovery, keep the active archived page’s icon, and omit the hosted seed date from Account. The gear and profile are shared across builds.
- Hosted production build and both hosted Chromium journeys passed with the fake AuthKit issuer. Sign-out survived refresh and anonymous direct visits without a new authorization request. The local child archive test preserved the unsaved details draft, address and both histories.
- The first workspace run passed all 2,242 non-web package tests. Stopped its outdated web run after it exposed the standalone canvas issue. The cross-tab Redo assertion now accounts for a fresh write timestamp and still compares canvas ID, creation time, owner, kind and enabled state.
- Lint passed, including the E2E, app and Storybook type checks, design-token self-test and docs check. The sandbox blocked the self-test’s child process on the first attempt. The 28-file Angular verification batch passed all 761 tests.
- Chromium passed 37 of the initial 40 local checks on the first run. The three failures passed on rerun after fixing the phone hit target and timestamp assertion and rerunning the desktop title/marker test without live edits. The second run passed all nine checks including populated-page promotion through Undo, Redo and reload, both phone and desktop promotion and coexistence with nested workstreams. Across runs, 44 distinct local checks and two hosted checks passed.

## Outcome

All ten backlog items are implemented on the feature branch. The
[sidebar](../../../apps/web/src/app/core/shell/sidebar/sidebar.html) keeps projects expanded
independently. Open a project and use the plus beside its name. The
[project shell](../../../apps/web/src/app/features/projects/project-workspace-shell.ts)
keeps the canvas mounted when More → Make workstream is selected. Open the root archive
from details on any page. Settings and Account are available from the top right.

The [page decision](../../decisions/2026-12-named-project-pages.md) keeps the existing
owner, URL and history, including for older saved links. Todos and Journal are project-wide
views. Whether people eventually want narrower views is still open. The
[account decision](../../decisions/2026-12-workspace-account-access.md) keeps provider
sessions separate from explicit workspace sign-in. Account reports name, workspace and role.

Review changed the handling of archived base pages and removed a misleading seed date.
The spec, decisions, roadmap, friction notes and architecture for contracts, domain, host,
web core and projects were updated. Compodoc did not emit a separate hostedRoutes anchor,
so the reference now links to the shared route definitions.

The remaining 108 web files passed 1,431 tests. Both batches together covered all 136 files
and 2,192 tests. The nine roadmap and documentation tests passed with generated API docs.
The final local build, hosted build, lint and documentation checks passed. Hosted build
warnings remain for initial bundle and canvas stylesheet sizes. Browser verification covered
the selected journeys above, with a local fake issuer for hosted mode. The entire historical
Playwright suite and production identity provider were outside this verification run.
