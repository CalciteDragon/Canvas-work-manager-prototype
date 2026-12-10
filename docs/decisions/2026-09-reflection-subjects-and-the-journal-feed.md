# Reflection subjects and the root journal feed

## Question

How should a reflection name the completed work it is about, and how should a root Reflections
page show entries that are owned by several canvases while keeping the existing container model?

## Options tested

- Resolve task and subproject names in every canvas entry. Rejected: ordinary canvases would need
  another whole-tree read and broader read grants just to show a marker.
- Copy or move entries into the Reflections page. Rejected: a reflection has one canonical
  owning container, and a derived page must not create a second copy or a second editor.
- Require the subject to remain completed forever. Rejected: reopening work must not erase its
  history or change the stored association.
- Revalidate a stored subject on every reflection edit. Rejected: editing a title or body after
  the subject is reopened or archived would make historical data impossible to maintain.
- Return detailed refusal reasons to every actor. Rejected: a write-only agent could use the
  error class or status as an existence oracle for task and subproject IDs.

## What we learned

The stored contract needs only a discriminated `{ kind, id }` subject. Eligibility is an
assignment-time rule: the subject must be currently completed, live, visible and in the same
root tree. The reflection keeps that ID when the subject is reopened or archived. The
repository-integrity check is intentionally narrower — it verifies that the referenced task
exists or that the referenced project is a subproject — so a legal reparent is not turned into a
load-time document failure.

The page is a projection, not a new owner. `ProjectJournalService` aggregates Home, the
page-owned Reflections container and descendant work canvases, carries a canonical origin for
each entry, and resolves a retained subject with its current state when it is still in the root
tree. A subject that leaves the tree keeps its stored historical link but has no resolved view.
The page composer writes to its single page container; ordinary canvases display only a neutral
linked marker. The completed-work picker is a separate read model and excludes incomplete,
archived, hidden and foreign work.

The 25.8 browser/MCP pass used the root's general entry, a completed task and a completed nested
subproject, then reopened one subject. The root feed retained the linked entry and displayed its
current state; the composer wrote to the page-owned container, and the HTTP write appeared in the
open browser surface. The ownership and retention behavior is supported, while feed density and
picker wording remain design questions.

## Current decision

Use the optional typed subject on `Reflection`, validate it only when newly assigned or changed,
and retain it through later status changes. Require `projects.read`, `tasks.read` and
`reflections.read` for the aggregate journal so origin and current subject state cannot be
partially leaked. For a caller without the subject category's read grant, collapse missing,
foreign and ineligible subject refusals to the same rule-violation response; a person with the
grant receives the specific not-found or eligibility reason. Keep the feed read-only and link to
the canonical owning canvas for editing.

## Confidence

Medium-high for ownership, retention and permission semantics: they are covered by contract,
domain, route and page-store tests and survived the integrated browser/MCP journey. Medium for the
feed density, neutral marker and picker wording after one realistic showcase pass.

## Revisit when

After a multiweek pass with several journal entries, or sooner if using a realistic root tree shows
that the origin breadcrumbs, current-state labels or single-container composer make a reflection
hard to find or understand.

**Amended, 2026-09-18 — Slice 36.** Ordinary assignment and editing keep the eligibility rule
above. History restoration is different: Undo or Redo restores the captured subject link by
workspace-scoped identity alone, without requiring the subject to still be completed, live,
visible or in the same root tree, and without the disclosure branch used for a new assignment.
That is restoration of a previously legal historical association, not a new choice. A truly
missing or foreign-workspace subject remains a conflict and nothing is written
([decision](2026-09-row-operation-history.md)).

**Amended, 2026-11-04 — Slice 79: an archived root's hidden count (user decision, Open question 7).**
An archived root's journal read still answers no entries (§31), and now carries `hiddenItemCount`: how
many entries the same read would answer once the root is restored, counted over an in-memory view in
which the root is live, with nothing written. Work archived in its own right, or under a workstream
archived separately, is not counted, since a restore does not bring it back. A live root's answer
has no such field. HTTP and `get_project_journal` return the same result, so agents read the count the page shows:
"Restore to view N hidden reflections." when it is above zero, the ordinary empty sentence when it is
zero ([archived pages are read-only](2026-11-archived-pages-are-read-only.md)).

**Amended, 2026-12-01 (Slice 82.2, R6.1).** The Reflections page's Subject select, with its loading
line, empty sentence and failure, is projected into `ReflectionComposer` above Add reflection, so the
subject is part of the reflection it describes (C82-L1-005). The separate "About completed work" card
and heading are gone; the wrapper keeps `data-reflections-picker`.

**Amended, 2026-12-09 — Slice 85.2 R13 (C85-L7-003, L6-021).** The journal's origin line names the page an entry
lives on: "Reflections page" for the page's own container, "Home renovation · Reflections" for a section on
the root's first page (named by its project, never "Home": [decision](2026-11-a-root-first-page-is-named-by-its-project.md);
corrected 2026-12-10 at step 11's review), and "Kitchen · Notes" for a workstream's section, so two places called Reflections no longer
read alike. An empty Reflections section on a root's first page says "No reflections here yet." and, when the
Reflections page is on and the project has reflections elsewhere, "3 more on the Reflections page" as a link; the
count comes from the journal the page reads, and a failed count read shows the plain line. The page speaks of
reflections ("3 reflections", "Write a reflection on this page"); with more than one Reflections container, the
composer names the one it writes into ("Writing into Launch notes", spec §36). See
[Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).
