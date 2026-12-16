# Why repositories exist

## The problem it solves

The domain must be liftable into an MVP that stores data in Postgres through Supabase
(§72, §74), and the prototype must store it in one JSON file so that changing a data shape
costs nothing (§14). Both are true at once only if the domain talks to *interfaces* and the
JSON store is the one thing that knows a file exists (§13). The package also has to make
"persist at operation boundaries, not per property write" (§15) something a service cannot
get wrong.

## Forces

- **The whole workspace fits in memory.** A prototype workspace is kilobytes; loading it
  once and validating it whole on every commit is affordable and catches far more than a
  per-row check would.
- **Two writers can race** — the browser and an MCP client share one host — and a
  half-applied operation must never persist. Separate *processes* can race too: the host, a
  stdio MCP process and the seed and reset commands each hold their own copy of the file.
- **A crash mid-write must not corrupt the file.** Temp-and-rename is atomic on the
  platforms this runs on.
- **Nothing may be deleted casually.** Canonical references remain strict. Missing task or
  reflection Activity targets require complete matching captured historical identity.

## The shape, and the alternatives rejected

**One `DataStore` with a queued unit of work.** `unitOfWorkFor` queues operations so
that provisional state is invisible to readers until commit, a stale or outside write is
rejected, and persistence happens once. Rejected: per-repository `save()` calls — §15
names that as the thing to avoid, and Slice 12 showed why the queue matters: a
`reload()` that merely asserted "no unit open" would have swapped the document under a
unit that had been queued but not yet started. `replaceActiveDocument` therefore runs
*through* the lock, not around it.

**Document integrity at commit, not only at load.** `validateDocumentIntegrity` re-parses
the whole document and checks references, uniqueness and workspace scope, and — since the
archive phase — the ownership invariants: every row's section exists, belongs to its
project and holds its kind; a live row is never in an archived section or under an
archived parent; a parent and child share a section; every archive marker names an
archive still in progress; and, since Slice 80, a project's `archivedWithProject` marker names an
archived, unmarked ancestor through a chain carrying the same marker. Rejected: leaving invariants to the write path — the document
that produced friction note `note-2026-09-01-002` was written by a correct write path and
was still wrong.

**Repair on load, never at commit (Slice 82.3).** Some states the product can no longer produce
still arrive in a document, and a few have exactly one valid form the product's own decisions
describe. `repairDocument` runs a list of pure, idempotent rules over a loaded document before the
integrity check, so such a document is read as the product would have written it. Only load paths
repair: a commit that produced an invalid state is a bug to surface, not to fix silently, so the
integrity check refuses every state a rule repairs (Slice 82.4). That pairing is the point: the
domain and the web can treat the state as impossible and carry no code for it. Rejected: a
read in every layer that finds the state and shows it, which builds API around work every write still
refuses ([decision](../../decisions/2026-12-invalid-states-are-repaired-on-load.md)).

**Query semantics are defined once, in the interface's contract.** Filters combine with
AND, an empty array matches nothing, `includeArchived` is opt-in, and archived rows are
excluded by default ([decision](../../decisions/2026-08-repository-query-semantics.md)).
The JSON implementation is the reference; a Postgres one would have to match.

**Deletion exists only for safe disposable sections, safe add Undo, the Redo of a disposable
removal, safe task/reflection Add Undo, the inverse of a first page enable, shortcut placements and
history actions.** A section's `remove` seam is used only after
`SectionService` settles owned rows, checks whether content needs recovery, and verifies no
canonical task, reflection or shortcut still refers to the section — or, for add Undo, when the
added section is unchanged and no row, cascade marker or shortcut references it; Redo of a deleted
removal re-checks the same references. An optional page is deleted only by `revertPageAdd`, and only once the record is
still the one its enable created and no section or placement names it — the integrity boundary is
unchanged, so a removal that left a reference rolls back
([decision](../../decisions/2026-09-optional-page-operation-history.md)).
Actions are deleted by pruning and by a new write discarding
a redo branch; nothing references an action, so nothing can dangle. Histories are never deleted.
Integrity remains strict, and old tombstones are not purged
([decision](../../decisions/2026-09-disposable-removal-and-immediate-undo.md),
[retention](../../decisions/2026-09-operation-history-retention.md)).

**Activity identity is historical, not a canonical reference.** Undo Add may remove its task or
reflection only after the domain checks all real dependents. Earlier events remain valid because
they carry matching captured target and project/root identity; other missing targets and missing
history owners still fail whole-document validation
([decision](../../decisions/2026-09-historical-activity-identity.md)).

**A retired section type is refused at load, not coerced.** Rich Text and Sub-Projects are
refused in `sections` and in snapshots that could recreate a section. The refusal names reset
or reseed, as does a schema-version mismatch; local files are disposable
([decision](../../decisions/2026-10-prototype-data-is-disposable.md)).

**A history's integrity is checked across collections, not inside one schema.** "One history per
actor and project" and "an action's order is within its history's high-water mark" need two
collections, so they live in `validateDocumentIntegrity`; the contract keeps only what one object
can assert ([decision](../../decisions/2026-09-operation-history-scope.md)).

