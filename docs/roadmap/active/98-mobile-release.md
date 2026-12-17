<!-- plan id="98" status="active" summary="Preserve desktop while checking touch flows and the main-to-Render release." -->
# Slice 98 - Mobile verification and hosted release

## Goal
Run the recent Calva changes through touch and desktop checks before publishing from main.

## Spec sections
Sections 23, 26, 32, 34, 36 and 77: shell, project workspace, sections, tasks, reflections and verified behavior.

## Build
Audit the narrow touch shell and canvas in Chromium. Constrain any mobile adjustments to the narrow or touch rules. Keep the desktop layout. Update obsolete tests to reflect already-approved product behavior; do not disable coverage to get a green build.

## Done when
Narrow navigation and touch editing work without page overflow, release tests pass, and Render starts an automatic deploy for the exact merged main commit.

## Non-goals
No redesign, no production data writes, no manual deploy in place of the automatic verification.

## Verified so far
- Two independent real Chromium touch checks at 320, 390 and 430 px found a long breadcrumb could widen the 320 px canvas. Its labels now shrink within the mobile track; desktop styles stay as they were.
- Touch section controls remain visible and at least 44 px; forced Flow has no resize grip. Verified touch drag persists, drawer focus, the Add section dialog, and navigation.
- Recheck the sticky add bar after compact task arrival has painted. All ten viewport-height and axe checks now pass, including 690 and 710 px.
- Full pnpm test: 4,435 passed (one generated-docs test skipped before API docs existed). Hosted fake-auth browser checks: 2 passed. Local and hosted production builds passed; documentation site built.
- Several legacy browser expectations were updated and retested. See the release checkpoint for the final browser counts.
- Narrow desktop Progress text and a desktop-only Design Lab specimen can overflow. Their assertions remain intact; do not change desktop layout under this slice. Do not merge until remaining release checks or scope decisions are resolved.

### Release checkpoint
- Offline rerun: 4,436 tests passed, including the generated documentation check. Code changed afterward only for narrow/touch layout and viewport focus. The affected unit suites were rerun separately.
- Fresh Chromium testing confirmed both phone layouts (320px and 375px, light and dark), all ten sticky task-arrival heights, tablet row readability in Grid and Flow, and a no-write landscape/portrait rotation with focus restoring from the layout picker to the first card.
- The final six-shard browser run on the release candidate ended with 640 passes, two desktop failures, and no skips. The run used isolated ports and data. Raw QA output stays untracked.
- Two failures reproduced on the same bundle: Progress text crosses a narrow Grid card at 800px with a mouse; Design Lab specimen cells overflow at 1440px. The owner approved only these two desktop fixes. The Progress explanation wraps below the percentage only when both cannot fit; the Design Lab Add board contains its end buttons within their own cells. Both original assertions passed with no expectation changes, and all four phone Design Lab cases still passed. The additional full candidate run is the merge gate.
