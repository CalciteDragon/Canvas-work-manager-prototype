# Route focus lands lost focus after user navigation

**Question**

Where does focus go when navigation removes its originating control?

**Options tested**

Leave body focused, always focus a heading, or recover lost focus after trusted input.
The user approved the last option on 2026-10-16 with Slice 73's plan.

**What we learned**

Headings arrive asynchronously. History fragments, removal recovery and phone navigation already
own hand-offs. Archive navigation can replace the shell, so its request must survive that shell.

**Current decision**

An app initializer starts `RouteFocus`. It skips initial navigation and input-free redirects,
requires trusted pointerdown or keydown since the previous NavigationEnd, and acts only on body
focus. It waits through renders for a heading, bounded to two seconds, then uses main, rechecking
focus before acting. Optional page headings take precedence over the shared header; the header
is eligible on canonical canvases. Open Archive explicitly lands on its heading and restores its
More, Todos or removal-notice caller on failure, using root-lived request state across shells.
A live redirect after an earlier click can count as user navigation; recovering lost focus is
acceptable then. A narrow column link can briefly land on a heading before its toggle wins.
Phone global-navigation links and root creation retain their existing main landing; desktop
creation lands on the new heading. Core imports no feature.

**Confidence**

Approved prototype rule, with unit policy and native browser route checks.

**Revisit when**

The one-tree redesign replaces existing phone and project-column hand-offs.

**Amended, 2026-10-17 (Slice 74).** Open archive still lands on the Archive heading across reused or replaced shells. It is reached by navigation alone, without an enabling write. Toast close during navigation skips local fallback focus. See [one toast with Undo](2026-10-feedback-is-one-toast-with-undo.md) and [always-visitable Archive](2026-10-archive-is-always-visitable.md).

**Amended, 2026-11-13 (Slice 81, step 6).** The project column and its narrow toggle hand-off are
gone, so a narrow column link no longer races route focus to its toggle. Open archive's landing
remains explicit, in `ArchiveFocusRequest` ([plan](../roadmap/completed/81-one-navigation-tree.md)).

**Amended, 2026-11-16 (Slice 81).** The redesign this entry waited for has landed, and the rule
stands. On project routes the heading it waits for is now always the header's `h1`, which names the
current page; the pages draw no heading of their own. The first Tab stop on every route is **Skip
to content**, which moves focus to the one `main`. A new workstream's create focuses its heading
itself, as an explicit hand-off. See [titles and skip link](2026-11-document-titles-and-skip-link.md)
and [a new workstream opens](2026-11-undoing-a-new-workstream-returns-to-its-parent.md).

**Amended, 2026-12-01 (Slice 82.2, R2.3).** The sidebar keeps its own focus when its tree changes
level. If a tree link had focus (or just dropped it to the document) when the tree flips from the
top level to a root's level, focus goes to the root level's current item after the render, as the
chevron already keeps it the other way. A closed phone drawer is skipped, since the shell hands focus
to the workspace there; focus elsewhere is never moved. Up a level inside a project, the top level
begins with "Back to &lt;root&gt;", which returns to the root's level without navigating and focuses its
current item. `RouteFocus` itself is unchanged.
