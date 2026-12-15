# A failure speaks product words, keeps its reason under Details, and offers Try again for a read

**Question**

TH10 found failures that showed the host's raw message (`no such project "project-…"`, a status
code, an enum), reads that failed with no way to try again, a sidebar that said "No projects yet"
while it was still loading, two alerts on Home for one outage, and a digest whose provider failure
took the whole dashboard with it (§23, §24, §63, §67; L4-001, L4-002, L4-022, L6-003). What does a
failure say, where does its reason go, and what does it offer?

**Options tested**

- *The host's message as the sentence* (slice 75's sentences ended with it): rejected. The
  message is written for developers, and it can carry record ids, paths and status codes.
- *Drop the reason entirely*: rejected for the prototype. It is what someone diagnosing a
  failure needs. It moves under a collapsed native Details beside the sentence instead.
- *A `retryable` flag on the failure*: rejected. Each caller knows its recovery (Try again, Go to
  Home, Retry refresh, Reload page), so the shape carries none.
- *Clear the failure and show the loading line while Try again runs*: rejected. The control the
  person pressed vanishes and focus falls to the document. The failure stays, busy, with its
  Try again `aria-disabled`, until the read answers.
- *Carry the digest provider's reason in the dashboard contract*: rejected. The host
  deliberately answers unhandled errors without their message, because a real provider's
  exception can carry endpoint or key details. The digest is `null` and its reason stays on the
  host's console.

**What we learned**

Moving the sidebar and Home first showed the shape is enough: one `Failure { sentence, reason }`,
built by `readFailure(error, subject)` from the error's `code`, rendered by one `FailureMessage`.
A sidebar failure that is an alert makes Home's outage two alerts; a polite status region that is
mounted before the failure arrives says it once, and Home's own failure is the page's one alert.

**Current decision**

- **One failure shape.** `Failure { sentence, reason }` in `shared/feedback/failure.ts` is the
  only translation from an error to words. A read's sentence comes from the error's code:
  `not_found` → "{Subject} isn’t available.", `unreachable` → "Couldn’t reach your workspace, so
  {subject} didn’t load.", anything else → "Couldn’t load {subject}." A write keeps slice 75's
  "Couldn’t &lt;verb&gt; “X”. Try again." No sentence carries a record id, enum, path or status.
- **The reason is under Details**, a closed native `<details>` beside the sentence, never named by
  a control's `aria-describedby`.
- **Try again repeats only the read that failed.** The label rule: a read that failed, or a stale
  refresh, says Try again. While it runs the failure stays on screen, busy, its Try again
  `aria-disabled` so it keeps focus.
- **Read and write failures are separate state**, so a write failure never replaces a read's and a
  failed read never clears a write's. Writes stay enabled under a read failure.
- **No false empty.** Nothing says it is empty until a read has answered with nothing: the sidebar
  says "Loading projects…" until then, and a failure suppresses the empty sentence.
- **Stale content is said politely**; a page or region that failed outright is an alert. The
  sidebar's failure is polite, so Home has one alert per outage.
- **The digest fails alone.** A `null` digest renders "Couldn’t write today’s digest." in the
  widget's place, with Try again and no Details; the other widgets stay. Its Try again is a quiet
  re-read. The provider's reason stays on the host's console.

Slice 78 applies this surface by surface; its plan records which have moved.

**Confidence**

Medium-high. The sentences and the Details placement were settled with the user on 2026-10-29;
the polite sidebar and the busy-not-cleared retry come from building it and are worth watching in
real use.

**Revisit when**

