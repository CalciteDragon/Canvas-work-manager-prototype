<!-- plan id="88" status="planned" summary="The daily digest is written by the person's connected agent over MCP instead of by a host-side AI provider, so no API key is needed" -->
# Slice 88 — Agent-written daily digest

<!-- The first line is the state marker; scripts/roadmap.mjs owns it. While the plan is in
     planned/ keep only the first five sections and keep them short. When it starts (roadmap.mjs
     start), write the rest per AGENTS.md step 1, then revise it through review (step 2) and
     record the rounds under Revisions. Before roadmap.mjs complete, write Outcome. -->

## Goal

The Home daily digest is written by the person's own connected agent over MCP, so the app
needs no AI provider key, hosted or local.

## Spec sections

§24 and §44 cover the daily digest and its failure states. §48–§54 cover MCP tools and
permissions. §71 says the mock AI provider is disposable.

## Build

- Tyler asked for this on 2026-12-15: "rewire the AI digest to run on MCP calls so we
  don't need an anthropic key". On the same day he chose (a), where the agent writes the
  digest with a tool, over (b), where the host asks for it through MCP sampling.
- (a) means a stored digest record for each workspace and day, and a
  `write_daily_digest` tool behind a write permission. `get_dashboard_context` already
  gives the agent its input. Home shows the latest digest, or an empty state that says how
  to ask an agent for one. `RealAIProvider` and the `PROTOTYPE_AI_PROVIDER=real` path go
  away.

## Done when

Claude, connected to the hosted app, is asked to write today's digest and calls the tool.
Home shows the digest live. With no digest for the day, Home shows the empty state, and no
API key is configured anywhere.

## Do not

- Schedule agents from the app. Scheduling is the client's job, such as a Claude scheduled
  task.

<!-- ───────────── Written when the slice starts ───────────── -->

## Acceptance check

<Concrete, executable steps. Commands, seeds, URLs, what you must see.>

## File-level change list

| File | Change | Responsibility |
|---|---|---|
| `<path>` | create / modify | <one line> |

## Test plan — tests first

| Test | Proves |
|---|---|
| `<file>: <name>` | <what> |

## Boundaries touched

<Which AGENTS.md boundaries this comes near, and how it stays on the right side of each.>

## Explicit non-goals

- <…>

## Open questions

- <Resolve before implementing; escalate if the answer changes the shape of the work.>

## Revisions

- **Round 1 (YYYY-MM-DD):** <what the review found and what changed>.

<!-- ───────────── Written before roadmap.mjs complete ───────────── -->

## Outcome

**Deliverables** — <what now exists and works, with file links>.

**Deliberate choices** — <decisions made and why; options rejected; links to decision entries>.

**Deviations from the plan** — <what changed mid-implementation and what caused it>.

**Deferred** — <what was left out and which slice owns it>.

**Open questions** — <what the next phase or the user must answer>.

**Documentation updated** — <the architecture folders, decisions and guides touched>.
