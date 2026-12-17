<!-- completed-record id="96" closed="2026-12-17" summary="Todos and Reflections fill the project track on desktop and mobile" -->
# Slice 96 - Full-width Todos and Reflections

## Goal
Use the full available project content track for Todos and Reflections.

## Spec sections
Sections 26, 34 and 36: project page, task projection and reflection journal.

## Build
Remove the local reading-width cap from both page bodies. Preserve the shell gutter, card padding and intrinsic button width.

## Done when
On wide and narrow viewports, real Todos rows and Reflections panels match the project header width without horizontal overflow.

## Do not
Reflow the Archive page, change task and reflection data, or change the navigation.

## Acceptance check
Use the nested-projects seed in Chromium and visit both legacy page routes at 1600 and 390 CSS pixels. Check the real content edges and verify a Reflections input and Todo row still work.

## File-level change list
- Todos and Reflections page styles.
- Page-width browser regression.
- Project layout documentation and one-gutter decision amendment.

## Test plan
Assert that the page body plus representative rows and regions align with the project header's two edges.

## Outcome
Removed the two page-width caps. Chrome verified both page bodies and their content edges at 1600 px and 390 px. The mobile pages did not overflow and the reflection form still accepted input. Archive, the shell gutter and inner padding were left alone.
