# A typed date saves once

**Question**

The drawer's Due date saved on every `change`, and Chromium fires one per settled part while a date is
typed: `09042026` over 2026-08-20 sent eight writes through 2026-09-20, 0002-09-04, 0020-09-04 and
0202-09-04, each its own history step, so header Undo walked back through nonsense years (C82-W1-002,
C82-W4-014). Project details saved only on Save, but a Save pressed mid-year wrote year 0202, and one
pressed with a part empty silently cleared the date. When does a typed date save? (Slice 82.1, R1; §34,
§26, §63.)

**Options tested**

- *The drawer decides when to commit: a `change` that follows a key waits for blur, Enter or a close; one
  with no key (the native picker, `fill()`) commits at once; the value is read from the field at commit and
  refused when partial or outside years 1000–9999*: chosen.
- *Coalesce history steps in the domain*: rejected. It hides the symptom in one place and still stores
  nonsense years; the domain and contract do not change for a web input problem.
- *Debounce the `change`*: rejected. A timer still saves a half-typed year if the person pauses.

**What we learned**

Chromium fires `change` only when `value` changes, so a verdict stored at `change` goes stale: clearing a
date fires one `change` to `''` with `badInput` true and later Backspaces fire nothing, and typing parts
into an empty field fires nothing. Only "dirty for this task" is stored; `committableDate`
(`shared/controls/date-entry.ts`) reads the live element at each commit point. The `[value]` binding had
to go, because a live frame would rewrite what the person is typing. Some closes never blur the field (a
breakpoint crossing, a coordinator hand-off, a lift opened by a shortcut), so `TaskListSection.closeDrawer`
flushes first. Chromium's date field holds two Tab stops (its parts, then the calendar button).

**Current decision**

A typed due date is one write and one Undo step. The drawer still says "Changes save automatically.": a
picker choice saves at once, and a typed date saves when the person leaves the field, presses Enter, or the
drawer closes or changes task. A partial or out-of-range entry is not sent; the field shows "Enter a full
date, such as 2026-09-04." as an alert it is described by, until the next keystroke, Escape or a valid
commit. Escape on a dirty or refused field restores the saved date and keeps the drawer open. Project
details refuses the same entries at Save, under the date field, and saves nothing else either. Agents and
API callers can still set any valid ISO date. Spec §34 and §26 carry dated notes.

**Confidence**

High: `date-entry.spec.ts`, `task-detail-drawer.spec.ts`, `task-list-section.spec.ts` and
`project-details-dialog.spec.ts` cover the rules, and `apps/e2e/date-entry.spec.ts` (D1–D6) counts the
writes in Chromium. Leaving the page by a route change without leaving the field still drops the entry (a
destroyed drawer cannot emit), a known non-goal.

**Revisit when**

Another browser's date field fires `change` differently, the dev panel's simulated-day input matters
(§71, left alone), or a custom date control replaces the native one.

**Amended, 2026-12-01 (Slice 82.2, R4.4, note-2026-12-01-002).** The commit points are unchanged:
Tab between the date's parts still saves nothing. While the field holds an unsaved entry its status
reads "Not saved yet", and the first Tab or Shift+Tab of that spell says once, politely, "Due date not
saved yet. Leave the field or press Enter to save." A commit clears both.

**Amended, 2026-12-04 (Slice 84, review pass 2).** The refusal's example reads "Enter a full date, such as 4 Sep
2026.": the ISO example matched no browser's native field (it shows the browser's locale, such as 09/04/2026) and was
the last ISO date printed as text ([dates read one way](2026-12-dates-read-one-way.md)).

**Amended, 2026-12-04 (Slice 84 Gate 2).** The user passed Gate 2, which confirms the example "such as 4 Sep 2026" ([Slice 84](../roadmap/completed/84-vocabulary.md)).

**Amended, 2026-12-09 — the control (Slice 85.2 R22).** The rule moves onto `DateField`, unchanged in intent: a typed date commits once, on blur, Enter or a flush (a close or a task switch), a picked date commits at once, an emptied field clears, and a partial entry or a year outside 1000–9999 is refused with the same sentence. `date-entry.ts` and `committableDate` are gone: the field is text, so its entry is read with `parseDayFirst` rather than from a native input's `value` and `badInput`. Tab now leaves the field (onto its calendar button), which is a commit point, so the one-time "Due date not saved yet" reminder on Tab has nothing left to warn about and is gone; "Not saved yet" still shows beside the label while an entry is typed. `apps/e2e/date-entry.spec.ts` D1–D6 type text instead of date parts. See [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).
