# Project statuses, milestone statuses, task priorities

**Question**

The spec fixes only one of these value sets. §33 names the five task statuses; §35 gives
milestones a `status` with no values; §26 shows a project `Status` with no values, and
§83 asks outright "What project statuses exist?"; §33 names `priority` with no values.
Slice 2 could not define the schemas without choosing.

**Options tested**

None yet — nothing has been used. Considered, on paper:

- *Borrow the task statuses for projects* (`todo`/`in_progress`/`done`…): rejected;
  a project that is `blocked` and a task that is `blocked` are not the same claim, and
  §26's header treats status as a lifecycle label, not a work state.
- *No status at all until the UI needs one*: rejected; the dashboard's "Active Projects"
  widget (§24) needs a way to say which projects are active before Slice 11.
- *Five priorities (add `urgent`, `none`)*: rejected for now; §4's task-row variants name
  exactly one priority state, "High Priority", so a third value is already speculative.

**What we learned**

Nothing from use. This entry records a guess, not a finding — it exists so that the guess
is visible when the finding arrives.

**Current decision**

- `ProjectStatus`: `planning | active | on_hold | completed | archived`
- `MilestoneStatus`: `upcoming | achieved | missed`
- `TaskPriority`: `low | medium | high`

**Confidence**

Low for all three. Highest for `TaskPriority` (three levels is a well-worn default),
lowest for `MilestoneStatus`, whose model may not survive at all (§35, Slice 19).

**Revisit when**

- Project statuses: after Slice 10, when the `nested-projects` and `busy-week` seeds put
  real project pages on screen — specifically whether `planning` and `on_hold` are ever
  chosen, and whether `archived` is a status or a separate flag.
- Milestone statuses: with Slice 19, alongside §35's larger question of whether milestones
  deserve their own model.
- Task priorities: after Slice 7, once task rows have been used for a week — whether
  `low` is ever set deliberately, and whether anything is missing above `high`.

**Amended, 2026-12-02 (Slice 82.3, R3.3; C82-CL-15).** A project status has one display casing everywhere:
Planning, Active, On hold, Completed, Archived, from `projectStatusLabel` in `shared/projects/`. The header's chip
and More's status items no longer print the raw value under `text-transform: capitalize` ("On Hold"). The values
themselves are unchanged. A task subject on the Reflections page keeps its task status label; the Timeline's raw
words are slice 9's.

**Amended, 2026-12-04 (Slice 84, R1 and R2).** Each value set has one display map over the contract's enum, and no
surface prints a stored value: task statuses by `taskStatusLabel` (To do, In progress, Blocked, Done, Cancelled),
task priorities by `taskPriorityLabel` (Low, Medium, High; the drawer's options keep their stored values), project
statuses by `projectStatusLabel`, and milestone statuses by the Timeline's own map (Upcoming, Achieved, Missed). Todos'
private map and the Reflections page's title-casing ("In Progress") are gone; the Timeline says a value outside its
kind's set as nothing. The values themselves are unchanged.

**Amended, 2026-12-07 — which statuses a person sets (Slice 85.1, Open question 5 (a)).** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions). The task drawer's Status select offers To do, In progress, Blocked and Done. Cancelled stays in the value set but is not offered there, as the checkbox never sets it. [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md) builds it (R19).

**Note, 2026-12-09 — built (Slice 85.2 R19).** The drawer's Status select offers To do, In progress, Blocked and Done, each by `taskStatusLabel`, with the stored value as the option's value. A cancelled task shows Cancelled as a disabled selected option, so the field never misstates it, and a person cannot choose it there.
