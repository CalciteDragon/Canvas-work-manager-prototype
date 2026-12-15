# planned/

Candidate slices that have not started. Each is the short form of
[the plan template](../../templates/implementation-plan.md) — goal, spec sections, a sketch
of the build, done-when, do-not — and nothing more. They are **candidates, not
commitments**: §82 says to build them only when observed use justifies them, and
[`goals.md`](../goals.md) says which signals would.

A candidate starts with `node scripts/roadmap.mjs start docs/roadmap/planned/<file>`,
which moves it to `active/` where the full plan is written. Create a new one with
`node scripts/roadmap.mjs new <id> <slug> --title "…" --summary "…"`.

Seven of the eight candidates are §82's candidate list as the original build order staged it
(Slices 18–24). Their numbers are reserved; their order on the board is numeric and says
nothing about priority.

[Slice 82.1 — Comb fixes](../completed/82.1-comb-fixes.md), the Gate 3 follow-up, completed on 2026-12-01.
[Slice 82.2 — Comb fixes, continued](../completed/82.2-comb-fixes-continued.md), completed on 2026-12-02.
[Slice 82.3 — Comb fixes: links, archive and names](../completed/82.3-comb-fixes-links-and-names.md), the routes 82.2
left, completed on 2026-12-02. [Slice 83 — Agent connections](../completed/83-agent-connections.md) (redesign slice 8)
completed on 2026-12-04. [Slice 84 — Vocabulary](../completed/84-vocabulary.md) (redesign slice 9) completed on
2026-12-04. The Home dashboard's Today-title follow-up the user asked for at Slice 84's Gate 2 is done (2026-12-04):
widget and activity rows put the title above the meta at every width
([decision](../../decisions/2026-12-widget-rows-put-the-title-above-the-meta.md)). [Slice 81.1 — Dashboard and
Archive layouts](../completed/81.1-dashboard-and-archive-layouts.md), the last routed slice, completed on 2026-12-05.
[Slice 85 — Protocol §8 comb, second pass](../completed/85-overhaul-comb-2.md) completed on 2026-12-07.
[Slice 85.1 — Comb fixes](../completed/85.1-comb-fixes-2.md) completed on 2026-12-09;
[Slice 85.2 — Comb fixes: navigation, words and states](../completed/85.2-comb-fixes-navigation-words-states.md), which held
the routes 85.1's Open question 1 (a) split off, completed on 2026-12-10 (Gate 2 passed). The targeted close-out, [Slice 85.3](../completed/85.3-targeted-close-out.md),
completed on 2026-12-12: the stop rule holds, and the owner routed the 11 open S2 records to be fixed. It created two
candidates that are not on §82's list:
- [Slice 85.4 — Close-out fixes](../completed/85.4-close-out-fixes.md) fixed those 11 S2 records and completed on
  2026-12-15, after [Slice 85.5 — Container layout pass](../completed/85.5-container-layout-pass.md), the owner's
  container layout pass, completed the same day; 85.4's re-measure counts 0 open S2, so the UI/UX overhaul is closed;
- [Slice 86 — Touch and real-device follow-up](86-touch-and-real-device-follow-up.md) holds the touch work the
  overhaul deferred.

See the umbrella's [handoff](../completed/70-ui-ux-overhaul.md#next-chat-handoff--phase-3-slice-plan).
