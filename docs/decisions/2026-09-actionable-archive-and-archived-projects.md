# Actionable Archive and archived-project recovery

## Question

Which archived items should root Archive show now, and how does someone recover an archived
root when its own page is unavailable?

## Options tested

- Keep blocked descendants and live content hidden by an archived project in Archive with
  explanatory rows.
- Show only currently restorable archived items, highest ready owner first; recover archived
  roots and independently restorable subprojects from workspace Settings.
- Cascade project restoration or store a separate Archive collection.

## What we learned

The canonical records and restore writes already know ownership and current ancestry. A blocked
descendant is not an action the person can take, while its highest archived owner is. Restoring
that owner may expose independently archived children as the next actions without changing their
markers. An archived root cannot be recovered from its own optional Archive page alone. The
workspace needs a project recovery read that works regardless of page toggles.

## Current decision

Slice 44 makes root Archive a ready-only, parent-first projection. It lists archived projects,
sections, tasks and reflections only when their canonical Restore can run structurally now.
Archived projects suppress descendants, archived sections suppress owned rows, and archived tasks
suppress archived subtasks. It omits live content merely hidden beneath an archived project.
`sectionRecoveryOf` still decides whether a section holds meaningful content, including a
container holding only independently archived rows; the new structural test decides whether it
can be restored now. Listed entries keep their origin, cause, cascade and separate-restore
metadata. Canonical writes recheck blockers at commit time.

`GET /api/archived-projects` and `list_archived_projects` expose one workspace-scoped read under
`projects.read`: archived roots and archived subprojects whose ancestors are live. Settings at
`/settings/archived-projects` displays it independently of project navigation and the optional
Archive page. Restore requires an explicit non-archived status and calls the existing project
write under `projects.write`; there is no project cascade, new persistent collection or new
restore endpoint. Read and write refusals stay distinct.

**Amended, 2026-09-27 — Slice 47's stale-list pause and recovery focus.** After a refused
Restore, or one whose write committed but whose re-read failed, the retained list offers Restore
again only after a successful read of that same list. On the root Archive the error persists
through quiet live re-reads and through Retry, which is itself quiet when a list is on screen, so
the error and Retry stay visible; a reconnect's non-quiet read shows loading while Restore stays
paused, and a prototype reload clears the list and error, even with a Restore pending. A later failed read keeps a "Restore
succeeded" error, so the committed write stays reported, and replaces any other, so a failed Retry
visibly ran; a read superseded by a newer one never repaints. The
pause disables Restore without the archived-project "Reactivate" note, and a sub-project's
"Restore as" select shows the status Restore will send. In Settings, when Restore or Retry owned
focus and focus is lost once it settles, focus moves to Retry while an error blocks the list;
otherwise, after Restore, to the enabled status selector now at the restored row's place (the next
row, a revealed child or the previous row) and, after a successful Retry, to the first enabled
status selector; otherwise to the page heading. A later row's Restore is not a target, since it
stays disabled until a status is chosen. Focus the person moved elsewhere during the request is
left alone.

**Amended, 2026-11-04 — Slice 79: one restore choice, Active preselected (user decision, Open
question 2 (a)).** Archive's workstream rows and Settings › Archived projects now restore through
one shared `RestoreStatusChoice`: "Restore as" over the restore statuses in one casing (Planning,
Active, On hold, Completed), then Restore, named `Restore <project>`. Every row preselects
**Active** and shows it before the press, so the status is still explicit, not guessed; Settings'
"Choose status" is gone and a later row's Restore is enabled too, which retires the rule above that
it "stays disabled until a status is chosen". While its restore runs, the row's Restore reads
"Restoring…", is `aria-disabled` and keeps focus; the other rows are disabled. Settings' focus after
a restore, Restore's or a successful Retry's, now lands on the restore choice (its status) of the row
at the restored row's place, the next row, a revealed child or the previous row, and on dismissing the
toast likewise, else the heading. The header's status choice in More is a status control, not a
restore control, and keeps its own casing. §23 and §31 are corrected to say so.

**Amended, 2026-11-04 — Slice 79: the hidden count (user decision, Open question 7).** Live work
hidden by an archived root is still omitted from that root's reads, as above; its Todos and journal
reads now say how much is hidden through an optional `hiddenItemCount` (the rows a restore would
bring back, never the rows), so the pages can say "Restore to view N hidden todos." instead of a
false empty sentence. Archive's own list is unchanged. See
[archived pages are read-only](2026-11-archived-pages-are-read-only.md).

## Confidence

High for the structural eligibility and no-cascade rule because the projection is based on
canonical records and the write still validates current state. UI discoverability depends on
continued browser use.

**Amended, 2026-11-04 — Slice 79 review: Settings' focus after a restore, corrected.** The Open
question 2 amendment above says a restore moves focus to the next row's restore choice. That holds
for a failed restore and for dismissing the toast. A successful restore, from Restore or Retry,
first focuses the toast's **Open it**, as since Slice 74; dismissing the toast then moves focus to
the restore choice of the row at the restored row's place, else the heading. §23 says the same.

## Revisit when

Real use shows a ready action missing from either surface, recovery steps remaining unclear after
restoring an owner, or workspace Settings becoming too dense for many archived projects.

**Amended, 2026-11-06 — Slice 80.** Both surfaces' rows say "Comes back with N workstreams" when a
restore brings a [group](2026-11-cascading-project-archive.md) back, and their toasts count it from
the response. The status a person chooses here is the owner's alone; the group returns as it was.

**Amended, 2026-11-14 — Slice 81.** A row's "Origin: …" reads as a path, "Home renovation › Legacy
attic › Work canvas", every project on it a link and the page a link where it can open and does not repeat the project's
link (a workstream's Work canvas with no section is text), written with
the breadcrumb's inline variant: content links in the sentence, no landmark, nothing current, and
text-sized on touch under WCAG 2.5.8's inline exception (Q14 (a), W2-030, `note-2026-10-15-004`).
See [one navigation tree](2026-10-one-navigation-tree.md).

**Amended, 2026-12-02 — Slice 82.3 (R3.4, R3.5; C82-CL-04, C82-CL-17).** Settings' restore toast offers **Go to
it** (still `data-restore-open`, and still where focus goes after a keyboard restore) and **Undo**, through a
page-provided project history ([one toast with Undo](2026-10-feedback-is-one-toast-with-undo.md)). The archived
banner's button names the project it restores, "Restore Home renovation", when that is not the page's project;
the accessible name is unchanged.

**Amended, 2026-12-02 — Slice 82.3 (R4.3; Gate 1 L7-009; Open question 2 (a)).** The two homes stay, and
each says where the other is by name. Archive's intro ends "Archived whole projects, and workstreams too,
are also in" and a link, **Settings › Archived projects**; Settings' intro says "Archived sections and tasks
are only in their project’s Archive, under More › Open archive." Whether this answers "one understandable
answer to where archived things go" is the user's to confirm at Gate 2. *Confirmed, 2026-12-02:* the user passed Gate 2 and
confirmed that this closes Gate 1 L7-009.
