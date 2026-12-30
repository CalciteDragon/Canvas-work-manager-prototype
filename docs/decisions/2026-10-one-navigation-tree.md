# Navigation condenses into one tree

**Question**

Theme TH11 holds 33 reproduced findings caused by two navigation trees: the global sidebar's
Projects tree and the project column (§23). Among them:

- the work tree is drawn twice (L7-001);
- the sidebar never marks the current place (L7-002);
- "Home" means two destinations (L7-003);
- both columns take about 45% of the width at 1024 px (L7-007);
- phones get two different collapse patterns (L7-006).

Gate 1 asked whether to condense the two into one tree.

**Options tested**

- *Keep both trees and fix their marking*: rejected by the user at Gate 1 (2026-10-14).
- *One navigation tree*: chosen.

**What we learned**

The project column exists to show a root's pages (Home, Todos, Archive, Reflections) and its
work hierarchy ([column](2026-09-where-the-project-navigation-column-lives.md)). The global tree
already shows that hierarchy to full depth. Only the pages and the page-settings gear are unique
to the column.

**Current decision**

The redesign will present one navigation hierarchy.

- **What the tree contains.** Workspace destinations, then projects. Each root expands to its
  enabled pages and its workstreams.
- **One "you are here".** Exactly one current item is marked, with an indicator and
  `aria-current`, and the page heading and document title agree with it (principle 8).
- **Phones.** One pattern instead of two.
- **Breadcrumbs.** They name the current workstream.
- **Root-scoped controls** (page settings, Add workstream) stay reachable from the tree, labelled
  with their scope.
- **Still to design, in the shell slice:** the tree's exact shape, how pages appear under a
  root, whether "Home" is renamed, and where page settings sit.
- **Reopened entries.** This reopens
  [where the project navigation column lives](2026-09-where-the-project-navigation-column-lives.md),
  [the phone navigation drawer](2026-09-phone-navigation-drawer.md),
  [optional page management in project navigation](2026-09-optional-page-management-lives-in-project-navigation.md)
  and [the gear and work create](2026-09-project-navigation-gear-and-work-create.md), each
  amended to point here.
- **Behaviour change.** It follows §77: change the e2e journeys, the implementation and the docs
  together. It is a shell-layer slice, after the token, primitive and pattern layers.

**Confidence**

High on one tree. Low on its exact shape until the shell slice prototypes two or three options.

**Revisit when**

Revisit at the shell slice's Gate 1-style alternatives, or if one tree cannot keep a deep
workstream's context visible at 375 px.

**Amended, 2026-11-10 (Slice 81, step 3) — the shape is picked.** Slice 81 built three live
specimens (A, one expanded tree; B, a focused tree that drills in; C, pages in the header) and a
comparison sheet ([summary](../roadmap/70-ui-ux/alternatives/slice81-navigation.md)). The developer
recommended A. **The user chose B**, because they liked B best on seeing it. What is now decided, to be
built by the slice's later steps (nothing here exists yet):

