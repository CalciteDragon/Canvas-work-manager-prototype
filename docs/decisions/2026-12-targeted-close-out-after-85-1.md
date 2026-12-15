# A targeted close-out follows Slice 85.1, not a third full comb

**Question**

The second protocol §8 comb's tally failed three of five criteria: 38 open S2 records (35 after Gate 3
closed three), a walker's dead end in T07, and one serious axe result in the Design Lab. It held "no S1"
and "mostly S3" (188 of 216). What follows the tally once Slice 85.1 has fixed the routed records, and
how is Gate 3 held? These were Open questions 8 and 9 of the
[Slice 85 plan](../roadmap/completed/85-overhaul-comb-2.md), and Gate 3 decisions 7 and 8.

**Options tested**

- *Gate 3's form (Open question 8):* local files only, as at C82; held after step 5 and also shown as a
  private page (chosen); or held only on failure, which would close the overhaul without the owner
  looking.
- *What follows (Open question 9):* another full fresh comb after 85.1; a targeted close-out after
  85.1's Gate 2 (chosen); or decide later.

**What we learned**

A third full comb that again finds mostly S3 adds little: this comb's S3 share was 87%. What the stop
rule still needs is evidence that the routed S2 records, the T07 dead end and the Design Lab contrast
are gone, which a targeted run can measure at one commit.

**Current decision**

Owner decision (Tyler), 2026-12-07, "go with recommended", at
[Slice 85 Gate 3](../roadmap/70-ui-ux/comb-85/gate3.md#gate-3-answers).

- **Gate 3** is held after step 5 of a comb. `gate3.md` is committed, and the digest, the tally and the
  crops are also shown to the owner as a private page (Open question 8 (b)).
- **After Slice 85.1's Gate 2** a targeted close-out runs, not a third full comb (Open question 9 (b)).
  It covers:
  - a re-capture of the full matrix and the 320 run at one commit;
  - the core tasks T01–T12 against the baseline, with T08's exception and T10's baseline as decided;
  - the axe tally over the matrix, the 320 run and the runtime surfaces, in both themes;
  - a live re-check of every record routed to 85.1.
- **This comb's severity mix stands** for "mostly S3" (188 of 216).
- **The umbrella closes** if the rest holds: no open S1, fewer than 15 open S2 records (the 9 still open
  by decision included), every core task at or below its baseline with no dead end, and zero serious or
  critical axe results. The S2 criterion passes only if 85.1 closes nearly every routed S2: the 9 open
  by decision leave room for at most 5 others.

**Confidence**

Medium. It rests on this comb's mostly-S3 result. 85.1 may introduce new problems that a targeted run
does not look for.

**Revisit when**

85.1's real use or Gate 2 finds new S1 or S2 problems on surfaces the close-out does not re-check, or
the close-out fails again.

**Amended, 2026-12-07 — the close-out follows Slice 85.2.** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions), Open question 1 (a): the routed records are split between Slice 85.1 and [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md), so the targeted close-out runs after 85.2's Gate 2, not 85.1's. What it covers and when the umbrella closes are unchanged.

**Amended, 2026-12-09 — the close-out closes the routed prior records.** Planning Slice 85.2
([plan](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md), review round 1) found that
`comb-85/ledger.json` still marks 15 prior records `open-routed` (9 to 85.2, 6 to 85.1), and that 85.1's
plan expected each to close "in the Outcome of the slice that closes it". That file is the comb-85 input
as of `C85`: `build-comb.mjs`'s `classification-ledger` check requires every C85 record classified *still
open* to match a prior record the ledger marks open, so editing it after the fact would break the comb's own
checks and its `counts` and `tally.json`. So `comb-85/ledger.json` stays at C85, and the targeted close-out
closes the 15 in a ledger state of its own, on the evidence of its live re-check of the routed records, with
85.1's and 85.2's Findings closed as inputs. What the close-out covers and when the umbrella closes are
unchanged.

**Amended, 2026-12-11 — a failed close-out routes to Slice 85.4; the close does not wait for a real phone.** Owner
decision (Tyler), 2026-12-11 03:37Z, "looks good, start the close out", on the
[Slice 85.3 plan](../roadmap/completed/85.3-targeted-close-out.md#open-questions), Open questions 1 (a) and 2 (a). If a
stop-rule criterion fails at the close-out, its failures are routed to a follow-on Slice 85.4 with its own Gate 2, and
then only the failed criteria are re-measured, with a re-check of the newly routed records; the other verdicts carry,
and there is no fresh comb. The owner's sheet offers, for any single S2, to leave it open by decision instead (it then
counts toward the 15). The umbrella's close does not wait for a real-device check of Slice 85.1's deviations 1 and 9:
they are re-run in emulation for the sheet, the real-device check joins the touch and real-device follow-up candidate
the close-out creates, and a check on the owner's own phone is offered on the sheet as optional.

