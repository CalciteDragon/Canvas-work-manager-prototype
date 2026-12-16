# MCP setup

Canvas Work Manager serves the same thirty-nine tools over Streamable HTTP and stdio (§59) —
§54's fourteen, the five section-edit/removal tools the canvas needs, §54's three page tools, Slice 25.4's
three shortcut tools, Slice 25.6's eight archive/recovery tools, Slice 25.7's journal tool, and
Slices 35–36's history tools `get_operation_history`, `undo_operation` and `redo_operation`.
Both use the fake local credentials from the `agent-heavy` seed; they have no security value
and the HTTP host binds only to `127.0.0.1`.

This guide is the **local** setup. On the hosted workspace an agent connects to its connection's
own address and signs in through AuthKit, with no token: see [Hosting on Render](hosting.md#5-connect-an-agent).

## Prepare the workspace

From the repository root:

```powershell
pnpm install
pnpm prototype:seed agent-heavy
```

Run the seed with the host stopped — it is refused with `data_file_in_use:` while a host owns the
file — or use the development panel's Seed control instead.

### Connect an agent in Settings › AI & Agents

With the host and the web app running, open **Settings › AI & Agents** and press **Connect agent**.
Name the agent, choose what it may do (the four reads are preset), and press **Connect**. The setup
step shows the agent's token, an HTTP `mcpServers` entry with this host's own `/mcp` and the
`Authorization` header, and the stdio command; each has a Copy button. Paste the one your client
takes. The stdio command works only with the host stopped (every stdio call is refused while the host
owns the data file, reads included), so beside the running web app use the HTTP entry. A token made here is `prototype-` followed by the connection's id; like the fixtures below,
it only points at the connection, so permission changes and Revoke apply on the agent's next call.
Each live connection's **Connection setup** button shows the same step again, the fixture
connections below included; Revoke asks first, and a revoked connection's token stops working for good.
The sections below use a fixture token; a token from the setup step works in the same places.

### Fixture tokens

Useful fixture tokens:

| Token | Connection | Grants |
|---|---|---|
| `prototype-user-a-readwrite` | Claude | project reads; task/reflection reads and writes; workspace reads |
| `prototype-user-a-readonly` | Cursor | project/task reads |
| `prototype-user-a-revoked` | Retired assistant | always refused |

Every listed tool advertises its grant under
`_meta["local.canvas-work-manager/requiredPermission"]`, and the **complete** list under
`_meta["local.canvas-work-manager/requiredPermissions"]` beside it. The two agree for every tool
that needs one grant; §54's derived pages need more than one, and `get_project_todos` is the first
— it declares `["projects.read", "tasks.read"]`. Denied calls also name the missing permission in
their tool error, and a derived page is refused outright rather than answering with the half it was
allowed to read. `get_project_archive` is the other combined read: it declares
`["projects.read", "tasks.read", "reflections.read"]` and remains queryable when the Archive
tab is disabled.

## Streamable HTTP

Start the application normally — two terminals:

```powershell
pnpm dev:web
```

```powershell
pnpm dev:host
```

The MCP endpoint is `http://127.0.0.1:4310/mcp`. It requires this header on every request:

```text
Authorization: Bearer prototype-user-a-readwrite
```

Cursor reads project configuration from `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "canvas-work-manager-http": {
      "url": "http://127.0.0.1:4310/mcp",
      "headers": {
        "Authorization": "Bearer prototype-user-a-readwrite"
      }
    }
  }
}
```

Claude clients that accept JSON MCP configuration use the equivalent HTTP entry:

```json
{
  "mcpServers": {
    "canvas-work-manager-http": {
      "type": "http",
      "url": "http://127.0.0.1:4310/mcp",
      "headers": {
        "Authorization": "Bearer prototype-user-a-readwrite"
      }
    }
  }
}
```

For Claude Code, the same configuration can be added directly:

```powershell
claude mcp add --transport http --header "Authorization: Bearer prototype-user-a-readwrite" canvas-work-manager-http http://127.0.0.1:4310/mcp
```

Claude Desktop builds that do not accept local HTTP entries should use stdio below.

## Stdio

Stdio clients spawn the root command and pass the raw token in `CWM_MCP_TOKEN`. Replace
`C:\absolute\path\to\Canvas work manager prototype` with this checkout's absolute path.

Claude Desktop (`claude_desktop_config.json`) and Cursor (`.cursor/mcp.json`) both accept:

```json
{
  "mcpServers": {
    "canvas-work-manager-stdio": {
      "command": "pnpm",
      "args": [
        "--dir",
        "C:\\absolute\\path\\to\\Canvas work manager prototype",
        "mcp:stdio"
      ],
      "env": {
        "CWM_MCP_TOKEN": "prototype-user-a-readwrite"
      }
    }
  }
}
```

If the client cannot find `pnpm`, replace `command` with the absolute path reported by
`Get-Command pnpm`. Set `CWM_DATA_FILE` in `env` only when intentionally using a non-default
prototype file.

### Name the sections you create

`create_section` takes a `title` alongside `type`, and naming at creation is the more natural
path; `update_section` renames one afterwards. Both trim what they are given and refuse a
whitespace-only name, and `update_section` with `title: null` clears the override so the
section falls back to its type's display name.

An agent that names the sections it creates is the difference between a legible canvas and
seven identical frames — a person looking at three `Task List` headers cannot tell which one
an agent filled. Note that `list_sections` returns the stored `title` and not a resolved
name, so a section with no `title` has no name in the tool output to read back; that is
deliberate ([why](../decisions/2026-09-a-section-has-a-name.md)).

### Insert a section at a chosen position

`create_section` accepts an optional zero-based `position` in the destination page's combined
placement order. On a canonical page — a root's Home or a workstream's Work canvas — that order
includes both sections and shortcuts; on other section-bearing pages it includes the sections there. Omit `position` to append, or give a value
beyond the current end to insert at the end. For example, `position: 0` inserts before the first
placement. The insertion and renumbering happen as one `projects.write` operation.

`move_section` uses the same combined order and returns `{ section, operation }`; `update_section`
returns that envelope for title, config, collapse and span changes. An unchanged update, or a move
clamped to the section's current position, returns the current section with `operation: null` and
records nothing to undo. Every other section write records one action in **your connection's own
history for that project** and returns its receipt `{ historyId, actionId, operation, revision,
label, createdAt, expiresAt }`; see [Undo and Redo](#undo-and-redo). Add Undo removes only the
created section, move Undo restores its surviving neighbours, and update Undo restores only the
fields recorded by that update; Redo reapplies exactly what the write did. Receipts carry ids and a
revision, not inverse data. Automatic Reflections/Tasks container creation is intentionally
receipt-free.

### Write Markdown source

Enable Claude's `projects.write` grant in **Settings → AI & Agents** before these calls;
the seeded Claude token does not hold it initially. On the `agent-heavy` seed, call
`create_section` with:

```json
{
  "projectId": "project-work-manager",
  "type": "markdown",
  "title": "Plan notes",
  "config": { "markdown": "# Plan\n\n- Confirm the scope\n- Review the result\n" }
}
```

Use the returned `section.id` in `update_section`:

```json
{
  "sectionId": "section-…",
  "config": { "markdown": "# Plan\n\nScope confirmed. [Docs](https://example.com)\n" }
}
```

Config is replaced whole, so supply the complete `{ markdown: source }` object. Both write
results and `list_sections` return the exact source in `config.markdown`, never generated HTML.
Home and work canvases accept Markdown; a shortcut renders its source read-only.
The picker has six types, with Markdown first, and every seeded project's brief is a Markdown
section. Rich Text and Sub-Projects are retired: `create_section` refuses `rich-text` with Markdown
guidance and `sub-projects` with workstream guidance. Create nested work through `create_project`
with a parent. A file holding either retired type, or an older schema, needs `pnpm prototype:reset`
or reseeding; local files are disposable.

In the browser, **Edit** opens source, **Preview** renders the draft, and **Save** commits one
config write. **Cancel** and an unchanged Save write nothing. Reload retains saved source;
the history label says `Edited Markdown in the Plan notes section`, and the project header’s
Undo/Redo restores exact source for that person. For agent writes, the same connection uses
`undo_operation`/`redo_operation` with its own receipts to restore exact source. After removal, non-blank Markdown appears in
`get_project_archive` with recovery `{ "kind": "config" }`; `restore_section` preserves it.

### Say which kind of project, and which page

`create_project` takes a required `kind`. A **root** is a workspace: it starts with a Home page
and can turn on Todos, Archive and Reflections. A **workstream**, stored as `kind: "subproject"`, has exactly
one work canvas, requires `parentProjectId`, and has no pages to configure — nesting goes to any
depth. A root naming a parent, or a workstream without one, is refused rather than reinterpreted,
so a call that means one of the two cannot quietly produce the other.

Creation returns `{ project, operation }`; the receipt is the first `project.add` action in that
project's history. For a root, its canonical page is Home; for a workstream, it is Work. Undo removes
the project and page only while both are unchanged and nothing refers to them, and Redo recreates
the same ids:

```jsonc
{ "project": { "id": "project-…", "kind": "root", "name": "Launch plan", "…": "…" },
  "operation": { "historyId": "history-…", "actionId": "operation-…", "operation": "project.add",
                 "revision": 1, "label": "Created \"Launch plan\"", "…": "…" } }
```

`list_project_pages` shows what a project owns, including a page that is switched off; a disabled
page keeps its sections and everything referring to them and is simply not navigation.
`set_project_page_enabled` turns one of a root's optional three on or off, and the first enable
is what creates it. Home cannot be disabled.

It answers `{ page, operation }`. Which receipt you get says which write happened:

```jsonc
// First enable — the call that created the record.
{ "page": { "id": "projectPage-4f1c9a2e", "kind": "reflections", "enabled": true, "…": "…" },
  "operation": { "historyId": "history-b7d30e51", "actionId": "operation-9a6e2c14", "operation": "page.add",
                 "revision": 1, "label": "Enabled the reflections page", "…": "…" } }

// A later toggle — the record already existed, so only the switch moved.
{ "page": { "id": "projectPage-4f1c9a2e", "enabled": false, "…": "…" },
  "operation": { "operation": "page.update", "label": "Disabled the reflections page", "…": "…" } }

// Already where you asked: nothing was written, so there is nothing to undo.
{ "page": { "id": "projectPage-4f1c9a2e", "enabled": false, "…": "…" }, "operation": null }
```

Undoing a `page.add` **removes** the page it created — the same id, and only while the record is
unchanged and nothing on it refers to it; a section on the page, live or archived, or a shortcut
placement, refuses the whole call and tells you to remove that reference first. Redo brings the same
page id back. Undoing a `page.update` writes the switch back and touches nothing else, so sections,
rows and layout survive both directions. A toggle still works while the project is archived as
a navigation preference. Root Archive is visitable independently of that preference; undoing
a page step still does not work while archived — the transition answers
`history_blocked:` until the project is restored.

`update_project`, `archive_project` and `restore_project` answer `{ project, operation }` too, with `cascaded` when a group moved. The
receipt says how the status moved, and it belongs to **that project's** own history — a
workstream's, not its root's, even when the call moved it to another root:

```jsonc
// A rename, a completion, a move or a layout/progress change. The label names the edit:
// Renamed "Kitchen" to "Kitchen remodel", Completed "Kitchen", Moved "Kitchen" under Garden, or
// Edited "Kitchen" when one call changed several things.
{ "project": { "id": "project-kitchen", "name": "Kitchen remodel", "…": "…" },
  "operation": { "historyId": "history-5d0c2a91", "actionId": "operation-31e8b7f0", "operation": "project.update",
                 "revision": 1, "label": "Renamed \"Kitchen\" to \"Kitchen remodel\"", "…": "…" } }

// archive_project, or a status that entered archived.
{ "project": { "status": "archived", "…": "…" }, "operation": { "operation": "project.archive", "…": "…" } }

// restore_project, or any status that left archived.
{ "project": { "status": "active", "…": "…" }, "operation": { "operation": "project.reactivate", "…": "…" } }

// Nothing changed — archiving an archived project, or setting what is already there.
{ "project": { "…": "…" }, "operation": null }
```

Undo writes back exactly the fields that call changed, completion time included, and leaves any other
field someone changed since alone; a later change to one of the same fields refuses. Reversing a move
re-checks the destination the way a new move would: it must still exist, must not sit beneath the
project, and must not be under anything archived. `archive_project` refuses while the project has a
live workstream at any depth, naming each one and its id; a second call with `archiveWorkstreamIds`
naming them all archives them together, as one step, and `restore_project` on that project brings them
back at the statuses they recorded, answering them as `cascaded` (a person's confirmation for this is still Slice 22's). `list_archived_projects` and `get_project_archive` carry `cascadeCount` on such a project, and do not list its group while it is archived. A history
step moves exactly its recorded group: redoing an archive — or undoing a reactivation — refuses while a
live workstream is not recorded, and undoing an archive refuses if the group has changed. One narrow
exception to the archive freeze applies here and nowhere else: a project's **own** archive can be
undone, its reactivation redone, and an edit made while it was archived undone or redone, while that
same project is archived — but an archived **ancestor** still answers `history_blocked:`.
`get_operation_history`'s top-level `blockedBy` still names the archived project; the entry's own
`blockedBy` is what says whether that one step may run (`null` for the archive's own Undo). `restore_project` itself needs
no receipt, however long ago the project was archived. `create_project` records and returns its
`project.add` receipt in `{ project, operation }`; after Undo, only its creator can read the history
summary at the absent project's id and Redo from that summary.

### Todos

To reopen a done task, call `update_task` with `{ taskId, status: "todo" }` under `tasks.write`; it clears `completedAt` and returns the owning history receipt.

Slice 25.5 adds `get_project_todos` (`projects.read` **and** `tasks.read`): the whole chronology
under one root project — its own tasks plus every descendant workstream and every descendant
task — ordered by due date, undated last, ties broken by kind then id. A workstream's date-only
due date sorts at the end of that UTC day.

Rows keep their status and stay on the list once finished, done and cancelled alike; archived rows,
archived containers and anything beneath an archived project are excluded. Each row carries the
canonical project, page and container that owns it, so an agent can complete what it finds with
`complete_task` or `update_project` — the same operation a person uses on the canvas. Reading the
chronology neither creates the Todos page nor depends on it being switched on.

For an archived root, Slice 79's `get_project_todos` answers `items: []` and `hiddenItemCount`: how
many rows restoring the root would bring back, never the rows. Work archived in its own right is
not counted. A live root's answer has no `hiddenItemCount`.

### Archive

`get_project_archive` (`projects.read`, `tasks.read` and `reflections.read`) returns the
root-wide, **ready-only** recovery projection. It lists archived workstreams, sections, tasks
and reflections whose Restore is structurally available now, highest owner first. An archived
project suppresses descendants, an archived section suppresses its rows, and an archived task
suppresses archived subtasks. Live content hidden solely by an archived project and blocked
descendants are omitted. Listed items keep their owning breadcrumb, cause, cascade and restore
metadata. The query works while the optional Archive page is disabled.

Since Slice 29 section entries are **content-only**: removed Progress, Timeline and Recent Activity
views, blank Markdown (including one created with no `config`, which stores `{}`),
and empty containers after their tasks are moved through `update_task` are not listed. Each listed section
carries `recovery` — `owned-content` (with `ownedData`; `contentCount`, every row still in the
container; and `separateRestoreCount`, the row restores still needed after the section's own),
`config` (Markdown prose) or `unknown` (a type or config the prototype cannot read as empty) — beside
`cascadeCount`, exactly the rows that `restore_section` brings back. A listed archived container
with a `separateRestoreCount` above zero holds rows archived on
their own: call `restore_section` first, then `restore_task` / `restore_reflection` for each row
entry that becomes ready (a parent task brings back the subtasks archived with it).

`list_archived_projects` needs only `projects.read` and lists archived roots plus archived
workstreams whose ancestors are live across the actor's workspace. It is independent of any
project's Archive page. A root archived with a child appears first; after `restore_project` on
the root, the independently archived child becomes the next listed project. The same recovery
is available to a person under **Settings → Archived projects**.

The matching canonical writes are `archive_project` / `restore_project`, `remove_section` /
`restore_section`, `archive_task` / `restore_task`, and `archive_reflection` /
`restore_reflection`. Project restoration requires an explicit non-archived status; restoring a
section or row restores exactly the members marked as taken down by that operation, leaving
independently archived work archived.

`restore_section` answers `{ section, operation }`. It still needs no receipt to invoke and never
expires — it remains the way back once Undo no longer is — but a restore that changed something now
carries a receipt of its own, so you can take the restore back before undoing the removal beneath
it. A repeat on a live section answers `operation: null` and writes nothing.

### Undo and Redo

Every connection has its own Undo/Redo **history per project**: a stack of its section, shortcut, page, project,
task and reflection writes there, with a cursor. A person's history and every other connection's are separate — you can
never undo someone else's change, and nobody can undo yours.

- `get_operation_history` (`projects.read`, input `{ projectId }`) returns
  `{ projectId, historyId, revision, undo, redo, blockedBy }`. `undo` and `redo` name the next
  action in each direction — `{ actionId, operation, label, expiresAt, blockedBy }` — or `null` at
  either end. An entry's `blockedBy` is that step's own blocker (`{ projectId, title }` of the archived
  project a transition would refuse for, or `null`); the top-level `blockedBy` describes the project.
  `historyId` is `null` until the connection's first undoable write in that project.
- `undo_operation` and `redo_operation` (input `{ historyId, actionId, expectedRevision }`) run
  exactly that action, which must be the next one in that direction. They require only the stored
  action family's grant: `projects.write` for a section, a shortcut placement, an optional
  page or a project's creation, update, archive or reactivation, `tasks.write` for a task,
  `reflections.write` for a reflection. Discovery publishes
  that mapping under `_meta["local.canvas-work-manager/requiredPermissionsByOperationFamily"]`.
  Pass the history's current `revision`: a receipt's, or `get_operation_history`'s if anything
  happened since. The result is `{ direction, actionId, result, summary }`.

Only the newest applied action can be undone and only the most recently undone one redone, so
undo several changes in order. Any new undoable write in the project discards what was waiting to
be redone. An action is available for 24 hours; each history keeps its newest 50.

`remove_section` (`projects.write`) takes only `{ sectionId }` and returns
`{ section, operation, archiveListed }`: an archived-shaped final section snapshot and the receipt.
There is no removal-time policy or destination input; old `policy` and `reassignToSectionId`
arguments are refused. One request archives every live task or reflection owned by that section
with it. Independently archived rows keep their existing markers and recovery steps. A disposable
section may already be absent from storage; the response snapshot is not evidence it remains there.
Undo returns the section between the neighbours it left (Archive Restore appends instead), with
exactly the rows this removal cascaded, while later non-structural edits such as renamed tasks are
kept; Redo re-cascades exactly those rows and refuses rather than sweep in a task added since.
Previously stored version-1 reassign actions remain readable and executable; new task moves use
`update_task` and their own Undo/Redo receipts.

If the remove response was lost, repeating `remove_section` for the same id is still a refusal.
While that removal is still your connection's applied, unexpired action, `section_already_removed:`
names its `historyId`, `actionId`, `expectedRevision` and `expiresAt`, even after a disposable
section was deleted. It performs no second write or activity event. Other actors receive no receipt.
If an `undo_operation` response itself was lost, simply call `get_operation_history`: if the action
now appears under `redo`, the Undo landed. Retrying the same call refuses `history_revision_stale:`
and executes nothing twice.

Refusals are MCP errors whose text starts with a reason token:

| Prefix | Meaning | What to do |
|---|---|---|
| `history_not_next:` | That action is not the next step in this direction | Read `get_operation_history`; undo the newer change first |
| `history_revision_stale:` | The history moved since you read it (or your earlier identical call landed) | Read the summary again, then retry if still needed |
| `history_expired:` | Older than 24 hours | For a removal, `restore_section`, which appends |
| `history_conflict:` | Someone else changed what the action touched; each displayed problem names titles, ids and its repair in words | Follow the stated repair and retry when the text says to, or make the change by hand |
| `history_blocked:` | The project or an ancestor is archived | Restore the named project, then retry |
| `history_unavailable:` | No page can take the section back | Make a compatible page available and retry; Archive may contain retained content |
| `history_retired:` | The action can never succeed again; listed blockers describe current state without retry advice | Read the refreshed history for the next action; repair current content separately if needed |

The `agent-heavy` fixture token's connection does not hold `projects.write`; grant it in
**Settings → AI & Agents** before trying the write tools.

**Grants are checked when a transition runs, not when the receipt was issued.** Unchecking
The stored action family's missing write grant refuses `undo_operation` and `redo_operation` with
text naming that grant and changes none of your work (only the connection's *Last used* time), while
`get_operation_history` keeps working under `projects.read`; checking it again makes the same
action usable for the rest of its 24 hours. A revoked connection can no longer call any tool, so its
history is simply unreachable — the section, rows and other people's work are untouched. Histories
are stored in the same `data.json` as the work they change, so they survive a host restart and a
fresh connection with the same token sees them; Archive, not history, is the durable route for
retained notes and cascaded rows. A stdio
child reloads that file on every call and owns it only for that call: while the HTTP host runs on
the same file every stdio call is refused, so use HTTP beside the host, or stop the host first
(Slice 33's `mcp-acceptance` runs them one after the other).

Task create/update/complete/archive/restore results are `{ task, operation }`; reflection
add/archive/restore results are `{ reflection, operation }`. A normalized no-op carries
`operation: null`. A write-only connection can chain transitions from the create receipt and each
transition's returned `summary` without calling `get_operation_history`.

### Reflections

Slice 25.7 adds `get_project_journal` (`projects.read`, `tasks.read` and `reflections.read`). It
returns the root-wide newest-first reflection feed across Home, the Reflections page and nested
work canvases, with each entry's canonical origin. A subject-linked entry retains only its task or
workstream ID in the write; the journal resolves the current name, status, archive state and
breadcrumb when the caller has the declared read grants. A subject can therefore remain visible
after its work is reopened or archived. The separate completed-work picker is a page/API read,
not another MCP tool, and the journal does not require the Reflections tab to be enabled.

For an archived root the journal answers `items: []` and `hiddenItemCount`, how many entries a
restore would bring back (reflections under work archived in its own right are not counted); a
live root's answer has no `hiddenItemCount`.

### Shortcuts

Slice 25.4 adds three placement tools. A shortcut sits on a project's **canonical page**: a root's
Home or, since Slice 65, a workstream's Work canvas. A root's optional pages never take one.

- `list_section_shortcuts` (`projects.read`) lists a canonical page's placements with source
  project, page, section and breadcrumb identity, plus availability; it returns no task or
  reflection rows. `pageId` is optional and defaults to the project's canonical page.
- `add_section_shortcut` (`projects.write`) places a read-only reference to a source section in
  the same root tree — the root's pages or any workstream at any depth, ancestors and siblings
  included, but never the destination page itself. It accepts the same optional zero-based
  `position` in the canvas's combined section/shortcut order; omission appends. It answers
  `{ shortcut, operation }`. Read a workstream's Work page id with `list_project_pages`.
- `remove_section_shortcut` (`projects.write`) deletes only the placement; the source section and
  its rows remain. It answers `{ shortcutId, projectId, pageId, operation }` — there is no
  placement left to return.

Both record in the **destination** project's history — the root for Home, the workstream for Work
— never the source's, and their Undo and
Redo write the placement only: the source section, its configuration and its rows are never
written, so an edit to the source is not a conflict for a placement action. Putting a placement back
does check the source against §27's rules — same root tree, not the destination page itself — so a
source that has gone or moved out of the tree refuses. Undoing a removal puts
the same placement id back between the same neighbours, including when the source has since been
archived or hidden — it returns as the unavailable placeholder rather than unarchiving anything.

The source content still uses its own grant. For example, discovering a Task List shortcut does
not grant `tasks.read`; call `list_tasks` with that permission to read the source rows.

A move to another root (`update_project` with a new `parentProjectId`, or its Undo or Redo) is
refused while any placement has exactly one end — its canvas or its source — inside the moving
workstream's subtree. The refusal names each placement; remove it and retry.

Once a root has more than one canvas, **where a write lands** stops being a single answer, so
say it:

- Nothing named — the project's canonical canvas takes it: a root's Home, a workstream's work
  canvas.
- `pageId` named — it lands there, provided that page holds that kind of section. A Reflections
  page holds only a reflections container; Todos and Archive hold none, because they project rows
  they do not own. A page that does not take it is a refusal, never a quiet fallback to Home.
- `sectionId` named — that exact container, and it must agree with any `pageId` also given.

`list_sections` takes an optional `pageId` for the same reason. Without one it answers with the
whole project, grouped by page.

### Run the integrated page workflow

For the multi-page showcase, seed `nested-projects` and open the root Home or a nested work canvas
in the browser. Over Streamable HTTP, use the same fake Claude token to create/update/complete a
nested task, add and remove a shortcut on Home or a Work canvas, attach a subject-linked reflection, archive and restore
the task, and toggle an optional page. The open browser surface receives each committed write through
the host event stream; verify each result with its canonical read rather than treating a projection as
another copy of the row. Page toggles likewise appear only after the host has persisted the setting and
the browser has reconciled fresh page context.

In **Settings → AI & Agents**, remove `tasks.read` from Claude and call `get_project_todos`. The
response is an MCP tool error with the exact missing-grant message
`connection "agent-claude" is missing permission "tasks.read"` and no partial structured content.
Restore the grant before continuing. A read-only Cursor token can query its permitted project/task
data but cannot perform writes; the revoked fixture token is refused at authentication.

### Write the daily digest

`write_daily_digest` replaces Home's daily digest with one to six lines (each 1–300 characters) and
needs the **Write daily digest** grant (`digest.write`), which no connection holds by default.
Read `get_dashboard_context` first, then write. Home shows the agent's lines with "Written by
&lt;connection&gt;, &lt;time&gt;" for 24 hours; after that, or with none, the built-in summary returns
([decision](../decisions/2026-12-agents-write-the-daily-digest.md)).

### Important file-store limitation

One process writes a data file at a time. The host holds the file's owner record,
`<data file>.owner`, for as long as it runs; a stdio process holds it only during each tool call.
While `pnpm dev:host` runs on the same `data.json`, every stdio tool call — reads included,
because authentication may stamp `lastUsedAt` — returns a tool error like:

```text
data_file_in_use: C:\…\.prototype\data.json is owned by http-host pid 12345 since 2026-09-29T10:00:00.000Z; stop the host, or use its HTTP MCP endpoint. if pid 12345 is not a Canvas Work Manager process, delete this file: C:\…\.prototype\data.json.owner
```

The stdio process stays connected, still lists its tools, and its next call after you stop the
host succeeds and sees everything the host wrote. Use the HTTP endpoint whenever the host is
running. Two stdio clients on one file take turns: a call behind another client's call prints
`canvas-work-manager stdio waiting for data file owned by stdio pid <pid>` to stderr, waits up to
5 s, and then returns a `data_file_in_use:` tool error — retry it. `pnpm prototype:reset` and
`pnpm prototype:seed` are refused the same way while anything owns
the file. A host started while another process owns the file prints
`prototype-host waiting for data file owned by <kind> pid <pid>`, starts as soon as that owner lets
go, and otherwise exits after 5 s with `prototype-host failed to start … — data_file_in_use: …` —
which is also what a second `dev:host` on the same file does. For isolated experiments, point each transport at a separate
`CWM_DATA_FILE`.

A process that is killed outright leaves its record behind; the next process to start reclaims it
automatically once the recorded pid is dead. If Windows has reused that pid for an unrelated
program, the refusal names the owner file — delete it by hand
([why](../decisions/2026-09-one-writer-per-data-file.md)).

**§62's live updates are a property of the HTTP transport.** The browser and the HTTP MCP
endpoint share one process, so an agent's write over `/mcp` appears in an open page within a
second. A stdio process owns a separate store and cannot reach the running host's event
stream. With the host running, a stdio call is refused rather than written behind the open UI's
back. Use HTTP whenever the UI is open
([why](../decisions/2026-08-live-updates-are-http-only.md)).

## Verify and troubleshoot

The repository's real-client check lists tools, creates a task, and inspects the file over
both transports:

```powershell
pnpm --filter @cwm/prototype-host mcp-acceptance
```

§62's own check opens `GET /prototype/events`, completes a task through a real MCP client,
and asserts the frame arrives within a second *and* that the write is already readable when
it does:

```powershell
pnpm --filter @cwm/prototype-host live-acceptance
```

- `401 unauthorized`: the token is missing, unknown, or its connection is revoked.
- Tool result names `tasks.write` (or another grant): the token is valid but lacks that
  permission. Change it in Settings → AI & Agents.
- `403` before protocol negotiation: the Host or browser Origin is not localhost.
- Stdio exits immediately: `CWM_MCP_TOKEN` is absent, or the configured command/path is
  wrong. Protocol data is stdout-only; diagnostics appear on stderr.
- `data_file_owner_unavailable:`: the owner file could not be published and no owner was found
  — a filesystem that refuses hard links, or a Windows file stuck pending deletion. Retry; if it
  persists, check the directory is on a local NTFS or POSIX filesystem.
- The host exits with `data_file_in_use:`: another process owns the data file — usually a second
  host, often an orphaned `node` child of an earlier `dev:host`. Stop the named pid.
- Tool result starts `data_file_in_use:`: another process owns the data file. The message names
  it and what to do — for `http-host`, stop the host or use its HTTP endpoint (see
  [Important file-store limitation](#important-file-store-limitation)).
