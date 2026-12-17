<!-- completed-record id="94" closed="2026-12-17" summary="Hold the active pane and breadcrumb until the next project context is ready" -->
# Slice 94 — Continuous project navigation

## Goal

Avoid a blank canvas or changing breadcrumb while another project's context is in flight.

## Spec sections

§23, §26 and §68 — continuous shell, project workspace entry, and routing.

## Build

Resolve the project context before replacing a visible route and hand that result to the workspace store. Preserve cold-loading and failure states; give cold and secondary reads a still themed pane. Keep the last breadcrumb while a destination is unresolved. Update the top-bar label to Calva Manager and the shared pane minimum to 250 px.

## Done when

A held project read leaves the prior heading and breadcrumb visible, then both move to the target. This does not block an initial direct route from drawing its loading pane.

## Do not

Change routes, data ownership, or workspace actions.

## Acceptance check

Intercept the next project record request in Chromium. Check the previous pane remains visible until release, the destination arrives, and the short pane measures 250 px.

## File-level change list

- App routes and project route context: fetch and transfer the destination once.
- Workspace store and shell: consume the transferred result; stop obsolete create-dialog claims.
- AppShell and top bar: hold the breadcrumb and rename the corner label.
- Canvas, dashboard, and shared styles: still loading panes and updated minimum.
- Browser and workspace regressions and architecture notes.

## Test plan

Verify a throttled navigation, cold loading, and a newly selected page. Exercise the existing workspace tests for failures and create flows.

## Boundaries touched

Uses the existing gateway interface. Router data is a one-navigation handoff, not a reusable cross-project cache.

## Explicit non-goals

No route or persistence redesign.

## Open questions

None.

## Outcome

**Delivered** — The outgoing pane and breadcrumb stayed visible in Chromium while the next project read was deliberately held; releasing it showed the new pane and path. The short pane measured 250 px and the visible corner label read Calva Manager.

**Documentation updated** — Project workspace architecture and the product specification.
