<!-- completed-record id="97" closed="2026-12-17" summary="Remove work-item Complete from Todos and preserve task toggles" -->
# Slice 97 - Work item rows are links in Todos

## Goal
Remove the Complete button from work item rows in Todos without changing their links or status.

## Spec sections
Sections 26 and 34: project page and the Todos projection.

## Build
Remove the inline work-item action and its view handler. Keep the work item destination, status and owner history. Task checkbox and archive controls stay.

## Test plan
Update component and browser journeys to require no work-item completion control. Verify a task can still be completed and a work item opens from the list.

## Explicit non-goals
Do not change domain or API completion behavior, or completion from the project controls.

## Outcome
Work item rows still show status and link to their page, without the former Complete button. Chrome confirmed the link and a task completion that survived reload. The Todos component suite passed all 34 cases.
