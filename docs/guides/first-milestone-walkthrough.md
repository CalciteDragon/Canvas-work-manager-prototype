# First Prototype Milestone — walkthrough

This is what "demonstrable" means for §81. Every bullet in all eight of its groups has at
least one numbered step here, each naming the seed it needs and the result you should see.

It is written for someone who has never opened this application. If a step needs you to guess,
that is a defect in the step — record it in the development panel's note field (§79) and say
so.

Friction you notice while doing this goes in the same place. That is the point of running it.

## Before you start

```bash
pnpm install
```

Then, in two terminals:

```bash
pnpm dev:web
```

```bash
pnpm dev:host
```

The web app is at <http://localhost:4200> and the prototype host at
<http://127.0.0.1:4310>. Leave both running for everything below except
[MCP](#7-mcp), which needs a second terminal.

**Swapping seeds.** Open the development panel with **Ctrl/Cmd+Shift+D** (§46) and pick from
the **Seed** control, or go to `/prototype/state` for the same controls on a full page. A seed
swap reloads the app — deliberately, because it changes what every derived read means at once.

Seeds used below: `empty`, `personal-workspace`, `nested-projects`, `busy-week`,
`overdue-chaos`, `agent-heavy`.

---

## 1. Workspace

*Seed: `personal-workspace`.*

1. **Fake account / persona.** The top bar's right-hand side shows an avatar and **Demo
   User** — no sign-in screen ever appeared. Open the development panel and switch **Persona**
   to *Alex*: the name changes while the theme keeps following this device or your saved browser
   choice. Switch back to Demo User. Settings → Appearance and the panel offer **Match device**.
2. **Sidebar.** The left column lists Home, Projects and Settings, with the workspace's live
   projects listed under Projects. **Projects** is a group label, not a link or a toggle, because
   there is no `/projects` page; its **+** is New project. Calendar and Search are not built yet, so
   they are not listed; typing `/calendar` or `/search` shows a page that says so, with Go to Home.
3. **Dashboard.** Click **Home**. The centre column is the dashboard: today's date, then the
   persona's widgets. Its detail is section 6.

---

## 2. Projects

*Seeds: `empty`, then `nested-projects`.*

4. **Create a root workspace.** Switch to the `empty` seed. The sidebar reads **No projects
   yet**, and Home opens with a sentence on what projects are for and a **New project** button
   above the widgets. Press it (or the **+** beside *Projects*), type `Prototype review`, and press **Create**. The
   new root opens with exactly one page: required **Home**. The other page kinds are not merely
   empty pages — they have not been enabled yet.
5. **Open the showcase.** Switch to `nested-projects` and open **Home renovation**. The navigation
   tree now shows the root's level: the **Home renovation** row (which opens its first page; there is
   no separate Home row), Todos, Archive and Reflections, followed by a
   three-level work tree, **Kitchen → Cabinets** (open Kitchen's disclosure), plus **Garden**. Home contains the six seeded section kinds and
   four seeded shortcut frames, so this is the useful starting point for the rest of the pass.
6. **Page settings and work creation.** Choose **Choose pages…** at the end of the tree's page list (the header's **⋯** offers **Pages of Home renovation…**, the same settings). Home is checked and disabled;
   Todos, Archive and Reflections are ordinary persisted toggles. Disable Todos, visit its old
   URL, and use **Enable Todos** in the fallback notice on the first page; the tree row and route return only after the
   setting has been saved and fresh page context has arrived. Reload to confirm the setting.
   Choose **+ Workstream** at the end of the tree's action row (or **Add workstream** in **⋯**); choose Parent and check the "Inside …"
   line before Create. The new workstream opens with focus on its heading, and the toast says
   "Created … under …" with Undo, which returns to the parent.
7. **Root context on a workstream.** Open **Kitchen**, then **Cabinets**. The tree keeps the root's
   level, with the current workstream marked, and **Choose pages…** still sets the root's pages: there is no Work toggle and no `/pages/work` page. The
   main area is the workstream's one canvas, and its breadcrumbs lead back through Home renovation
   and Kitchen.