**Amended, 2026-12-12 — the close-out's result: the stop rule holds, and the owner routes the open S2 records to
Slice 85.4.** [Slice 85.3](../roadmap/completed/85.3-targeted-close-out.md) measured the stop rule at one commit,
`CX` = `cb37f55`. All five criteria hold:
- no open S1;
- 11 open S2 against fewer than 15: the 9 open by decision, C85-L3-001 (`partly`) and the new CO85-001;
- T01–T12 at or below baseline, with no dead end in either T07 re-walk;
- 0 serious or critical axe results over the matrix, the 320 run and the surfaces;
- "mostly S3", carried.

The live re-check found 83 of the 91 routed records `gone`, 6 `partly` and 2 `regressed`. 13 of the 15 routed prior
records close in the close-out ledger state. L1-005 and W1-007 stay `open-unrouted`. The revisit trigger was not met.

The owner (Tyler) answered the [close-out sheet](../roadmap/70-ui-ux/close-out-85/sheet.md#owners-answers) on
2026-12-12 at 00:47Z, owner decision: "just keep going until you fix all the serious issues, and go with recommended
otherwise".
- **Decision 2 (b), for all 11 open S2.** They route to [Slice 85.4](../roadmap/completed/85.4-close-out-fixes.md), with
  its own Gate 2, to be fixed. That includes the 9 left open by the
  [scaffolding decision](2026-10-prototype-scaffolding-stays-for-now.md) (amended the same day), and the joined
  C85-L6-001 and C85-L7-004.
- **Decisions 1, 3, 4, 5 and 6 take their recommendations.**
  - CO85-001 stays S2.
  - C85-L2-005 is `gone`, because the development panel's Simulated day is outside the product's date fields.
  - `choose-pages-open` stands in `edit-project-menu-open`'s slot.
  - The S3 records left open stay unrouted.
  - Deviations 1 and 9 stand as read in emulation. The real-device check goes to
    [Slice 86](../roadmap/planned/86-touch-and-real-device-follow-up.md), with the hybrid touch query, 85.1
    deviation 5 and the 320 More menu's scroll cue (CO85-003).
- **Decision 7: the umbrella does not close yet.**
  - It closes after 85.4, and any slice 85.4 splits into, leaves 0 open S2.
  - 85.4's close re-measures only the affected criterion, open S2, and re-checks the records routed to it, under Open
    question 1 (a). The other verdicts carry from `CX`.
  - Then the umbrella's Outcome links the final contact sheet beside the Gate 0 baseline.

**Amended, 2026-12-12 — Slice 85.4's re-measure and ledger (plan acceptance, owner decision).** Under the owner's
standing answer at the [close-out sheet](../roadmap/70-ui-ux/close-out-85/sheet.md#owners-answers) (Tyler, 2026-12-12
00:47Z, "just keep going until you fix all the serious issues, and go with recommended otherwise"), the
[Slice 85.4 plan](../roadmap/completed/85.4-close-out-fixes.md#open-questions) takes Open questions 4 (a) and 6 (a):
- **Only open S2 is re-measured at 85.4's close**, from a live re-check of its 14 routed ids. openS1, the core tasks,
  axe and "mostly S3" carry from `CX`. Axe over the cells the fixes change, T05 and the T07 re-walks run as guards. A
  failed guard is filed as a record and counts like one.
- **The 9's closure gets a second close-out ledger state**, `close-out-85-4/`, generated by
  `build-comb.mjs --close-out-fixes` over the frozen `close-out-85/ledger.json`. Each closure is sourced on a line of
  85.4's completed Outcome. `close-out-85/` is not edited.

**Amended, 2026-12-15 — Slice 85.4's re-measure: 0 open S2; the umbrella closes.** At `CY` (`69ef4c5`, which
includes [Slice 85.5](../roadmap/completed/85.5-container-layout-pass.md), the owner's container layout pass) the
live re-check found all 14 routed ids `gone`; `build-comb.mjs --close-out-fixes` wrote `close-out-85-4/ledger.json`
(the 9 and C82-L6-016 closed, basis `fix-recheck`, each sourced on a line of [Slice 85.4's Outcome](../roadmap/completed/85.4-close-out-fixes.md)) and
`tally.json` (openS2.total 0, closesUmbrella true; openS1, the core tasks, axe and "mostly S3" carried from `CX`).
The guards held: axe over 62 touched cells 0 serious or critical, T05 in 2 clicks, both T07 re-walks with no dead end.
