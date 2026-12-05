# The activity feed composes its line; `summary` stays a log line

**Question**

`docs/decisions/2026-08-activity-summary-ownership.md` predicted, in Slice 5, that Slice 13's
feed would compose §57's card from the event's structured parts rather than render its stored
`summary` — and asked to be revisited here, with a second question attached: *if the feed
never reads `summary`, is it still worth writing?*

This is that revisit.

**Options tested**

- *Render `summary` directly.* Tried first, in the Slice 13 plan's first draft, and caught in
  review as a contradiction with the earlier entry. It is also visibly wrong: a task renamed
  after an event was recorded keeps printing its old name in the feed forever.
- *Compose in the UI from `action` / `entityId` / `projectId`.* Rejected: three callers (the
  section, the dashboard tile, and Slice 14's tools) would each join events against projects
  and connections, fetching collections they otherwise have no use for.
- *Compose in the domain, into a resolved feed entry.* Adopted.

**What we learned**

The earlier entry was right, and for the reason it gave. §57's card shows actor, verb, entity
title, project name and time as **separate elements**, and a single pre-rendered string
cannot produce that layout. Resolving in the domain also put the fix in one place: the
`ActivityFeedEntry` reads the entity's title *now*, so a rename is reflected everywhere the
feed appears.

Building it surfaced two things the plan had not:

- **Not every event has every part.** `agent_connection.updated` and `.revoked` belong to no
  project, and a section has no title of its own — §31's frame heads it from the *registry's*
  display name, which is a UI concern the domain has no business guessing. So `entityTitle`
  and `projectName` are both optional, and the card degrades rather than showing a gap.
- **The verbs cannot be enumerated.** §57 names no action list and `ActivityActionSchema` is
  deliberately an open string, so the feed de-snake-cases whatever it is handed
  (`task.completed` → `Completed`) rather than keeping a closed map in step with every later
  slice.

**Current decision**

- `ActivityFeedEntrySchema` = the event's own shape + `actorName` (required),
  `entityTitle` and `projectName` (both optional). `ActivityService.list` returns these.
- The UI renders the entry's parts. Nothing in `apps/web` reads `summary`.
- **`summary` is kept**, and the earlier entry's open question is answered: it earns its
  place as the human-readable line in `data.json`, which §14 says people open by hand. It is
  explicitly *not* what the UI renders, and a domain test asserts both at once — the frozen
  summary naming a task's old title while the resolved `entityTitle` names its new one.
- The card shows a **date as well as a time**, though §57 draws only `11:32 AM`: Slice 11
  learned this the expensive way when overdue rows printed the due time and five-day-old work
  all read as "23:00" tonight. A feed is mostly history.

**Confidence**

High. The staleness problem is demonstrated by a test rather than argued about, and the
optional fields are forced by the slice's own data.

**Revisit when**

*Answered by Slice 16.* Events now arrive over SSE, and the answer was the re-fetch: a frame
is a notification, not a payload, so `ActivityStore` re-asks `activity.list` and gets fully
resolved entries exactly as before. The frame carries `{ type, entityType, entityId,
projectId }` — the two extra fields are for *routing* (which store cares), never for
rendering, so nothing about this entry's composition rule changed.

Revisit if the feed ever needs to render an event the host cannot resolve on re-read, or if
the re-fetch per frame becomes too chatty for a busy agent — at which point the answer is
coalescing in the store, not a fatter frame.

**Amended, 2026-09-18 — Slice 36.** The first revisit condition is now real: Undo of a task or
reflection creation deletes the event's canonical target. `ActivityFeedEntry` therefore carries
the event's required historical context. The domain still prefers current entity and project names
when available, but falls back to the captured labels when they are gone; the UI composition rule
and the live-frame re-fetch rule stay unchanged
([decision](2026-09-historical-activity-identity.md)).

**Amended, 2026-09-23 — Slice 42.** A project-targeted event about an absent project uses its
captured target label as `projectName` only when the event's own `projectId` is that same id. A
task event that happened inside an absent project does not borrow that label. The Activity
lifecycle anchor establishes when the project may be absent; composition still uses structured
context rather than `summary` ([project creation history](2026-09-project-creation-history.md)).

**Amended, 2026-12-04 (Slice 84, R5.1; Open question 3 (a)).** One exception: an event whose action starts
`project.section_` renders its stored `summary` ("Added the Lighting jobs section"), with the project after it. Such
events record against their project ([section activity](2026-08-section-activity-targets-the-project.md)), so the
composed line quoted the project's name as if it were the target. The summary is the section's name at write time,
which is honest history for a section that may since be removed or renamed, as history labels already are. Every other
action keeps its composed line. No contract changed; an agent reads the same summary it always did.
At the slice's review (Step 6), the exception widened to the two other kinds of event that record against their project
for the same reason: a page toggle (`project.page_`, "Enabled the Reflections page", not "Page enabled “Kitchen”") and a
shortcut (`project.shortcut_`, "Added a shortcut to Markdown (Garden)").

**Amended, 2026-12-04 (Slice 84 Gate 2 and real use).** The user passed Gate 2, which confirms the summary rule for section, page-toggle and shortcut events. Real use added one composed-verb exception: a task removal's Undo and Redo (`task.task_archive_undone`, `_redone`) read "Task removal undone" and "Task removal redone", as their toasts say Removed ([Slice 84](../roadmap/completed/84-vocabulary.md), `a8253dc`).
