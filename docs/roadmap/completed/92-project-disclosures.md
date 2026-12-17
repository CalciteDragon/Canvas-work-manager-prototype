<!-- completed-record id="92" closed="2026-12-17" summary="Animate project and sidebar expand/collapse actions with reduced-motion support" -->
# Slice 92 — Animated project disclosures
## Goal

Make project disclosures open and close smoothly, and improve the page pane title and description hierarchy.

## Spec sections

§21–23 and §26–28: tokenized visual hierarchy, focusable disclosure controls, sidebar and project pages.

## Build

- Reuse short in-flow height and opacity motion for the sidebar branches and form, sections, shortcuts, inspector, and progress settings.
- Mobile Details transitions in place; native details preserve summary semantics.
- Shared page-pane headings rise to 34 px desktop / 28 px narrow and descriptions to 17 px at the default scale.

## Done when

Disclosure content moves in and out, the closed controls remain noninteractive, and reduced motion lands immediately. Titles wrap without crowding tools on a narrow viewport.

## Do not

Change edit, undo, or archive persistence, or replace disclosure semantics with an unrelated overlay.

## Acceptance check

Verify both open and close in Chromium with normal and reduced motion. Check the project pane at desktop and phone widths and run focused component tests.

## File-level change list

- Shared disclosure styles and font tokens, imported by web styles.
- Sidebar tree and project section, shortcut, progress, and header templates/styles.
- Project and shell architecture notes.

## Test plan

Use real sidebar, section, and progress buttons and mobile Details; check transitions and final aria state in both motion preferences.

## Boundaries touched

Tokens for durations and font sizes. No changes to gateway or operation history.

## Explicit non-goals

No route transition, popover, or dialog redesign.

## Open questions

None.

## Outcome

**Deliverables** — Shared disclosure transitions with a no-motion path, plus new pane title and description tokens.

**Verification** — In the live local preview Chromium reported both opening and closing motion on project branches and sections. Checked progress controls and mobile Details in both motion preferences; the browser measured 34/28 px titles and a 17 px description without pane overflow at 360 px. Restored the demo section to its original state. Added focused sidebar browser coverage; did not run all E2E journeys.

**Documentation updated** — Web core and project architecture.
