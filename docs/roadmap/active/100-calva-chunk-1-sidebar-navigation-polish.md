<!-- plan id="100" status="active" summary="Six backlog fixes: end Add section, sidebar selection and sections, active section in the path, digest Updated tag" -->
# Slice 100 — Calva chunk 1: sidebar and navigation polish

## Goal

Ship the six simplest items of the owner's Calva Development backlog, grouped as chunk 1 of the agreed chunk plan.

## Spec sections

§23 (shell, sidebar and path), §24 (Home and the digest), §27 (canvas insertion).

## Build

- **Add section at the bottom of the last section** and **Add section showing up inconsistently**: the persistent end button shows at rest on every pointer; it no longer waits at zero opacity for a hover on its own spot.
- **Projects sectioned in the sidebar**: root names are semibold; the open project sits on a quiet card with a hairline edge.
- **Remove the project expand/collapse caret; open and close on select**: no disclosure buttons; the open rows are exactly the current path.
- **Active section in the navigation path**: the canvas reports the section last focused or pressed in (or a link's target) through `NavigationContext`; the top path ends at it.
- **Date updated tag on the daily digest**: an Updated pill with a `<time>` leads every digest; the agent line keeps only its author.
- **Phone menu box** (found in the chunk 1 phone screenshots, owner chose to fix it here, 2026-12-31): the sidebar's selection highlight inherits visibility, so the closed drawer no longer shows it over the page.

## Done when

All six items behave as above in the local prototype, `pnpm test` and `pnpm lint` pass, and the owner accepts the chunk report.

## Do not

- Change data shapes, domain services, the gateway or MCP tools.
- Touch any other backlog item; later chunks own them.

## Acceptance check

1. `pnpm test` and `pnpm lint` green.
2. `nested-projects` seed: on Home every project is closed; selecting Home renovation opens it on a card; selecting Website launch closes it; no chevrons anywhere.
3. On a project page with a mouse, the end Add section button is visible with the pointer away.
4. Pressing in a section ends the top path at its name; another page clears it.
5. Home's digest shows "Updated <date, time>" above its lines.

## File-level change list

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/features/dashboard/widgets/daily-digest/daily-digest-widget.{ts,html,scss,spec.ts}` | modify | Updated pill; author line without time |
| `apps/web/src/app/core/shell/sidebar/{sidebar.ts,sidebar.html,sidebar.scss,project-tree-item.ts,sidebar.spec.ts}` | modify | Path-derived expansion, no disclosures, project cards |
| `apps/web/src/styles/{_controls.scss,_disclosure-motion.scss}` | modify | Drop dead `.tree-disclosure` rules |
| `apps/web/src/app/core/shell/{navigation-context.ts,workspace-path.ts,app-shell.ts}` + specs | modify / create | Active section state and path leaf |
| `apps/web/src/app/features/projects/{project-canvas.ts,project-canvas.scss,project-canvas.spec.ts}` | modify | Report the active section; end button at rest |
| `apps/e2e/*.spec.ts`, `apps/e2e/project-tree.ts`, `apps/e2e/hosted/hosted.spec.ts` | modify | Journeys updated for no disclosures, the digest tag, the end button and the closed drawer's selection box |
| `docs/architecture/web/{core,dashboard,projects}/*.md`, two decision amendments, `docs/decisions/README.md` | modify | Living documentation |

## Test plan — tests first

| Test | Proves |
|---|---|
| `daily-digest-widget.spec.ts: when it was updated (chunk 1)` | Both sources carry the tag with a `<time>`; none over a null digest |
| `sidebar.spec.ts: opens only the selected project, with no disclosure buttons` and the path tests | Expansion equals the current path; loading keeps it; failed places open their path |
| `workspace-path.spec.ts` | The path ends at an active section of the routed project; page becomes a link; another project's section is ignored |
| `navigation-context.spec.ts: active section` | Set, stale clear, cleared by another page but not by a fragment |
| `project-canvas.spec.ts: the active section (chunk 1)` | Focus, press and a link target publish; destroy clears |

## Boundaries touched

Components still depend on gateway interfaces only; `NavigationContext` stays plain view data with no gateway calls. Styles use tokens only (`check-design-tokens` passes).

## Explicit non-goals

- Scroll-position tracking of the active section.
- Reordering projects in the sidebar (chunk 5).

## Open questions

- None blocking. Browser journeys and screenshots could not run in the build session (no test browser download), see Outcome.

## Revisions

- Built directly from the owner-approved chunk plan; no separate review round.
