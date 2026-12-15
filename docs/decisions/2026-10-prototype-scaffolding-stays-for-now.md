# Prototype scaffolding stays visible during the redesign

**Question**

Theme TH12 groups 22 reproduced findings about prototype scaffolding in product surfaces:

- the "Flow layout" banner on every canvas;
- § and slice citations on the Calendar, Search and not-found pages;
- the "prototype AI provider" footer;
- seed instructions in empty states;
- the `/prototype` routes rendering inside the shell.

Should the redesign remove them?

**Options tested**

- *Remove or relocate them now*: rejected by the user at Gate 1 (2026-10-14).
- *Keep them for now*: chosen.

**What we learned**

These elements are the prototype's working tools. The layout experiment, the seed and persona
switching and the route placeholders are still in use (§46, §47, §68).

**Current decision**

- **Nothing in TH12 is removed or relocated** by the redesign slices. Redesign slices restyle
  these elements to the new planes and tokens like any other content, and do not count TH12
  findings as closed.
- **One exception.** S1 is resolved by the separate
  [agent connection surface](2026-10-agent-connections-are-a-product-surface.md), not by this
  theme.
- **Effect on the exit rule.** The protocol's stop condition counts open S1 and S2 findings, so
  TH12's S2 findings remain deliberately open and are reported as such.

**Confidence**

High. It is the user's call, and it is cheap to reverse.

**Revisit when**

Revisit when the overhaul reaches its stop condition (protocol §8), or when the user asks for a
product-only presentation.

