# A document is repaired on load where an invalid state has one right valid form

**Question**

C82-CL-19 (Slice 82.3): on Legacy attic, the live Legacy shelving could be reached only by its URL.
Live work under an archived ancestor is hidden from every list and refused by every write
([reactivating under an archived ancestor](2026-09-reactivating-under-an-archived-ancestor.md)). Since
Slice 80's [group archive](2026-11-cascading-project-archive.md) takes the whole live subtree, no write
produces that state, but the `nested-projects` seed held it and an older document can too. Slice 82.3's
Open question 1 offered four answers: (a) a new domain read, host route and gateway method so the tree
could draw the hidden rows; (b) change the seed; (c) leave the record open by decision; (d) list hidden
work on Archive through a new query member. The user asked why the archive does not simply cascade, as
a task list's does, and whether a general handler for invalid states that still need handling would
make sense.

**Options tested**

- *(a) A read that finds hidden live work:* rejected. It builds three layers of API around a state the
  product can no longer produce, so that a person can see work that every write still refuses.
- *(b) Fix the seed only:* rejected on its own. The trap would leave the seed, but an older document
  could still hold it, with nothing to bring it back.
- *(c) Open by decision* and *(d) Archive lists hidden work:* rejected for the reasons the plan gives
  (the stop rule; a contract change, and live work listed beside archived items).
- *Repair on load, and fix the seed:* chosen by the user on 2026-12-02, as a new option replacing
  (a)–(d). The seed shows the state as the product now makes it, and any document that still holds the
  old state is brought to that form when it is read.

**What we learned**

The integrity check already separates two kinds of bad state: one with no single right answer (a
missing reference, a duplicate id), which only a reset can fix, and one where the product's own rule
says exactly what the valid form is. Live work under an archived ancestor is the second kind: the
cascade decision says what a group archive leaves, and the marker records enough for a restore to undo
it. Treating that as a refusal, or building reads around it, both cost more than writing it down once.

**Current decision**

- `repairDocument` in `packages/repositories/src/document-repair.ts` runs a list of named rules,
  `DOCUMENT_REPAIR_RULES`, over a parsed document. Each rule is **pure** (an untouched document comes
  back as the same object) and **idempotent** (its output has nothing left for it to repair), and
  reports each record it changed.
- **It runs only where a document is loaded**: the store's constructor (`JsonDataStore.load`, the
  `InMemoryDataStore` tests and fixtures use) and `replaceActiveDocument` (the development panel's seed
  swap and reset). Each loads through parse, then repair, then `validateDocumentIntegrity`. A commit is
  **not** repaired: a unit of work that leaves an invalid state is a domain bug, for the domain's own
  guards (and the integrity check, for what it covers) to surface, and a repair there would hide it and
  change work no caller named, with no history or Activity to say so. This rule's state is not an
  integrity failure, so a commit that left it would be stored as written and repaired on the next load.
- **A repaired document is not written back on load.** Loading stays read-only: starting the host or
  opening a file changes nothing on disk until someone writes, and a write outside a unit of work would
  bypass the store's one persist path. The repair is cheap and idempotent, so each load repairs it
  again, and the next commit writes the whole document, repairs included.
- **The first and only rule, `live-workstream-under-archived-ancestor`:** a live workstream under an
  archived ancestor is archived and carries `archivedWithProject` exactly as the Slice 80 cascade sets
  it. Its owner is the nearest archived ancestor that is itself unmarked (a marked ancestor's owner is
  further up, and the integrity check requires the marker to name it). Its recorded status and
  completion time are its own, so restoring the owner brings it back as it was. The whole live subtree
  under that ancestor is repaired, and a workstream under an ancestor archived in its own right comes
  down with that ancestor, as the cascade's walk stops there. `updatedAt` is left alone, as
  `markArchivedWith` leaves it; no history action or Activity line is written. A live project that
  already carries a marker is malformed in another way and is left for the integrity check to refuse.
- **The seed is fixed:** `nested-projects`' Legacy shelving is archived with Legacy attic, marked
  Active, so restoring the attic brings it back. Every seed needs no repair, which a test asserts.
- Tests that cover the domain's guards on hidden live work keep building that state in-test, straight
  through the repositories, as an older document would hold it.
- The tree, the gateway and the host gain nothing for this. Slice 82.3's R4.2 is replaced, not built.

**Confidence**

High that a state with one right valid form should be repaired rather than refused or worked around.
Medium on where the line falls for the next rule: a rule belongs here only when the product's own
decision says what the valid form is; anything else stays an integrity failure with a reset hint.

**Revisit when**

A later backlog slice combs the code for other states the domain or the web handles defensively that a
repair rule could make simpler, and applies those refactors (the user asked for it on 2026-12-02). Also
when a repair would need to write history or Activity to be honest, which this rule deliberately does
not.

## Amendment — 2026-12-03, Slice 82.4: a repaired state is also an integrity failure

The comb this entry's *Revisit when* named found that the guards and reads around live work under an
archived ancestor were still needed only because the integrity check accepted the state at commit. It
now refuses it: `validateDocumentIntegrity` fails "project X is live under archived project Y" (one
hop, since a live parent is checked against its own). On load the repair runs first, so a document
holding the state still loads; at commit, a write that left it fails as the domain bug it would be. No
write produces it (each path was traced in Slice 82.4's plan review).

This replaces two bullets above. A commit that left the state is **refused**, not stored as written.
Tests no longer build the state through the repositories; a fixture that wants work under an archived
project archives it the way the product does (a group archive), or loads an older document through a
store, which repairs it. And the rule for the next repair rule is now a pair: a state a rule repairs
is one the integrity check refuses, so the domain and the web carry no code for it.

With that, the domain lost `archivedAncestry`, the ancestor walks in `assertProjectWritable`,
`ProjectService`'s create, reparent and reactivation check, the history's parent conflict,
`restoreEligibility` and `ReflectionService`, and the web lost the banner's "inside an archived
project" sentence. Every read answers from a project's own status, or its parent's.