8. **Edit work metadata.** Open **⋯** in a root or workstream header. Set a name, description,
   status or target/due date, reload, and confirm the stored value. Archive is a deliberate
   action with confirmation; archiving Home renovation lists the workstreams that would come down with
   it, nested with their statuses, and restoring it brings them back as they were.
9. **Recover archived work.** On the showcase's **Archive** page, inspect the independently
   archived permit task and notes section, then the archived **Legacy attic**. Its live
   **Legacy shelving** descendant is omitted until the owner returns. Restore the ready rows,
   then restore Legacy attic with an explicit status; the child returns, while independently
   archived rows remain archived. Each Restore sits beside **Restore as**, with Active preselected.
   An archived project's own pages are read-only, with a banner whose Restore brings it back in
   place. For an archived root, open **Settings → Archived projects** and Restore, or use the
   root's banner. This works with the optional Archive page disabled.

---

## 3. Project Canvas

*Seed: `nested-projects`; open Home renovation, then Kitchen.*

10. **Direct canvas controls.** There is no separate editing mode. Hover or keyboard-focus a
    section to reveal its move grip, resize handles and **Remove section** action; the collapse
    control and title stay available. On a touch screen, the controls remain visible without hover.
11. **Add, reorder, resize and remove.** Choose an insertion plus between sections, select a
    type and optionally name it, then create. Drag from the grip or use its arrow keys to move
    a placement. Drag a side handle to resize it, or use its keyboard controls. Add a disposable
    view between two known neighbors, remove it, then choose the **Undo** icon in the project header
    — its name reads "Undo: Removed the Progress section" — and confirm that it returns with its width
    and placement; **Redo** beside it takes it away again. Every change you make on a project page is
    undone the same way, from the header, and the history survives a reload. Disposable views are
    absent from Archive; retained content such as nonempty notes or cascaded rows can be restored
    from Archive. To see the two recoveries disagree on purpose, remove a nonempty notes section that
    sits between two placements — its toast offers **Undo** and **Open archive** — and choose
    the toast's **Undo**: it returns between them. Remove it again, choose **Open archive**
    (which records nothing) and **Restore saved content**: it returns at the **end** of the page. That
    Restore is itself one of your actions now — undoing it puts the section back in Archive rather
    than re-running the removal, and the removal is still there underneath it.
12. **Collapse and rename.** Click the collapse control to hide a section's body while leaving
    its heading visible. Click the title to rename it; Enter or blur saves, and Escape restores
    the previous name. Following a Todos owner link can open a collapsed target for that visit,
    but it does not persist the expansion. A task's link lands on the task itself: its row is
    marked **Linked** and its title focused, with details still closed. If the task has since
    moved or been archived, the list says so instead.
13. **Switch Flow/Grid mode.** Use the development panel's **project layout** control, or
    `/prototype/state`. The choice is per project: Home renovation and Kitchen can be inspected
    independently in Flow and Grid. In Grid, a half-width section sits beside its neighbour.
14. **Six section kinds.** On both the root Home and Kitchen's work canvas, inspect Markdown,
    Task List, Progress, Reflections, Timeline and Recent Activity. Home and a
    workstream's Work canvas may also contain shortcuts; Todos and Archive are derived pages and
    hold no sections.
    The picker has six types with **Markdown** first; Rich Text and Sub-Projects are retired. Each seeded
    project's brief is a Markdown section that shows its prose rendered. Choose **Edit** on a brief
    to see its source, then **Cancel**. Add a Markdown section, choose **Edit**, and type a heading,
    a list, a link and fenced code.
    Choose **Preview**, then **Save**; reload and confirm the rendered notes survive. Edit a
    second draft and **Cancel**: the saved source stays, and the next **Edit** brings the draft
    back with "Your unsaved draft is back."; **Discard draft** returns to the saved source. Edit and Save without a change: nothing
    is written. Save a real change, then use the header's **Undo: Edited Markdown in the Markdown
    section** and **Redo** to restore and reapply it. Non-blank Markdown removed from the canvas
    appears in Archive; Restore returns the same source.