**Amended, 2026-12-03 (Slice 83, Open question 5 (b), pending the user's answer).** The agents page's empty state is this decision's own exception, and with Connect agent on the page it has a real next step. It now says "No agent is connected to this workspace yet. Connect one to let it read or change your work." and no longer tells the person to load the `agent-heavy` seed, which was false for two of three personas. That closes W4-022 and C82-W4-011. The development panel's roster and its hint are unchanged. If the user picks Open question 5 (a), this change is reverted on its own and the records stay open by decision.

**Amended, 2026-12-04 (Slice 83 Gate 2).** The user chose Open question 5 (b), product words with no seed note, and passed Gate 2 on the sheet that shows it. The amendment above stands as built (`5cef045`): W4-022 and C82-W4-011 are closed, and 12 records stay open by decision under this entry and the other TH12 scaffolding. The development panel's roster and its hint, and every other TH12 element, are unchanged ([Slice 83](../roadmap/completed/83-agent-connections.md)).

**Amended, 2026-12-04 (user request).** The user asked for the "Flow layout" / "Grid layout" card above every project canvas to be removed, so it is gone from product pages. The layout experiment itself stays: the `gridProjectLayout` flag and the per-project switch still live in the development panel (Ctrl/Cmd+Shift+D) and at `/prototype/state`, and the canvas still renders flow or grid as before. The card's TH12 findings close with it; every other TH12 element is unchanged.

**Amended, 2026-12-07 (Slice 85 Gate 3, owner decision, answer 4 (a)).** The second §8 comb re-checked the 12 records open by decision live at `C85` (`7488a64`). Three were gone: Gate 1 L6-001 and L7-013, the canvas's layout banner that the 2026-12-04 amendment above removed, and Gate 1 L6-023, the agents page's seed advice that Slice 83 replaced with product words. The owner (Tyler) closed all three on that evidence ("go with recommended"). Nine S2 records stay open by decision under this entry: L1-024, L7-011, C82-L1-003, C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011, C82-L7-005 and C82-L7-008. C85-L6-001 and C85-L7-004 joined C82-L6-016 and C82-L7-005 and are not counted again ([Gate 3](../roadmap/70-ui-ux/comb-85/gate3.md#gate-3-answers), [ledger](../roadmap/70-ui-ux/comb-85/ledger.json)). Every other TH12 element is unchanged.

**Amended, 2026-12-12 (Slice 85.3 close-out sheet, owner decision).**
- **The answer.** The owner (Tyler) answered the
  [close-out sheet](../roadmap/70-ui-ux/close-out-85/sheet.md#owners-answers) on 2026-12-12 at 00:47Z: "just keep going
  until you fix all the serious issues, and go with recommended otherwise".
- **What it supersedes.** This decision left 9 TH12 S2 records open, and the answer supersedes that choice for them.
  They are routed to [Slice 85.4](../roadmap/completed/85.4-close-out-fixes.md) to be fixed:
  - the Design Lab at phone width: L1-024, C82-L1-003, C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011 and
    C82-L7-008;
  - the Calendar and Search placeholders: L7-011 and C82-L7-005, with the joined C85-L6-001 and C85-L7-004.
- **What is unchanged.** The Design Lab, the development panel and the `/prototype` routes stay. The records ask only
  that the Lab read at 375 and that the placeholders stop presenting as working destinations. 85.4's planning decides
  how. Every other TH12 element is unchanged, including the S3 records still open under this entry.

**Amended, 2026-12-12 (Slice 85.4 plan acceptance, owner decision).** The owner's standing answer at the
[close-out sheet](../roadmap/70-ui-ux/close-out-85/sheet.md#owners-answers) (Tyler, 2026-12-12 00:47Z, "just keep going
until you fix all the serious issues, and go with recommended otherwise") takes the recommendation of each
[Slice 85.4 plan](../roadmap/completed/85.4-close-out-fixes.md#open-questions) Open question:
- **The Design Lab (2 (a)).** Below 48rem it stacks: a "Go to specimens" link, the token rail (no longer sticky), then
  the specimens, with nothing scrolling sideways. It stays a development tool, whole at every width.
- **Calendar and Search (3 (a)).** They leave the workspace navigation until Slices 18 and 21 build them. Their routes
  stay and show the shared unavailable page in plain words with Go to Home, and mark no navigation item current.
- **C82-L6-016 (5 (a)).** It closes with C85-L6-001, which joins it. The other TH12 S3 records on the placeholders,
  the not-found page, the digest and the agents page stay open by decision under this entry.

These take effect when 85.4 builds them, and its close records the result.

**Built, 2026-12-12 — Slice 85.4 RP (Calendar and Search).** The sidebar no longer lists Calendar or Search, and
`/calendar` and `/search` render the shared unavailable page: "There is no workspace calendar yet. Each task shows
its due date on its project’s page." and "There is no workspace search yet. Your projects are listed in the
sidebar.", each with Go to Home and no slice or § number; on them no navigation item is current
([one navigation tree](2026-10-one-navigation-tree.md), 2026-12-12 amendment). `PlaceholderPage` is deleted.
**Spec correction (AGENTS.md §2.5):** §23's top-level list drops Calendar and Search until Slices 18 and 21 build
them, and its one-current-item rule excepts a place the tree does not hold; the correction note in §23 points here.
The records' verdicts and this entry's closing amendment wait for 85.4's live re-check and close.

**Amended, 2026-12-14 (Slice 85.5, owner request).** The 2026-12-04 amendment's "the per-project switch still live[s]
in the development panel" no longer holds: the switch is the canvas's own layout picker
([decision](2026-12-layout-picker-on-the-canvas.md)), and the panel's Layout mode control is deleted. The panel keeps
the `gridProjectLayout` flag, and `/prototype/state` keeps its per-project overview buttons as rigging. The layout card
stays gone. Every other TH12 element is unchanged.

**Amended, 2026-12-15 (Slice 85.4 close).** The nine S2 records this entry once left open, L1-024, C82-L1-003,
C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011, C82-L7-008, L7-011 and C82-L7-005, and the S3 C82-L6-016 are
closed: the live re-check at `CY` (`69ef4c5`) found each `gone` (the Design Lab reads at phone width; Calendar and
Search left the navigation and their pages speak plain words), and `close-out-85-4/ledger.json` closes them with
basis `fix-recheck` on lines of [Slice 85.4's Outcome](../roadmap/completed/85.4-close-out-fixes.md). The other TH12 S3 records stay open by decision under
this entry, as before.
