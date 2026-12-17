<!-- completed-record id="93" closed="2026-12-17" summary="Move account controls down and show route breadcrumbs with Back and Forward" -->
# Slice 93 — Persistent top-bar navigation

## Goal

Move Account and Settings into the sidebar footer and make the current path and history controls permanent in the top bar.

## Spec sections

§23, §26, §68: the shell owns navigation, the current route, and the page pane boundary.

## Build

- Pin Account and Settings beneath the scrollable sidebar tree.
- Draw linked ancestors and a plain current leaf for projects and static routes.
- Use native page history for Back and Forward; preserve the phone drawer.
- Keep project cards stable and give their disclosure and add buttons 24 px desktop targets.

## Done when

Home, a nested page, Settings and Account all show a single top breadcrumb. Parent links and both history controls work. Account and Settings remain accessible from the narrow drawer.

## Do not

Change route URLs, task selection, project data, or hosted deploy configuration.

## Acceptance check

Navigate Home → project → child page; use Back, Forward, and the parent breadcrumb. Then open Settings and Account. At narrow width, open Settings from the drawer and confirm it closes.

## File-level change list

- Shell top bar and AppShell: navigation UI and bindings.
- Shell workspace path and page travel helpers: route projection and browser history.
- Sidebar template/styles: pinned account controls and larger project actions.
- Project workspace shell: stop projecting the old pane breadcrumb.
- Targeted shell, project, and browser tests and architecture notes.

## Test plan

Cover root, nested paths, a root subpage, history input states, stable project rows, and footer links. Verify the actual preview interaction in Chromium.

## Boundaries touched

The shell reads the existing navigation context, never a feature store or gateway. Ancestors navigate through the router; histories use the browser.

## Explicit non-goals

No new route, menu model, or storage schema.

## Open questions

None.

## Outcome

**Deliverables** — A persistent text breadcrumb with Back and Forward and a pinned sidebar footer. Removed the repeated breadcrumb from the project pane and restored 24 px desktop project action targets.

**Verification** — Chromium exercised Home, a project, a named page, Settings and Account; traversed Back and Forward; activated a parent breadcrumb; and opened Settings from the narrow drawer. The existing sidebar footer and button geometry were also checked independently.

**Documentation updated** — Core shell and project workspace architecture.
