# Lifts use the browser's top layer

**Question**

How can lifts escape section containment and follow the user's focus?

**Options tested**

Inline panels, CDK Overlay and native popovers/dialogs. The user approved native lifts on
2026-10-16 with Slice 73's reviewed plan.

**What we learned**

Size containers capture fixed descendants; the native top layer escapes them. Native light
dismissal and inertness avoid another dependency within the 1050 kB initial bundle ceiling.

**Current decision**

More and page settings use auto popovers. Desktop task details use a manual popover with shell
width reservation; phone task details use a modal sheet at the shell's 48rem threshold.
Details and archive confirmation use native modal dialogs. One root `LiftStack` closes the
previous lift, including custom creation dialogs, which retain their traps and adopt lift paint.
`LiftFocus` remembers the real opener and preserves outside focus, with a named fallback.
Dirty details handle Escape on keydown with `closedby="none"` and backdrop clicks explicitly.
Chromium 134+ supplies the `closedby` floor; CSS anchors have fixed placement fallback.
Each popover names its opener explicitly, because the invoker's implicit anchor did not resolve
and More rendered at the viewport corner; a too-wide popover falls back to the viewport gutter.
Reduced motion crossfades and solid plane tokens cover reduced transparency, unsupported filters
and forced colours. Persistent project blur stays at three panes; transient lifts share one slot.
Muted lift text contrast remains reported only under the Depth amendment. New dialogs are deferred
to fit the unchanged bundle budget.

**Confidence**

Approved prototype direction; unit/browser checks and the Slice 73 sheet supply evidence.

**Revisit when**

Real use needs simultaneous lifts, another phone sheet, or an older browser floor.

**Amended, 2026-12-07 — Slice 85.1 (F1, R1, RN).** A light dismiss never acts beneath: when More, the tree's pencil menu or Pages closes on a press outside it, that gesture's click is swallowed once (`guardLightDismiss`, 700 ms at most), so the tap that closes a popover never also collapses a section or opens a dialog (C85-W1-014, C85-W2-007). Two presses are aimed at, not beneath, and act: any lift's opener (`[popovertarget]`; another lift's opener switches lifts in one press, as native popovers do) and the controls marked `data-light-dismiss-passes`: the header's Undo and Redo (Undo right after a Pages toggle is the natural next step) and the development panel. So `web.spec.ts` and `project-history.spec.ts`, which the plan keeps green untouched, still pass. The create dialogs' containment is restored with one Tab rule (`wrapTab`): every source's Preview is a stop, so the keyboard reaches every source (C85-W3-006). Below 48rem the header's More menu takes the gutter placement as its base, spanning the viewport between the gutters, its height bounded by the larger room above or below its opener, and scrolls (C85-N-01, `note-2026-12-06-001`). See [Slice 85.1](../roadmap/completed/85.1-comb-fixes-2.md).