- **Shape (B).** Outside a project the tree lists the workspace destinations, the Projects group (a
  label, not a toggle) with New project and the live roots, and Settings with its children. Inside a
  project it shows only that root: its row (which opens the root's first page), its enabled pages, then
  its workstream hierarchy. Other roots are one level up. On every navigation the tree shows the current
  place's level; the phone drawer opens at it.
- **Tree actions as icons.** One row at the top of the root level holds a back-chevron button (name
  "All projects", tooltip), which goes up a level without navigating, and a pencil button (name "Edit
  project", tooltip) that opens a small menu with "Pages of Home renovation…" and "Add workstream".
  Both actions also stay in the project's More menu. This replaces the labelled rows of the original
  "root-scoped controls stay reachable from the tree, labelled with their scope": the scope is named by
  the menu items and by Add workstream's description, one activation behind the pencil.
- **One "you are here", amended for B.** While the person has gone up a level inside a project, no row
  of that level is the page; the current root is marked `aria-current="location"` until the next
  navigation, which brings the tree back to the current place's level and its one `aria-current="page"`.
- **No underlined blue links in the navigation.** Breadcrumb links are themed soft-grey pills; tree
  actions are themed controls; focus rings and contrast stay.
- **Phones.** The tree lives in the existing Menu drawer. The drawer has no visible Close: the chevron
  sits top-left and the pencil top-right. It is dismissed by the backdrop (a labelled button), Escape,
  choosing a destination, a tap where Menu sits (the backdrop covers it), and a "Close navigation" button
  that is the drawer's last Tab stop and becomes visible on focus, so keyboard and screen-reader users
  keep an explicit dismiss inside the modal.
- **"Home"** (the open question above): no separate row for a root's first page; the root's own row
  opens it, and in-content mentions use the project's name.
- **Page settings** sit in the pencil menu and in More.
- **Archived work** stays out of the tree except while current, then under its real path, with a
  contrast-passing colour rather than reduced opacity.
- **Keyboard (Q4 (a)):** disclosure navigation: links and expand buttons in the Tab order, no treeview.
- **Titles and headings (Q6 (a), (i)):** "Todos · Home renovation · Canvas Work Manager"; the `h1` names the
  current page.
- **Phone header (Q10 (a)):** below 48rem the description and facts fold behind "Details", with history and
  More on the name row.
- **Breadcrumb on touch (Q14 (a)):** 44 px targets; the Archive origin sentence keeps inline links.
- **Pages of a root (Q16 (b)):** only enabled pages; in B only the current root shows its pages, so no
  on-demand read of another root's pages is needed.
- Details are in the Slice 81 plan's Open questions Q4–Q11, Q14 and Q16.

**Amended, 2026-11-21 (Slice 81, step 14) — built.** B now exists as described above: the sidebar's
one tree with a top level and a root's level, the chevron and pencil row (the pencil's menu mirrored
in More), the phone drawer without a visible Close, the breadcrumb, the page `h1`s and titles. The
project column is gone. Gate 2's sheet is the evidence; real use follows the gate.

**Amended, 2026-12-01 (Slice 82.2, Open question 1 (a)).** On touch the drawer shows its "Close
navigation" as a full-width button at its end, reversing decision 4 for touch only (C82-L3-001). The
backdrop is `aria-hidden` with `tabindex="-1"`, so assistive tech hears one Close; a tap on it still
closes. At a fine pointer the button stays out of sight until focused, as before. The open drawer, not the
sidebar inside it, paints the lift plane, so the Close sits on the drawer rather than over the page (real use,
`note-2026-12-02-001`).

**Amended, 2026-12-02 (Slice 82.3, R5.3; C82-CL-22; Open question 4 (a)).** Below 48rem, where the header has
a path, "Details" ends the path row instead of taking a row of its own, and the template renders it right after
the breadcrumb so reading and Tab order follow what is seen: path, Details, Undo, Redo, More. The facts it
controls stay below the name row. A root's first page (no path) keeps Details on its own row. Arrival focus is on
the `h1`, so Details is one Shift+Tab back from it.

**Amended, 2026-12-02 (Slice 82.3, R4.1; C82-CL-18).** A place opens its own disclosure as well as its
ancestors', so a workstream an agent adds under the current item arrives in view. It stays keyed by place:
a person who closes it keeps it closed through live refreshes, and a new place opens again. Live work under
an archived current item gains no rows: a load now repairs that state
([repaired on load](2026-12-invalid-states-are-repaired-on-load.md)), so an archived item's workstreams are
archived with it and come back when it is restored.

**Amended, 2026-12-07 — two of the chosen shapes change (Slice 85.1, Open question 7 (a)).** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions). The second comb filed parts of the shapes chosen in Slice 81 as S2. On the phone header (Q10 (a)), the status pill and due date leave the Details fold and sit on a facts line under the name, and the history controls take their own row; the name keeps its row with only More beside it (C85-L1-007; Slice 85.1, R9 and R17). In the tree's action row (B's "tree actions as icons"), the "All projects" chevron shows its word, "‹ Workspace", and the pencil menu goes: "+ Workstream" opens Add workstream directly, a "Choose pages…" row opens page settings, and the pencil means Rename everywhere (C85-L7-002, C85-L2-008; [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md), R12 and R16).

