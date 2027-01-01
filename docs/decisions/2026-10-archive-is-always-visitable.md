# Archive is always visitable

**Question**

Should Open archive enable the root's optional Archive page before navigating?

**Options tested**

The prior enable-and-open path, and the user's 2026-10-17 choice to make Archive routing
independent of its navigation toggle (W4-020, Slice 74).

**What we learned**

Enabling Archive recorded a newer history step immediately after removal, replacing the
removal as the next Undo. Visiting recovery was itself a project mutation.

**Current decision**

A root's Archive renders with an enabled, disabled or absent page record. Its toggle means
**Show Archive in navigation**. Hidden Archive appears in navigation while current and leaves
on the next navigation. Open archive only navigates, with the existing Archive-heading landing;
it records nothing. Workstream page URLs still redirect to their canonical Work route.
Toggling navigation still uses the existing reversible page write. The archived-root freeze
exemption remains because a navigation preference is permitted while archived; it is no
longer needed to reach recovery. No contract, domain, host or persistence changes are involved.
Spec §23, §26, §31 and §68 are corrected.

**Confidence**

User-selected product rule; routing and no-write behavior have focused test coverage.
Visual acceptance remains with Slice 74 Gate 2.

**Revisit when**

The navigation-tree slice replaces the page list or real use finds the shown-while-current
rule confusing.

**Amended, 2026-10-18 (Slice 74 Gate 2).** The user chose the shorter visible label **Archive**,
matching the other page names, and the usual accessible name **Show Archive page**. The
navigation-only toggle behavior, always-visitable route and write-free Open archive stay as
decided above. Spec §23 and the project architecture describe the shorter label.

**Amended, 2026-10-18 (Gate 2 accepted).** The user accepted Slice 74's revised comparison
sheet with the short Archive label and unchanged navigation-only behavior. Visual acceptance
is complete; the routing and no-write rule stand.

**Amended, 2026-12-02 (Slice 82.3, R1.3–R1.5; C82-L7-004, `note-2026-11-26-001`).** The control's name now
matches the rule: Archive's checkbox is named **Show Archive in navigation**, and a quiet line under it says
"Archive stays open from More › Open archive." The other toggles keep "Show &lt;page&gt; page". A workstream's
`/pages/archive` still redirects to its Work canvas, and its notice now says where Archive is ("Archive is
Home renovation’s: choose Open archive under More."). Every fallback redirect shows its notice, including one
that lands on the page already shown; a focus it drops to `body` lands on the page heading.

**Amended, 2026-12-09 — Slice 85.2 R10 (C85-L1-013; L5-004, L2-026).** Each archived item reads as one unit: an
`article` named by its `h2`, the name and its restore control on the item's first row (the control wraps under a
name with no room beside it, so the name is never squeezed), then two muted lines of facts, with a hairline between
items. Restore is the full-size button the banner and a workstream's choice use. Slice 81.1's order of items is
kept. See [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).

**Amended, 2026-12-31 (Slice 101, Calva chunk 2).** Archive is a single native root recovery
dialog, not a navigable page. The root facts, More, Details and all removal toasts open the
same dialog without navigating or writing. Existing optional Archive page records and the
page-enable contract are retained; they no longer control the recovery surface. A saved root
`/pages/archive` URL replaces itself with the canonical Home URL, then opens that root's
dialog once after the successful landing. The workstream legacy URL keeps its explanatory
canvas fallback. Closing the modal leaves the page and draft intact and restores focus to
the opener, falling back to header More if necessary. Following an origin or history link
closes recovery, including ignored same-URL navigation. A root that is archived must be
restored outside the modal (via its banner or workspace Settings). The root-wide projection,
restoration guards, canonical restore writes, receipt history and Settings recovery are unchanged.