15. **Shortcuts are placements.** On Home, choose an insertion plus, then **Shortcut** under
    "What to add" in the creation popup to choose an eligible nested Task List or a section on another root page.
    The frame identifies its source and has **Open source**; its embedded content is read-only.
    Remove the placement and confirm the source section and its rows remain unchanged. Every
    placement write — add, resize, collapse, move, remove — is undoable, and each one belongs to
    this root project's history rather than the workstream the source lives in.
    Add Markdown notes on Kitchen's work canvas, then place a shortcut to them on Home. It
    renders the notes with no **Edit** control; **Open source** reaches the editable original.
    Then open Kitchen's work canvas and add a **Shortcut** to Garden's brief there: the action is
    Kitchen's, so Kitchen's header offers **Undo: Added the Markdown (Garden) shortcut**.
    Its frame reads **Markdown (Garden)** beside Kitchen's own **Markdown** brief, and the
    shortcut's controls use that same name. A titled source keeps its chosen title alone.

---

## 4. Sections and aggregate pages

*Seed: `nested-projects`.*

16. **Tasks.** A **Task List** owns the task rows and quick-add field. The root Home and Kitchen
    work canvas each have their own canonical list; a shortcut never copies either list.
17. **Markdown and progress.** The Markdown brief shows its prose rendered and grows with its
    wrapped content; **Edit** opens the source and **Save** writes it. Progress shows the percentage and its formula explanation; its settings control exposes
    **Tasks done**, **Estimate points** and a **Percentage** with **Use percentage**, without changing modes.
18. **Workstreams and timeline.** The navigation tree shows and links the work hierarchy;
    **+ Workstream** at the end of the tree's action row (or **Add workstream** in **⋯**) creates nested work with an explicit parent. Timeline shows the project's
    dated records in order.
19. **Todos.** Open the root's Todos page in the tree. It is one chronological projection across root tasks,
    nested workstreams and their tasks: due dates first, equal instants by kind then ID, completed
    and cancelled rows retained, and undated work last. Follow **Choose appliance finishes** to
    its canonical Kitchen Task List; the link opens the owning container rather than copying it.
20. **Reflections.** Open the root's Reflections page in the tree. The journal combines general entries with
    entries about the completed Garden workstream and lighting task. Complete **Confirm
    renovation budget**, choose it in the completed-work picker, and add a reflection. Uncheck
    the task on Todos or its Task List; it leaves the picker, while the reflection stays in the
    journal and shows its current Todo state.
21. **Archive.** The root Archive page lists currently restorable archived sections, tasks,
    reflections and workstreams across the tree, including content whose page is disabled. Each
    row names its origin. Restore the highest owner first; independently archived children then
    appear as their own next steps. Settings lists archived roots and workstreams ready for
    project Restore throughout the workspace.
22. **Reflections sections.** A Reflections section on an ordinary canvas shows its own entries;
    the Reflections page owns its dedicated container and composer. The page feed is read-only and
    links back to canonical owners.

---

## 5. Tasks

*Seed: `busy-week` for editing practice; `nested-projects` for aggregate behavior.*

23. **Create.** Type a title in a Task List quick-add field and press **Add task**. The row
    appears in its owning section.
24. **Complete.** Click a task's checkbox. It ticks and strikes through immediately, and the
    owning project's progress moves. Uncheck it to reopen to Todo, including on Todos; progress
    drops again. Space works in both directions while focus stays on the checkbox. Completing a
    workstream does not complete its children, and its Todos Complete remains one-way.
25. **Edit.** Click a Task List title or row background to open the drawer. Edit its **Title**
    field and press Enter or blur. The new title survives reload; an empty title is refused with a
    message. Escape discards a dirty draft; Close or another Escape closes and returns focus to
    the row title. Enter and Space on the title also select the task.
