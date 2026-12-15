# The overhaul stops below 15 open S2 records

**Question**

How many open S2 records can remain at the end of the overhaul?

**Options tested**

Set 15 as an exclusive ceiling, choose another ceiling, or defer the decision.

**What we learned**

The comb counted 117 open S2 records, including 14 scaffolding records the user kept open.

**Current decision**

User decision, 2026-11-26, [Slice 82 Gate 3](../roadmap/70-ui-ux/comb-82/gate3.md#gate-3-answers).

Set the stop rule to **fewer than 15 open S2 records**, counting the 14 open-by-decision records. A later gate may explicitly revisit the threshold.

**Confidence**

The user approved this decision at Gate 3. The comb measurements remain the evidence for that gate.

**Revisit when**

A later gate explicitly revisits the number, for example if the scaffolding decision changes.

**Amended, 2026-12-05 (Slice 85 plan acceptance, owner decision: Open question 5 (b)).** From the second §8 comb on, a fresh admitted finding whose match is a record already **open by decision** joins that record and is not counted again. Every other admitted S2 counts as before, regression and still-open matches included, and the open-by-decision records themselves still count. The ceiling, fewer than 15 open S2 records, is unchanged. The comb's digest also reports the count without this rule, so nothing is hidden. "Mostly S3" keeps the Slice 82 reading: more than half of the admitted comb findings are S3, comb-list records excluded (Open question 6 (a)). The owner accepted every recommendation of the Slice 85 plan ("all recommended").

**Amended, 2026-12-07 (Slice 85 Gate 3, owner decision).** The ceiling is unchanged: fewer than 15 open S2 records. Gate 3 closed the three open-by-decision records a live re-check found gone (Gate 1 L6-001, L7-013 and L6-023), so 9 records stay open by decision and the second comb's count is **35**: those 9 plus 26 C85 S2 records, all routed to Slice 85.1 ([The second comb routes its S2 records to Slice 85.1](2026-12-second-comb-routes-to-85-1.md)). The next measurement is the targeted close-out after 85.1's Gate 2 ([A targeted close-out follows Slice 85.1](2026-12-targeted-close-out-after-85-1.md)); with 9 open by decision it passes only if at most 5 other S2 records stay open.

**Amended, 2026-12-12 (Slice 85.3 close-out result, owner decision).**
- **The result.** The targeted close-out ([Slice 85.3](../roadmap/completed/85.3-targeted-close-out.md)) counted
  **11** open S2 records at `CX` (`cb37f55`): the 9 open by decision, C85-L3-001 (`partly`) and CO85-001. C85-L6-001
  and C85-L7-004 joined their open-by-decision records; without the join rule the count is 13. So the ceiling held.
- **The owner's answer.** At the [close-out sheet](../roadmap/70-ui-ux/close-out-85/sheet.md#owners-answers), on
  2026-12-12 at 00:47Z, the owner (Tyler) answered "just keep going until you fix all the serious issues, and go with
  recommended otherwise". All 11 route to [Slice 85.4](../roadmap/completed/85.4-close-out-fixes.md) to be fixed, with
  the two joined records.
- **The 9 are no longer open by decision.** The answer supersedes the scaffolding decision's choice to leave them
  open (that entry is amended the same day).
- **The overhaul now ends at 0 open S2.** The ceiling of fewer than 15 still defines the stop rule. But the umbrella
  closes only after 85.4, and any slice it splits into, has re-checked every routed S2 `gone`.

**Amended, 2026-12-15 (Slice 85.4 close, the result).** The re-measure of open S2 at `CY` (`69ef4c5`, after Slices
85.4 and 85.5) counts **0**: every one of the 14 routed records is `gone`, and the guards (axe over the touched cells,
T05, both T07 re-walks) filed nothing (`close-out-85-4/tally.json`, `closesUmbrella: true`). The overhaul ends here,
at the owner's 0, and the umbrella closes ([Slice 85.4](../roadmap/completed/85.4-close-out-fixes.md)).
