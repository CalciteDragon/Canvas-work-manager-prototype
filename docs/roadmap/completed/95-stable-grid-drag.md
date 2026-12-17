<!-- completed-record id="95" closed="2026-12-17" summary="Stable Grid drag, quieter outlines, and one-step Back for section jumps" -->
# Slice 95 - Stable grid placement preview

## Goal
Keep Grid's preview stable as the pointer moves across mixed-width cards.

## Spec sections
Section 32, Section Editing: section and shortcut placements share reading order and can be moved from the grip.

## Build
Capture row and column targets at pickup. Add a small boundary dead band so tiny reversals do not change the slot. Keep the live placeholder and sibling motion, but keep them out of hit testing. Use a quieter, shorter hover outline.

## Done when
Slow mouse drags, deliberate reversals, and mixed-width row crossings keep a stable preview. The drop saves exactly the order previewed; an outside release leaves it alone.

## Do not
Change Flow's drag behavior, move keys, widths or persistence contracts.

## Acceptance check
Run hit-testing unit specs and use actual Chromium mouse events in a local Grid project with mixed widths. Test a held pointer, boundary jitter, a clear reversal, and a release over a target or outside. Check hover in and out with regular and reduced motion.

## File-level change list
- `grid-drag-target.ts` and its unit spec: fixed geometry and thresholds.
- `project-canvas.ts`, template and specs: wire drag lifecycle, scrolling, movement, cancellation and one existing write.
- `_canvas-card.scss`, `_canvas-motion.scss` and `_tokens.scss`: lower contrast and quicker fade; retain existing background motion.
- `docs/architecture/web/projects/how.md` and motion decision amendment: document new behavior.

## Boundaries touched
The new targeting and preview are web-only. The drop still calls the same store operation through a gateway.

## Open questions
None.

## Outcome

Grid previews now target the pickup geometry, with a boundary buffer and one real move after release. Chrome verified slow crossing, reversal, an outside release, and the persisted result after a reload on isolated data. Flow keeps CDK's vertical sorting. The existing card border now changes less and fades over the fast token.

For the follow-up UI polish, text fields, text areas and selects use a muted orange focus border in both themes. Keyboard rings for other controls are unchanged. Confirmed the original reflection input in both themes, its select via Tab, and the inset system highlight in forced colors.

A browser history trace showed that a same-page shortcut to the explicit Home URL added a second entry for the already open project. Marked project jump links to replace the same-page entry while pushing cross-page visits and task detail. Chrome verified both Back controls and Forward; component and helper tests cover both route aliases and preserved task states.

The project and shell architecture and existing motion and control decisions were updated.