26. **Due date and priority.** In the drawer set **Due date** and then **Priority** to *high*.
    The row shows the date and priority; a past due date reads overdue. A date picked from the
    calendar saves at once; a date typed part by part saves once, when you leave the field or press
    Enter, and a half-typed year is refused beside the field rather than saved.
27. **Failure path.** Set the development panel's failure rate to 100%, try a completion, and
    verify the row rolls back with the host message. Restore the rate to 0% before continuing.

---

## 6. Dashboard

*Seed: `overdue-chaos`, then `busy-week`. Click **Home**.*

28. **Today.** The **Today** widget groups overdue, due-today and in-progress tasks, each naming
    its project. On `overdue-chaos` it is full — five rows under **Overdue**. Switch to the
    `empty` seed and it says nothing is due and nothing is running; switch back before
    continuing.
29. **Upcoming.** The **Upcoming** widget lists tasks due within its horizon, which its config
    sets in days.
30. **Projects.** The **Active Projects** widget lists projects with their progress. Clicking one
    opens it.
31. **AI digest.** The **Daily Digest** widget shows the generated lines and says which provider
    produced them. Under the overdue line it links up to five overdue tasks to their sections,
    then "and N more overdue". Switch **AI provider** in the development panel to **real** and reload: the
    real provider is a stub that fails, so the digest's place says "Couldn’t write today’s
    digest." with Try again while the other widgets stay, and the host's console logs why.
    Switch back to **mock** and press Try again.
32. **Fun fact.** The **Fun Fact** widget shows one fact. Move the date in the development panel
    and reload — the fact changes with the day, because it is keyed to the clock.
33. **The date arithmetic is real.** With `overdue-chaos`, set the development panel's date
    *backwards* to `2026-08-18`. Overdue tasks become due-today and upcoming, and the digest and
    the header date follow.

---

## 7. MCP

*Seed: `nested-projects` for the integrated browser/MCP pass, then `agent-heavy` for the
standalone connection matrix. Both processes still running. Full setup in
[docs/mcp-setup.md](mcp-setup.md).*

34. **Real MCP endpoint.** Connect a real client to `http://127.0.0.1:4310/mcp` with the header
    `Authorization: Bearer prototype-user-a-readwrite`. Cursor reads `.cursor/mcp.json`; any
    client that takes JSON MCP configuration uses the same entry. The client connects and
    negotiates protocol `2026-07-28`.
35. **Tool discovery.** Ask the client to list tools. Thirty-five come back, each with a
    description and an input schema, and each advertising the permission it needs under
    `_meta["local.canvas-work-manager/requiredPermission"]` — plus the complete list under
    `_meta["local.canvas-work-manager/requiredPermissions"]`, which differs only for a derived
    page such as `get_project_todos` (§54).
36. **Project search.** Call `search_projects` (or ask the agent to find projects). It answers
    the seed's projects.
37. **Task search.** Call `search_tasks` for a project. It answers that project's tasks.
38. **Nested task live update.** Keep the root Home or a nested work canvas open. Ask the agent
    to create a task in the canonical section, then move its due date and complete it. The row and
    progress update **without a reload**, and the newest **Recent Activity** line attributes each
    write to *Claude*.
39. **Cross-page writes.** Ask the agent to add and remove a Home shortcut, create a subject-linked
    reflection and toggle an optional page. Each write is visible through its canonical page/read;
    removing the shortcut leaves the source section and rows unchanged. Then ask it to remove a
    Home section: `remove_section` returns an operation receipt, and `undo_operation` with its
    `historyId`, `actionId` and `expectedRevision` puts the section back between the same
    neighbours; `get_operation_history` now lists that action under `redo`, `redo_operation`
    removes it again, and repeating a call with the old revision is refused with a message starting
    `history_revision_stale:`.
    Repeat the chain with a task or reflection receipt. `undo_operation` then needs that stored
    action family's `tasks.write` or `reflections.write` grant, and reuses the original row id on
    Redo; an implicitly created container disappears and returns with the row.
    `add_section_shortcut` and `remove_section_shortcut` now answer receipts too, under
    `projects.write`, and so does `restore_section` — a repeat of which on a live section answers
    `operation: null` and writes nothing.