**One advisory owner record per data file, not a lock service.** Every writing entrypoint
publishes `<data file>.owner` by `link` before it loads, and a second one waits at most a bounded
time — or not at all, for the commands and for a stdio call behind a host — and is then refused
with the owner named. Rejected: the documented "do not run them together" rule it
replaces, which failed silently as a lost update; OS file locks, which differ across Windows and
POSIX and cannot say who holds the file; and reclaiming a dead record by plain unlink, which lets a
slow reclaimer delete a fast one's fresh record
([decision](../../decisions/2026-09-one-writer-per-data-file.md)). It is disposable with the JSON
store (§71), and entrypoints, not the store, decide when to hold it.

**An `InMemoryDataStore` beside the `JsonDataStore`.** Same base, no disk — what every
domain, tool and host test runs on.

## Consequences

- Every domain operation is atomic and validated, for free.
- A read inside a unit of work sees provisional state; a read outside sees the last
  commit. Live frames are held until commit for the same reason (the host's hub).
- A stale `data.json` fails at load with the schema-version message rather than half
  way through a session; `pnpm prototype:reset` or reseeding is the remedy.
- The whole document is cloned and validated twice per unit of work. Fine on a JSON
  document; it is why rows keep `projectId` beside `sectionId` rather than joining.
- Two processes cannot hold divergent copies of the file at once: a writer is refused with
  `data_file_in_use:` while another process owns it, so a stdio call is refused while the host
  runs ([guide](../../guides/mcp-setup.md#important-file-store-limitation)). A hard-killed owner
  leaves a record that the next acquirer reclaims; a reused pid needs the named file deleted by hand.
  A record from another host is reclaimed at once when the hosted host acquires, so a redeployed
  container sharing the disk starts (Slice 87). Local acquirers keep the pid check only.

## Decisions that shape this system

- [The Sub-Projects section is retired; Work is the hierarchy surface](../../decisions/2026-10-retiring-the-sub-projects-section.md)

- [One writer per data file](../../decisions/2026-09-one-writer-per-data-file.md) — the owner record, its wait, refusal and nonce-guarded reclaim

- [How repository queries combine and compare values](../../decisions/2026-08-repository-query-semantics.md)
- [What undo means for an archived row](../../decisions/2026-09-what-undo-means-for-an-archived-row.md) — the integrity invariants
- [Container sections own their rows; view sections own nothing](../../decisions/2026-09-sections-own-their-data.md) — `sectionId` references
- [A section removal commits one scoped, expiring Undo record](../../decisions/2026-09-section-removal-undo-records.md) — the payload-not-resolved rule (records became history actions in Slice 35)
- [Undo and Redo follow one history per exact actor, per owning project](../../decisions/2026-09-operation-history-scope.md) — one history per key, strict project reference
- [One explicit write is one history action, kept for 24 hours and at most 50 per history](../../decisions/2026-09-operation-history-retention.md) — why actions delete routinely and histories never
- [Applied-state checks and an archive generation replace supersession; unrepairable actions retire](../../decisions/2026-09-operation-history-retired-actions.md) — the captured-generation integrity rule
- [A recorded Restore is a new action, and a shortcut action owns only its placement](../../decisions/2026-09-section-restore-and-shortcut-history.md) — the same generation rule now covers `section.restore`
- [A workstream's Work canvas takes shortcuts the way a root's Home does](../../decisions/2026-10-work-canvas-shortcut-destinations.md) — integrity accepts a placement on its project's canonical page and refuses any other
- [Disposable removal and immediate canvas Undo](../../decisions/2026-09-disposable-removal-and-immediate-undo.md) — the canonical-reference gate before section deletion
- [Task and reflection writes join operation history](../../decisions/2026-09-row-operation-history.md) — task/reflection removal seams used only after Add-Undo preflight
- [Activity identity survives removal of its task or reflection](../../decisions/2026-09-historical-activity-identity.md) — the bounded missing-target integrity exception
- [Schema version 5 converts Activity identity explicitly](../../decisions/2026-09-schema-version-5-conversion.md) — historical cutover; older files now require reset or reseed (Slice 66)
- [Schema version 6 converts Rich Text to Markdown and retires it](../../decisions/2026-10-schema-version-6-markdown-conversion.md) — integrity refuses a retired section type in sections and recreating snapshots
- [Optional pages are created on first enable](../../decisions/2026-09-optional-pages-are-created-on-first-enable.md) (amended in Slice 38) — the one page removal seam
- [Undoing a first enable deletes the page it created; undoing a toggle moves one boolean](../../decisions/2026-09-optional-page-operation-history.md) — `ProjectPageRepository.remove`, used only after first-enable Undo's preflight
- [Project creation belongs to the created project's history and can be recovered at its URL](../../decisions/2026-09-project-creation-history.md) — `ProjectRepository.remove`, independent anchors bound to the exact creator identity
- [A document is repaired on load where an invalid state has one right valid form](../../decisions/2026-12-invalid-states-are-repaired-on-load.md) — `repairDocument`'s rules run before the integrity check on load paths, never at commit
- [Agents write the daily digest](../../decisions/2026-12-agents-write-the-daily-digest.md) — `DailyDigestRepository`, one per workspace, and its integrity rule

## Spec sections

§13 repository interfaces · §14 local prototype storage · §15 JSON persistence behaviour
· §74 repository migration · §76 reset.
