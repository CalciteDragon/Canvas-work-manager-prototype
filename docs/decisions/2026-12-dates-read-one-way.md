# Dates read one way: day, short month and year

**Question**

Gate 1's L2-003 counted five ways a date read: ISO dates on rows, the header, the Timeline and the dashboard; ISO
instants on reflections and the header's Completed; "24 Aug, 15:32" in the activity feed; distances ("in 4 days",
"4 minutes ago"); and the native date inputs in the browser's locale. How does a date read? (Slice 84, Open question
1; §45.)

**Options tested**

- *(a) Day, short month and year everywhere*: "4 Sep 2026"; an instant "24 Aug 2026, 15:32"; distances stay
  distances; native inputs are the named exception. Chosen (the user, 2026-12-04).
- *(b) As (a), with the year only when it is not the current year*: rejected; "current year" needs the page's clock,
  which differs between the host's simulated date and the browser, so two surfaces could disagree on one day.
- *(c) Instants only*: rejected; ISO calendar dates would stay and L2-003 stay open.

**What we learned**

`Intl.DateTimeFormat('en-GB', { month: 'short' })` says "Sept" for September, and engines disagree on it, so the words
are composed from UTC parts with a fixed month list rather than from `Intl`. The Timeline printed its dates in a
`<time>` with no `datetime`; each end is now its own `<time>` with its ISO date.

**Current decision**

- One helper, `apps/web/src/app/shared/dates/date-words.ts`: `calendarDate` ("4 Sep 2026", an instant's UTC day),
  `instant` ("24 Aug 2026, 15:32", UTC) and `dateRange` ("1 Sep → 5 Sep 2026" in one year, "28 Dec 2026 → 3 Jan 2027"
  across two), with pipes for templates. A value that does not parse prints as stored. Every `<time>` keeps its ISO
  `datetime`.
- Used by task meta's Due and Completed (Task Lists, Todos, Today, Upcoming, Recent Progress, the digest's rows),
  Todos' due line, the Timeline, the header's target date and Completed, the dashboard's date, Upcoming's "through",
  Recent Progress's "Since", reflections' written and edited times, and the activity feed.
- The Daily Digest's deadline says "on 27 Aug 2026" through a string helper in `prototype-ai-provider.ts`: the domain
  has no `Date` and needs none for a `YYYY-MM-DD`.
- Unchanged: distances ("in 4 days", "3 days overdue", §53's "Last used: 4 minutes ago"), the Today group's "Due 15:00"
  for a task due today, and the native date inputs (the drawer, project details, the dev panel), which show the
  browser's locale. The date-entry refusal's example reads "Enter a full date, such as 4 Sep 2026." (at the slice's
  review: the ISO example it had matched no browser's native field).

**Confidence**

Medium: the user's answer, unit specs per surface and `apps/e2e/vocabulary.spec.ts` J3; Gate 2 judges it in use.

**Revisit when**

A locale or time-zone setting is built, or real use finds the year noise in rows.

**Amended, 2026-12-04 (Slice 84 Gate 2).** The user passed Gate 2 on the sheet that shows every date as "4 Sep 2026", with the native date inputs as the one exception, which confirms this decision as built. Real use on three seeds at 1440 and 375 found no ISO date or instant printed as text ([Slice 84](../roadmap/completed/84-vocabulary.md), `note-2026-12-04-003`, `-004`).

**Amended, 2026-12-07 — the date-input exception ends (Slice 85.1, Open question 4 (a)).** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions). The second comb filed the native date inputs' month-first display as S2 (C85-L6-005, five S3 siblings). The drawer's Due date and Project details' date become one shared control: a text field that reads "18 Sep 2026" and parses day first, with a calendar button that opens the native picker. The dev panel's simulated day stays native (§71). [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md) builds it (R22); until then the exception stands as built.

**Amended, 2026-12-09 — no exception (Slice 85.2 R22).** The drawer's Due date and Project details' date are one control, `DateField` (`shared/controls/date-field.ts`): a text field that reads "18 Sep 2026" and parses day first ("18 Sep 2026", "18 9 2026", "18/9/2026", and the stored "2026-09-18"), whatever the browser's locale, with a calendar button that opens a visually hidden native date input's picker. Every date a person reads or types in the product now reads one way; only the dev panel's simulated day stays a native input (§71). See [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).