The MVP is specified: **Details should be hidden in production** (the user's note, 2026-10-29).
The prototype keeps it for diagnosis, and nothing changes now. Also revisit if a surface needs a
recovery `Failure` cannot express without a flag.

Related: [the dashboard splits layout from content](2026-08-dashboard-layout-and-content-split.md)
(the single read is why any other failure still fails Home whole) and
[feedback stays on the object](2026-10-feedback-stays-on-the-object.md) (whose write sentences
this keeps, with the reason moved under Details).

**Amended, 2026-10-30 — Slice 78 (user decisions).** Three answers from the acceptance sheet:
- A project that fails to load, other than `not_found`, has a visible h1, "Couldn’t load this
  project", that route focus lands on. The sentence beneath says only what the heading does not
  ("Something went wrong while it was loading.", or "Couldn’t reach your workspace.").
- On touch the toast's height cap rises from 12rem to 16rem, so a failed write's "Try again." is
  not clipped under its 44 px actions and Details row.
- A field a failure describes has a visible label in the control-label style, never an
  `aria-label` alone: the Reflections composer's body is labelled "Reflection".

**Amended, 2026-10-30 — Slice 78 review.** `failure.ts` stays the only place an error is read:
`failureCode` hands a code to a caller that words its own sentence by it (Archive's and Settings'
refused restore, "Couldn’t reach your workspace, so “X” may not have been restored."). The spec
is corrected in place to match this entry: §21, §23, §24, §34, §44, §63 and §68 each carry a
*Slice 78* paragraph.

**Amended, 2026-11-04 — Slice 79 (foundations).** The one form gains two variants that are not
failures: `.state-message--empty`, a muted sentence with at most one action beside it, and
`.state-message--archived`, a quiet band on the sunken surface with a hairline border, sized for
a banner. Neither takes a danger colour, because nothing went wrong. The shared
`RestoreStatusChoice` (one option list in one casing, Active preselected and shown, Open question 2
of the slice 79 plan, user decision 2026-11-04) is built; the Design Lab's State messages panel
shows both variants, the archived one holding the choice. No product page uses them yet. §21 carries a *Slice 79* paragraph.

**Amended, 2026-11-04 — Slice 79 (the late archive refusal).** A project write's sentence now
takes the failure's code as well as its fields: an archive refused as `rule_violation` says what to
do, "“X” still has live workstreams. Archive them first.", because retrying cannot help, while
every other code keeps "Couldn’t archive “X”. Try again." (`unreachable` can succeed on retry). The
reason stays under Details. Any `rule_violation` on a project write also re-reads the page's
context, since a rule refusing it means the picture on screen was stale.

**Amended, 2026-11-06 — Slice 80.** That archive sentence is now "The workstreams under “X” changed.
Choose Archive again to confirm the current list.", because the list named was stale, and "Restore
“Owner” first." under an archived owner, where choosing Archive again would loop. The rule stands:
it says what to do, and never Try again.

**Amended, 2026-11-04 (Slice 79 Open question 9, user decision)**

A toast no longer holds a collapsed Details. Its raw reason opens from the toast's **View
details**, in a modal view, under
[a toast says one short message](2026-11-toasts-say-it-short-with-view-details.md). Details
beside a sentence elsewhere (inline, region and banner failures) is unchanged.

**Amended, 2026-12-01 (Slice 82.2, R5.1 and R5.2).** A row's sentence no longer ends "Try again."
(`Couldn’t complete “X”.`): its Try again button says it. A Task List whose read failed but which
shows rows created since says what it shows: "Your new tasks are saved. The rest of this list didn’t
load.", with the same reason, Details and Try again.

**Amended, 2026-12-01 (Slice 82.2, R5.3 and R5.4).** Recovery reaches the regions that failed with it.
Home's successful Try again also asks the shell for a quiet sidebar re-read (`SHELL_COMMANDS.refreshProjects`),
and a canvas whose read recovers re-reads an unavailable header history; each region's failure still
clears only when its own read succeeds.

**Amended, 2026-12-02 (Slice 82.3, R3.1, R3.2, R3.7, R3.8).** The late archive refusal says what happened:
"Nothing was archived: the workstreams under “X” changed since the list was shown. Choose Archive again to see the
current list." Undo refusal details name no record ids and quote a label once
([toasts say it short](2026-11-toasts-say-it-short-with-view-details.md)). The domain's refusals say "restore",
not "reactivate" ("is archived; restore it first", "restore that first"); the archive refusal says "still has live
workstreams", the rule's word, since a Completed workstream is live; and a marked workstream's restore refusal
names both projects by name and id (`project "Cabinets" [project-cabinets] was archived with "Home renovation"
[project-renovation]; restore "Home renovation" to bring it back`). The write freeze's marked message stays ids
only, because it also refuses `tasks.write` agents that need not hold `projects.read`.

**Amended, 2026-12-09 — a refusal says it was refused, and why; `conflict` is not one.** Owner decision (Tyler),
2026-12-09 06:13Z, "go with recommended", on the [Slice 85.2 plan](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md#open-questions),
Open question 3 (b), for C85-L4-003. `writeFailure` reads the code: `invalid_request`, `not_found`,
`rule_violation`, `unauthorized` and `permission_denied` are refusals, which the same request meets again, so the
sentence says why in product words and that trying again won't change it, and no retry is offered beside it.
`conflict` (409) comes only from `RepositoryConflictError`, a duplicate id, and the domain mints ids at random, so a
retry can succeed: it stays transient and ends "Try again." with every other code. The host's message stays under
Details. Built in Slice 85.2 (R21).

*As built (Slice 85.2 step 7).* Callers hand `writeFailure` the sentence without "Try again."; it appends that for a
transient failure, or one clause per refusal code: `not_found` "&lt;Subject&gt; is no longer there" (or "It’s"),
`permission_denied` and `unauthorized` "You don’t have permission for this", `invalid_request` "Something in it wasn’t
accepted", `rule_violation` "The project’s rules don’t allow it", each ending ", so trying again won’t change it." A
refusal's `Failure` carries `refused: true`, and it hides every retry beside a write: the task row's Try again (which
is a button, so the row passes `retry: 'button'` and its transient sentence has no suffix), the canvas's Retry remove,
Revoke's Try again (Cancel alone stays, focused) and the owner restore's (`retryable` is false for any refusal). A rule
is named only where the caller reads it again itself after a `rule_violation`, never from the message: adding a
section or a workstream re-reads the project and its owners (an archived one: "“X” is archived, so nothing can be added
to it.") and, for a section, its page ("The Reflections page is turned off, …"); otherwise, or when that read fails,
the generic clause. Sentences worded by code keep their words (the late archive refusal, the restore's two). A pinned
copy strips only "Try again.", so a refused sentence is pinned whole.

**Amended, 2026-12-09 — Slice 85.2 R20 (L4-001, L4-002, L2-025).** A failed project names itself and keeps the place.
The heading is "Couldn’t load Kitchen", with "In Home renovation" under it, when the shell's projects read lists the
project (`ShellCommands.projectNamed`); otherwise "Couldn’t load this project". The sentence under it is "Its sections
and tasks didn’t load." (unreachable keeps "Couldn’t reach your workspace."). The tree keeps the project's root level
with the failed project current: after a click in the same root its pages stay; after a reload the root and its
workstreams come from the tree, with no pages. + Workstream and Choose pages… are not drawn on a failed place. Archived
projects and Todos say "Couldn’t load archived projects" and "Couldn’t load Home renovation’s todos". See
[Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).
