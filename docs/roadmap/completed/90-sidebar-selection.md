<!-- completed-record id="90" closed="2026-12-17" summary="Slide one selection highlight between page rows and set a 300px page pane minimum" -->
# Slice 90 — Sidebar selection and page pane polish

## Goal

Make navigation visibly track the selected page and give every page pane a 300 px minimum.

## Spec sections

§21–23 — tokenized height and motion; keep the single navigation tree and its current marker.

## Build

- Draw one decorative moving fill behind the current sidebar row.
- Keep the current bar, text weight, hover states and keyboard focus; skip motion for reduced motion.
- Set the existing page-pane minimum token to 300 px.

## Done when

Selecting a sibling page moves the existing box, and the box settles on the full target row. Reduced motion shows the new position immediately. The shared page pane measures at least 300 px.

## Do not

Change routes, navigation semantics, or saved data.

## Acceptance check

Use an expanded project in the Sentient-Box preview. Switch between named pages and the project root; check movement and final row alignment, then repeat with reduced motion.

## File-level change list

- Sidebar template, component, and styles: decorative box, geometry tracking, and transitions.
- Shared styles: pane minimum token and stationary hover styling.
- E2E: sidebar movement, final alignment, reduced motion, and minimum height.
- Web core and projects architecture: describe the presentational behavior.

## Test plan - tests first

Verify a transition runs between named pages, the final bounds match the target row, reduced motion runs no transition, and the pane computes a 300 px minimum.

## Boundaries touched

Sidebar remains presentational. Motion and pane height use shared design tokens. No domain, gateway, or persistence changes.

## Explicit non-goals

No changes to page creation or sidebar data.

## Open questions

None.

## Revisions

- Keep the selection bar independent from the decorative layer for keyboard and forced-color readability.

## Outcome

**Deliverables** — One tokenized sidebar highlight and a 300 px shared page-pane minimum.

**Verification** — Clicked through the local vacation demo in Chromium, including a work item, the project root, and a plain page. The transform transitioned and settled on the current row; reduced motion matched the final bounds immediately. All 67 focused sidebar/header tests passed. Added a seeded browser regression for the same behavior; the full isolated E2E suite was not run.

**Deliberate choices** — The moving fill stays separate from the accessible current and focus indicators; the pane remains free to grow beyond 300 px. No persistence or route changes.

**Documentation updated** — Web core and projects architecture, product specification, and the single-navigation-tree decision.