40. **Aggregate pages.** Call `get_project_todos`, `get_project_archive` and
    `get_project_journal`; the responses retain canonical project/page/container origins. Archive
    remains queryable even when its navigation page is disabled. Call `list_archived_projects`
    under `projects.read`, then `restore_project` with an explicit non-archived status under
    `projects.write` to recover an archived root or ready workstream.
41. **Agent permissions.** Go to **Settings → AI & Agents**. Each connection lists its grants as
    checkboxes. Uncheck a write permission for Claude and ask the agent to create another task:
    it is refused, and the refusal **names the missing permission**. For a derived read, the
    missing grant returns an MCP error with no partial structured content. Restore it.
42. **Agent activity history.** The same page shows each connection's recent activity, and the
    dashboard's **Recent Agent Activity** widget shows it across the workspace. Revoke a
    connection, confirm it in the dialog that says it can’t be undone, and its token stops
    working; the seed's `prototype-user-a-revoked` token is always refused. **Connect agent** in
    the page's header makes a new connection and shows its token and client settings, as
    [MCP setup](mcp-setup.md#connect-an-agent-in-settings--ai--agents) describes.

---

## 8. Prototype tools

*Any seed. Open the panel with **Ctrl/Cmd+Shift+D**, or go to `/prototype/state`.*

43. **Seeds.** The **Seed** control lists all six. Picking one replaces the host document and
    reloads the app; other open tabs refresh themselves.
44. **Fake date.** The **Date** control sets the simulated clock. Everything date-derived —
    Today, Upcoming, overdue rows, the digest, the Fun Fact — re-derives from it. **Real time**
    puts it back. §79 notes are stamped with real time regardless, deliberately.
45. **Fake latency.** The **Delay** control adds latency to every gateway call. Set it high and
    watch loading states you would otherwise never see. The **Failure rate** control beside it
    makes calls fail, which is how §63's optimistic writes and their revert-on-failure become
    visible.
46. **Persona switcher.** The **Persona** control changes who you are. The sidebar, dashboard
    widgets change with it, because they come from the persona's own record. Theme stays with
    the device or the explicit browser choice.
47. **Feature flags.** The **Flags** control lists §47's flags. Turn **nestedProjects** off on
    the `nested-projects` seed: open Home renovation and its workstreams leave the tree (except
    the path to one you have open), with **no reload**, and turning it back on restores them. Turn **gridProjectLayout** off and a grid project
    renders as flow without its stored choice being touched.
48. **Notes (§79).** The panel's note field writes to `.prototype/notes.json`. Use it while
    doing this walkthrough — that is what it is for.

---

## 9. The tools that make the next change cheap

Not §81, but this is the slice that added them.

49. **Design Lab.** Go to `/prototype/design`. Move **Radius**, **Spacing density** and
    **Elevation** and watch the catalogue *and the surrounding shell* change together. Move
    **Accent** and navigate to `/app` — the change follows you. **Surface contrast** reduces
    only, and says so. **Reset** returns every token to the stylesheet's value; a full page
    reload does the same, because these knobs are session-only. Switch the theme
    after a reset and the rail shows that theme's own accent.
50. **Storybook.** With the web and host processes stopped, or on its own:

    ```bash
    pnpm storybook
    ```

    `TaskRow` has six variants and `ProjectSectionFrame` six; the toolbar switches dark and
    light; the controls panel changes a story live; and *Completing*'s interaction test reports
    PASS.
51. **The end-to-end tests.** Stop the web and host processes first — the suite starts its own servers and
    refuses a port already in use.

    ```bash
    pnpm exec playwright install chromium
    ```

    ```bash
    pnpm e2e
    ```

    The integrated browser/MCP journeys and the focused aggregate journeys should be green; the
    command does not promise a clean worktree because this walkthrough and the prototype notes are
    living documentation.
