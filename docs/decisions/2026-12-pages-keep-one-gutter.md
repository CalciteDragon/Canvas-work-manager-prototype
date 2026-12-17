# A page keeps one gutter: the workspace's

**Question**

The shell's workspace pads every page 24 px (`app-shell.scss`). Home added 32 px of its own inside it, and a
project page's track pads 24 px, inside which the Archive page added 24 px more. At 375 px Home's tiles were 263 px
wide from x=56 (Gate 1 L1-004, W2-015) and the Archive's list card was inset to x=48 under a header card at x=24
(W2-028). Todos and the canvas add nothing. Should a page add a gutter of its own? (§23, §24, §31; Slice 81.1's Open
question 2.)

**Options tested**

- *(a) No page adds one, at any width*: the workspace's padding (and on a project page, its track's) is the one
  gutter. Chosen, on the recommendation.
- *(b) Drop the page's own padding only at ≤ 60rem*: rejected; it keeps two rules for one inset, and the desktop
  inset was a double padding, not a design.
- *(c) Keep both*: rejected; L1-004 and W2-015 stay open, and a phone loses a fifth of its width to gutters.

**What we learned**

Measured with each rule removed: at 375 Home's grid is 327 px from x=24, and at 1440 Home's heading starts at
x=264, where a project page's header card does. The Archive's intro, count and list line up with its header card at
every width.

**Current decision**

- `.dashboard` (`features/dashboard/dashboard-page.scss`) and `.archive-page`
  (`features/projects/pages/archive-page.scss`) set no padding; the gap between their own blocks is unchanged.
- A new page adds no gutter of its own; it sits in the workspace's, or in a project track's on a project page.
  The Reflections page keeps its own padding inside a reading width for now (no record names it; the fresh comb
  may).

**Confidence**

Medium: a component test per page, `apps/e2e/narrow-layouts.spec.ts`'s J2 at 375 and 1440, and Slice 81.1's sheet;
the user passes or amends it at Slice 81.1's Gate 2.

**Revisit when**

A page needs a wider inset than the workspace's for its content (a reading width belongs on the content, not as a
second gutter), or the fresh comb finds the Reflections page's padding squeezing it.

**Amended, 2026-12-05 (Slice 81.1 Gate 2).** The user passed Gate 2, which confirms this decision as built (Open question 2 (a), on its recommendation). Real use on four seeds at 320 and 1440 found Home's grid and heading on the workspace's content edge at its full width ([Slice 81.1](../roadmap/completed/81.1-dashboard-and-archive-layouts.md), `note-2026-12-05-002`).

**Amended, 2026-12-09 — Slice 85.2 RCL (C85-CL-01, L1-012, L2-019).** The Reflections page and the not-found page
add no gutter of their own either. Todos, Archive and Reflections share one content column: it starts at the
header card's edge and is at most `--layout-reading-width` wide. On AI & Agents, Connect agent ends at the cards'
end edge. The Design Lab is scaffolding and is left. See
[Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).

**Amended, 2026-12-16 (Slice 96).** Todos and Reflections fill the project track from edge to edge inside the same shell gutter and line up with the project header. Archive keeps its reading-width cap. The inner card padding is unchanged.
