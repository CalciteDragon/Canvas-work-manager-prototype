# Calva backlog build: handoff

As of Dec 31, 2026. For an agent picking up the Calva Development backlog work from here.

## How the work runs

- **Repo:** CalciteDragon/Canvas-work-manager-prototype. Start with [AGENTS.md](../../AGENTS.md). Main auto-deploys to calva.calcitedev.me on Render, so nothing merges to main without Tyler's OK.
- **Per chunk:** cut a `dev/chunk-N-…` branch from main. Follow the repo's AGENTS.md slice steps: a roadmap plan in docs/roadmap (via scripts/roadmap.mjs), tests first, docs updated in the same commit, and `pnpm test`, `pnpm lint` and `docs:check` green.
- **Report:** a concise report per chunk: what changed for each item, what was tested, what's left undone, with before (main) and after (branch) screenshots at desktop and phone width. Each screenshot is checked so the change is actually visible, and the change is marked visually on it.
- **Merge:** once Tyler OKs the report, merge to main by pull request so the docs check runs first, mark the roadmap slice complete, then start the next chunk.
- **Source of the backlog:** the Backlog work item (project-578faa3a) under Calva Development in Calva. It holds 27 items as notes in three lists (17 features, 9 minor UI/UX, 1 bug), not as tasks. Don't reorganize Calva items.

## In progress: chunk 1, sidebar and navigation polish

- **Branch:** `dev/chunk-1-sidebar-polish`, roadmap Slice 100 ([plan](active/100-calva-chunk-1-sidebar-navigation-polish.md), active, to be completed on merge). Code head `227c552`, cut from main at `6869bfc`.
- **Six fixes built:** a date updated label on the daily digest (author line now shows name only); sidebar projects open to the current page with no expand buttons; top-level project names semibold; the open project on a surface card; the active section in the navigation path, with the page becoming a link; and the add section button at the end always visible.
- **Also on the branch:** six out-of-date browser tests updated, and a fix for a stray box showing through the closed phone menu (the sidebar's .selection-highlight forced `visibility: visible`; now inherits), with a new phone test.
- **Last results:** unit tests 4,439 pass (Node 26 needs `NODE_OPTIONS=--no-experimental-webstorage`). Browser tests at an earlier commit: 632 of 640 pass. Of the 8 failures, 6 were the stale tests now updated, and 3 also fail on main (End key rename on Mac, Design Lab 2px overflow, a flaky resize animation). The latest changes have not been run in a browser yet.
- **Where screenshots run:** Tyler's Mac mini, with pnpm 11.24.0 and Playwright's Chromium installed. The cloud machine can't download a test browser. A screenshot script and local test config were added under apps/e2e there, uncommitted.
- **Next step:** on the Mac mini, pull the branch, rerun all browser tests, and take marked before and after shots of each of the seven changes. Then send the chunk 1 report for Tyler's OK. A message asking the Mac mini session to do this was declined on its card on Dec 31, so it has not been sent, and that session showed as disconnected.

## Upcoming

2. **Editors and archive cleanup:** the old archive page bug, auto save for markdown edits, font and style pickers in markdown, an emoji picker for pages and projects. Projects already store an emoji; pages need a new icon field. Default to ask about: a toolbar that adds Markdown formatting rather than real font choices.
3. **Task lists, Todos and reflections:** sort-by options with descriptions and clearer task states, a 24-hour window before checked items leave Todos, custom prompts for reflections.
4. **Activity and Home views:** activity filters that remember their state, tighter entries, an agent vs human column split, a scrollable upcoming list on Home, and the project timeline split into days.
5. **Manual ordering:** reorder tasks in lists and the projects list, with a saved order and undo. Overlaps planned Slice 20.
6. **Moving things:** move a section between pages and projects, change the parent page in the Add page window, convert a task to a work item. Needs undo history.
7. **Checklist and progress:** a simple checklist section, choosing what a progress bar measures, progress across pages.
8. **Canvas layout:** vertically resizable panes with the unlock icon, flexible vertical spacing in the grid. The riskiest, so it comes late.
9. **Times and time zones on tasks:** goes with the calendar task (planned Slice 18). Default to ask about: one time zone per workspace, with an optional time on each date.
10. **Calva skills for connectors:** a separate track from the app. Default to ask about: guidance and prompts on the Calva server that work in any client, not only ChatGPT.

## Left out of the chunks

The dogfood and pilot tasks in Calva Development (three real work sessions, sign-up reliability, calendar, file uploads, dry run, friends playtest) are roadmap items, not backlog, so they aren't in these chunks. AGENTS.md's never-build list names cloud uploads, which conflicts with the file uploads task; raise it with Tyler before anyone builds it.