**Built, 2026-12-07 — Slice 85.1 R9 and R17.** The phone header's new shape (Open question 7 (a), above) is built: path (parent step only), the name row with More, the facts line with Details, and the history row with labelled Undo and Redo. See the [phone navigation drawer](2026-09-phone-navigation-drawer.md) and [header history controls](2026-09-project-header-history-controls.md) entries.

**Built, 2026-12-09 — Slice 85.2 R11 and R12.** Indentation never stops: levels one to four step `--space-4`,
deeper levels `--space-2`, and each nested list draws a hairline guide on its start edge, so a fifth level reads
apart from a fourth (C85-L1-014, L7-001). Every row has a leading icon column of one width (a page row's is empty),
so pages and workstreams start their text at one x, and a done mark sits in the disclosure's trailing column
(L1-015). The action row's chevron is now "‹ Workspace", a ghost button showing its word, named "Workspace: Home,
projects and Settings", which still swaps the level without navigating (C85-L7-002, L3-004). The pencil changes in
R16 ([Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md)).

**Built, 2026-12-09 — Slice 85.2 R16.** One icon, one action (C85-L2-008; W1-005, L3-003, L6-032, L7-006): the
tree's pencil and its "Pages and workstreams" menu are gone. The action row ends in **+ Workstream**, a ghost button
showing its word, named "Add workstream" and described "in &lt;root&gt;", which opens Add workstream directly with
itself as the anchor; an archived root keeps it focusable, `aria-disabled` and described by the reason. The root's
page list ends in a quiet **Choose pages…** row that opens page settings under itself. Both are drawn only while a
project shell listens, as the pencil was. More keeps "Pages of &lt;root&gt;…" and "Add workstream"; the pencil glyph
now means Rename everywhere ([Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md)).

**Amended, 2026-12-12 — places not built yet leave the tree (Slice 85.4 RP; Open question 3 (a), owner decision).**
Under the owner's standing answer (Tyler, 2026-12-12 00:47Z, "just keep going until you fix all the serious issues,
and go with recommended otherwise"; [Slice 85.4 plan](../roadmap/completed/85.4-close-out-fixes.md#open-questions)), the
top level lists Calendar and Search only once Slices 18 and 21 build them; until then it is Home, the Projects group
and Settings with its children (L7-011, C82-L7-005, C85-L7-004). Their routes stay and render the shared unavailable
page in plain words with Go to Home. **One "you are here", amended again:** exactly one item is current on every
place the tree holds; a place it does not hold (the not-found page, or a place not built yet) marks no item current,
and Home is not marked. The not-found page already behaved so; `/calendar` and `/search` had marked their own
entries. Spec §23 is corrected to match, and Slices 18 and 21 each put their entry back.

**Amended, 2026-12-16 — page selection slides.** The owner asked for one fill that travels to the newly selected row. It covers the full row, like hover; with reduced motion it moves immediately. The current link retains its border, weight, and `aria-current`.

**Amended, 2026-12-30 (Calva backlog chunk 1) — selection opens and closes.** The owner's backlog asks to remove
the project expand and collapse chevron and to open and close projects as they are selected. Q4 (a)'s disclosure
buttons are gone from roots and work items. The rows that show their children are exactly the current path: the
active root, the current item's ancestors and the current item. Outside a project every root is closed. Root names
are semibold and the open project sits on a quiet card, so projects stand apart from Home. The top path also ends at
the active section when the canvas reports one.
