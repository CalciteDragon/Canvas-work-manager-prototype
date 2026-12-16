<!-- plan id="89" status="active" summary="Named canvases, workstream conversion, reusable sections, account and sign-out" -->
# Slice 89 — One sidebar and flexible project pages

## Goal

Keep the workspace in view and let people build project pages from sections.

## Spec sections

§§11, 23, 26–31, 34, 68, 77 and hosted identity in Slice 87.

## Build

- [ ] Expand projects inline on the single workspace sidebar, showing their tabs.
- [ ] Put Settings on a top-right gear and remove its sidebar row.
- [ ] Keep signed-out users on sign-in after refresh.
- [ ] Add an account page with basic identity details.
- [ ] Move dark/light to Settings and remove the clock emoji from the top bar.
- [ ] Remove optional-page management and direct Add workstream UI.
- [ ] Offer a single plus to create a named base page.
- [ ] Make a base page into a workstream in place.
- [ ] Offer Todos and journal functionality as sections alongside existing sections.
- [ ] Open the project archive in a popup from project details.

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
