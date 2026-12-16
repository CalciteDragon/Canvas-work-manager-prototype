# Why the dashboard is shaped this way

## The problem it solves

§24 asks what information is genuinely useful each day and which AI-generated widgets
provide value — questions that need several candidate widgets that can be shown, hidden
and reordered per persona without a code change (§25). And the widgets overlap: the
digest counts exactly what Today lists, so they must agree on screen.

## Forces

- **Overlapping widgets must not contradict each other.** Separate derivations over
  separate clock readings could show "3 due today" beside a list of four.
- **Widget config is opaque outside the widget that owns it** (§25).
- **Preset sizes only** (§25) — pixel resizing is a question for later, if ever.
- **AI must never be required** (§44), and Fun Fact is not AI (§24).

## The shape, and the alternatives rejected

**Layout and content are split.** The widget list comes from `IdentityProvider`
(`UserPreferences.dashboardWidgets`), the content from one `GET /api/dashboard`
whose query is merged from each visible widget's `queryFrom`. Switching persona changes
the dashboard without the store knowing personas exist
([decision](../../../decisions/2026-08-dashboard-layout-and-content-split.md)).
Rejected: one request per widget — the overlap problem above, and a waterfall on load.

**One folder per widget, one registry line**, mirroring §29's section registry; the
registry spec pins the list so a change is deliberate; all widgets share
`widget-content.scss` because their bodies are alike enough that per-widget stylesheets
would drift ([decision](../../../decisions/2026-08-dashboard-widget-ownership.md)).

**`queryFrom` keeps config opaque.** The store merges whatever each visible widget asks
for and never learns that "days" means two different query keys for two widgets.

**Fun Fact is a clock-keyed fixture rotation in `DashboardService`, not an `AIProvider`
call.** §42 pins the provider to two methods and §24 does not call Fun Fact
AI-generated ([decision](../../../decisions/2026-08-prototype-ai-scope-and-fun-fact.md)).

**The person's agent can write the digest.** A digest a connected agent wrote with
`write_daily_digest` in the last 24 hours replaces the built-in one, and says who wrote it and
when, so the person can weigh it; without one, the built-in summary carries a hint to ask the
agent, so a real digest needs no provider key
([decision](../../../decisions/2026-12-agents-write-the-daily-digest.md)).

**The digest fails alone.** With `PROTOTYPE_AI_PROVIDER=real` the stub rejects, and the
one read still answers, with `dailyDigest: null` (§24, §44). Every other widget renders;
the digest's registry definition supplies `failureOf` (`dailyDigestFailure`), so the frame
renders "Couldn’t write today’s digest." in the widget's place, with Try again and no Details:
no reason crosses the wire, it stays on the host's console. Try again is the store's quiet
re-read (`retryDigest`), so the other widgets stay on screen
([decision](../../../decisions/2026-10-failures-speak-product-words.md)). Any other failure of
the one read still fails Home as a whole — the price of the single-read design — and says so
once, as "Couldn’t load Home." with Try again and the reason under Details.

**First run sits above the widgets, not instead of them.** An empty workspace keeps the
persona's layout and every widget's own empty sentence; the block above them says what projects
are for and offers New project. Whether the workspace is empty is the shell's fact, read through
`SHELL_COMMANDS`, and the form it opens is the sidebar's, so there is still one creation path
([decision](../../../decisions/2026-11-empty-workspace-offers-the-first-project.md)).

**The digest's overdue line leads to the tasks.** A persona who sees only the digest must be
able to follow "N tasks are overdue." The digest lists up to five of the dashboard result's own
`today.overdue` under its prose, each linking to its owner section by the same rule as Today's rows
(`taskOwnerLink`, since Slice 82.1 naming the task), then a muted "and N more overdue". It reads no other widget and needs no
contract change ([decision](../../../decisions/2026-11-digest-overdue-line-leads-to-the-tasks.md)).

## Consequences

- The dashboard's content changes meaningfully with the simulated date and the loaded
  seed — Slice 11's *done when*, and the reason the date control was the panel's most
  wanted feature.
- Adding a widget is a folder and a line; widgets 8 and 9 of §24's nine need no contract
  change because `DashboardWidgetType` already enumerates them.
- Per-persona configuration from the UI (Slice 23) is a write §61 does not define yet;
  the layout side is already in place for it.

## Decisions that shape this system

- [The dashboard splits layout from content](../../../decisions/2026-08-dashboard-layout-and-content-split.md)
- [Where dashboard widgets live](../../../decisions/2026-08-dashboard-widget-ownership.md)
- [What counts as AI in the prototype](../../../decisions/2026-08-prototype-ai-scope-and-fun-fact.md)
- [A failure speaks product words](../../../decisions/2026-10-failures-speak-product-words.md) — Home's one failure, and the digest failing alone
- [The digest's overdue line leads to the tasks](../../../decisions/2026-11-digest-overdue-line-leads-to-the-tasks.md) — up to five, then "and N more overdue"
- [An empty workspace offers the first project](../../../decisions/2026-11-empty-workspace-offers-the-first-project.md) — first run above the widgets, behind `@defer`
- [The activity feed composes its line](../../../decisions/2026-08-activity-feed-composes-from-parts.md) — the agent-activity widget
- [Home's rows put the title on its own line, above the meta, at every width](../../../decisions/2026-12-widget-rows-put-the-title-above-the-meta.md) — a tile is narrow at every width
- [A page keeps one gutter: the workspace's](../../../decisions/2026-12-pages-keep-one-gutter.md) — Home adds no padding of its own
- [Agents write the daily digest](../../../decisions/2026-12-agents-write-the-daily-digest.md) — an agent's digest wins for 24 hours, named by its connection; otherwise the built-in one and a hint

## Spec sections

§24 home dashboard · §25 widget model · §42–§44 AI architecture, prototype AI, optional
real AI · §45 time · §57 agent activity.

[Depth V2](../../../decisions/2026-10-depth-blur-budget.md) gives every widget the same translucent sheet without adding a blur layer per widget.


Slice 77 follows [rows open their canonical owner](../../../decisions/2026-10-rows-open-their-canonical-owner.md): shared anatomy, title-only navigation and independent write controls.
