<!-- completed-record id="88" closed="2026-12-16" summary="A connected agent writes Home's daily digest through write_daily_digest; no API key anywhere" -->
# Slice 88 — Agent-written daily digest

<!-- The first line is the state marker; scripts/roadmap.mjs owns it. While the plan is in
     planned/ keep only the first five sections and keep them short. When it starts (roadmap.mjs
     start), write the rest per AGENTS.md step 1, then revise it through review (step 2) and
     record the rounds under Revisions. Before roadmap.mjs complete, write Outcome. -->

## Goal

The Home daily digest is written by the person's own connected agent over MCP, so the app
needs no AI provider key, hosted or local.

## Spec sections

§24 (Home dashboard, the digest widget), §42–§44 (the AI provider, prototype AI, optional real AI),
§48–§54 (MCP tools, agent permissions, connections), §62 (live updates), §71 (the mock AI provider
is disposable).

## Build

- Tyler asked for this on 2026-12-15: "rewire the AI digest to run on MCP calls so we
  don't need an anthropic key". On the same day he chose (a), where the agent writes the
  digest with a tool, over (b), where the host asks for it through MCP sampling.
- One stored digest per workspace, written by a `write_daily_digest` tool behind a new
  `digest.write` grant. `get_dashboard_context` already gives the agent its input. Home shows
  a digest written in the last 24 hours, with its author and time; otherwise §43's built-in
  summary with a hint to ask the agent.

## Done when

Claude, connected to the hosted app, is asked to write today's digest and calls the tool.
Home shows the digest live, with who wrote it and when. With no digest in the last 24 hours,
Home shows the built-in summary and a hint. No API key is configured anywhere.

## Do not

- Schedule agents from the app. Scheduling is the client's job, such as a Claude scheduled
  task.

## Acceptance check

1. `pnpm test`, `pnpm lint` (with `docs:check`) and `pnpm e2e` are green.
2. **Tool.** An agent connection with the new **Write daily digest** grant calls
   `write_daily_digest({ lines })` with 1 to 6 lines of 1 to 300 characters (trimmed). The tool
   answers the stored digest. Without the grant it is refused with the registry's usual
   missing-grant refusal. A malformed input is refused with the contract's message. A revoked
   connection is refused by the authenticator, as for every tool. The registry has 39 tools.
3. **Stored.** The data file holds at most one digest per workspace, in a new `dailyDigests`
   collection: `workspaceId`, the lines, `writtenAt` (from the injected `Clock`) and the
   `agentConnectionId`. Writing again replaces it. A data file from before this slice, which has
   no `dailyDigests`, still loads (the collection defaults to empty). A digest naming a missing
   connection or another workspace's connection fails the load-time integrity check.
4. **Home.** A digest written in the last 24 hours wins: the Daily Digest widget shows its
   lines and "Written by &lt;connection's current name&gt;, &lt;time&gt;" (the shared `instant` format, UTC
   like every other time in the prototype), and keeps the rows it draws from data (the overdue
   tasks) beneath. The provider is not called then. Older, or none: §43's built-in summary as
   now, plus one hint line, "Ask your agent to write today's digest." A rolling 24 hours, not a
   calendar day, because the workspace has no time zone and a UTC day would drop a US morning
   digest in the afternoon. A digest by a since-revoked connection still shows.
5. **Live.** A write records a `digest.written` activity on the connection
   (`entityType: 'agent_connection'`, no project), inside the hub-wrapped unit of work, so its
   frame goes out after the commit. `DashboardStore` already re-reads on it (it skips only
   `agent_connection.*` types). Recent activity shows "Wrote the daily digest".
6. **No key anywhere.** Nothing in this slice reads a key. The 87 plan's note that told Tyler to
   set `PROTOTYPE_AI_PROVIDER=real` and `ANTHROPIC_API_KEY` on Render is corrected.
7. **Hosted end to end.** `pnpm acceptance:hosted` adds: the agent writes the digest and it
   appears live on Home.

## File-level change list

| File | Change | Responsibility |
|---|---|---|
| `packages/contracts/src/digest.ts` (+ test), `index.ts` | create | `DailyDigestSchema`, `WriteDailyDigestInputSchema` |
| `packages/contracts/src/agent.ts` (+ test) | modify | `digest.write` in `AgentPermissionSchema` (eight grants) |
| `packages/contracts/src/document.ts` (+ test) | modify | `dailyDigests`, `.default([])`; no schema version bump |
| `packages/contracts/src/dashboard.ts` (+ test) | modify | `GeneratedContent.source` gains `agent`; `author?` |
| `packages/repositories/src/interfaces.ts`, `json-repositories.ts`, `data-store.ts` (+ tests) | modify | `DailyDigestRepository` (`findForWorkspace`, `save`); integrity: the digest's connection exists in its workspace; rewrite twice then reload |
| `packages/domain/src/daily-digest-service.ts` (+ test), `index.ts` | create | `write(actor, input)`: agent actors only (user and system refused), then `assertPermitted(actor, 'digest.write')` (the registry only declares grants); `writtenAt` from `Clock`, replaces, records `digest.written` with the summary "Wrote the daily digest" inside `unitOfWork` |
| `packages/domain/src/dashboard-service.ts` (+ test) | modify | Reads `DailyDigestRepository` and `AgentConnectionRepository` directly (no new service edge); a digest under 24 hours old wins |
| `packages/domain/src/activity-service.ts` (+ test) | modify | `digest.written` on an `agent_connection`, if its label needs a case |
| `packages/mcp-tools/src/tool.ts`, `tools/workspace.ts`, `registry.ts` (`SPEC_TOOL_NAMES`), `contract.test.ts`, `registry.test.ts`, `test/harness.ts` | modify | `write_daily_digest`; `get_dashboard_context` says `dailyDigest` may be an agent's own |
| `apps/prototype-host/api/services.ts`, `persistence/store.ts`, `apps/prototype-host/scripts/mcp-acceptance.mjs` (follows `SPEC_TOOL_NAMES`) | modify | Wiring |
| `apps/web/src/app/features/dashboard/dashboard-store.spec.ts` | modify | Pins the re-read on `digest.written` (the store only skips `agent_connection.*` types, so no code change) |
| `apps/web/src/app/features/dashboard/widgets/daily-digest/*` | modify | Author line for `agent`; hint for `prototype` |
| `apps/web/src/app/features/activity/activity-feed.ts` (+ spec) | modify | `digest.*` prints the event's summary, "Wrote the daily digest", as `ABOUT_A_PART` does |
| `apps/web/src/app/features/settings/agents/agent-connect-dialog.ts` (+ spec) | modify | `ORDER` built from `AGENT_PERMISSION_GROUPS`, so the new grant is sent; `PRESET` unchanged |
| `apps/web/src/app/features/settings/agents/agent-permission-groups.ts` and the specs that count grants and groups | modify | "Daily digest" group: "Write daily digest" |
| `apps/web/src/app/core/gateway/testing/fake-gateway.ts`, design-lab fixtures | modify | `source` values |
| Every "38 tools" (registry tests, `hosted-host.test.ts`, hosted e2e, README, AGENTS.md, spec, architecture overview, mcp-tools docs, `mcp-setup.md`) | modify | 39 |
| `apps/e2e/mcp.spec.ts`, `apps/e2e/hosted/hosted.spec.ts` | modify | Agent digest journeys; the hosted connect ticks the new grant |
| `packages/prototype-data/src/seeds.ts`, `prototype/seeds/*.json` | modify | `dailyDigests: []` |
| Docs | modify | Decision `2026-12-agents-write-the-daily-digest.md` (rolling 24 hours and why); amendment to `2026-08-prototype-ai-scope-and-fun-fact.md`; spec §24, §43, §44, §53, §54 amendments; architecture for contracts, repositories, domain, mcp-tools, prototype-host, web dashboard and settings; `mcp-setup.md` and `hosting.md` (asking Claude, or a Claude scheduled task, to write it each morning) |

## Test plan — tests first

| Test | Proves |
|---|---|
| `digest.test.ts: 1–6 trimmed lines of 1–300 chars; blank, 7 lines, 301 chars refused` | The input contract |
| `document.test.ts: a document without dailyDigests parses with []` | Old files load |
| `data-store.test.ts: a digest naming a missing or foreign connection is refused at load; written twice then reloaded loads` | Integrity |
| `daily-digest-service.test.ts: an agent writes; a second write replaces; user and system actors refused; an agent without digest.write gets PermissionDeniedError` | One per workspace, agents only, the grant enforced |
| `agent-connect-dialog.spec.ts: ticking Write daily digest sends digest.write` | The grant reaches the connection |
| `…: records digest.written on the connection; the frame is published after commit` | Activity and live |
| `dashboard-service.test.ts: a digest 23h59m old wins and the provider is not called; 24h01m old is ignored; author is the connection's current name, also when revoked; provider failure with no digest is still null` | Fallback and freshness |
| `mcp-tools: write_daily_digest refused without digest.write (names the grant); answers the digest; 39 tools; contract case` | Tool and permission |
| `dashboard-store.spec.ts: re-reads on digest.written, still skips other agent_connection frames` | Live path |
| `daily-digest-widget.spec.ts: agent digest shows lines and "Written by …"; prototype shows the hint` | Widget |
| `activity-feed spec: digest.written reads "Wrote the daily digest"` | Feed |
| `agent-permission-groups.spec.ts: eight grants in five groups` | No hidden grant |
| `mcp.spec.ts (e2e): an agent writes the digest and Home shows it live` | End to end, local |
| `hosted.spec.ts: the hosted agent writes the digest and Home shows it live` | End to end, hosted |

## Boundaries touched

- Contracts once: the digest and its input live in `packages/contracts` only.
- The tool calls `DailyDigestService`, never the repository.
- `DashboardService` reads repositories it is given; it composes no new domain service, so no new
  service edge appears.
- Times come from `Clock`, never `new Date()`.
- The widget reads `GeneratedContent` through the gateway; no component learns about MCP.

## Explicit non-goals

- Scheduling from the app (a client's job, such as a Claude scheduled task).
- MCP sampling (Tyler chose the tool, 2026-12-15).
- A digest history, or a person editing the digest.
- Removing or renaming the dev panel's `real` AI mode. It is a stub that only fails (it reads no
  key), and the §44 failure journeys use it. A rename is churn for a later cleanup.
- Project summaries (`generateProjectSummary` stays as is, uncalled).
- A workspace time zone.

## Open questions

1. **What Home shows when no agent has written a digest in the last 24 hours.** (a) §43's
   built-in summary, with a hint to ask the agent (recommended: Home is never blank, no key,
   and §43 stays true). (b) An empty state only.
2. **Which grant writes it.** (a) A new "Write daily digest" grant, unticked by default
   (recommended: a write needs its own grant, and the person sees it). Its word is "Write", not
   §53's "Modify", because there is nothing to modify. (b) Reuse "Read workspace overview".

Tyler's standing direction is to go with the recommended answers and not stop for questions
that don't change the shape of the work; both are taken as (a) and listed on the Gate 2 sheet.

## Revisions

- **Round 1 (2026-12-16):** The review found no time zone exists (the dashboard's day is UTC), so
  "today" became a rolling 24 hours from `writtenAt`. A new `digest` entity type would have broken
  the load-time integrity check and every exhaustive switch, so the activity goes on the
  `agent_connection` entity instead, and `DashboardStore` learns to re-read on it. The service runs
  inside the hub-wrapped unit of work so the frame follows the commit. Added the missing wiring
  (`WorkManagerServices`, `SPEC_TOOL_NAMES`, contract cases), every place that counts 38 tools or
  seven grants, the activity feed, integrity tests, refused actors and the dashboard's direct
  repository reads. Removing the `real` mode was dropped: it reads no key and is only a failure
  stub. The seeded digest was dropped (it would never be fresh). Corrected the 87 plan's note that
  told Tyler to set an Anthropic key on Render.
- **Round 2 (2026-12-16):** The grant is enforced by the domain service (`assertPermitted`), not
  the registry, so `write` checks it and a test proves it. The connect dialog rebuilt the selection
  from a hard-coded list of seven, which would have dropped the new grant; it now follows the
  groups. The feed lives in `features/activity`, and the digest's line comes from its summary.
  `DashboardStore` needs no change. The reviewer's other checks held (the connection entity, the
  integrity scope, commit timing, the domain rule). Review closed.

## Outcome

**Deliverables** — `write_daily_digest` ([`tools/workspace.ts`](../../../packages/mcp-tools/src/tools/workspace.ts))
behind a new grant, **Write daily digest** (`digest.write`, off by default), calls
[`DailyDigestService`](../../../packages/domain/src/daily-digest-service.ts), which keeps one digest per workspace in
`dailyDigests` and records `digest.written` on the connection. `DashboardService` prefers a digest written in the last 24
hours and then does not call the provider. Home says "Written by &lt;name&gt;, &lt;time&gt;", or shows the built-in summary with
"Ask your agent to write today’s digest."; the activity feed says "Wrote the daily digest", and Home follows live. The
registry holds 39 tools. Journeys: [`mcp.spec.ts`](../../../apps/e2e/mcp.spec.ts) and the hosted spec.

**Deliberate choices** — A tool, not MCP sampling (Tyler, 2026-12-15); a rolling 24 hours because the workspace has no
time zone; the activity on the `agent_connection` entity, so no new entity type; Open questions 1 and 2 taken as (a)
([decision](../../decisions/2026-12-agents-write-the-daily-digest.md)).

**Deviations from the plan** — Review added a guard: a digest dated after now is not fresh (the prototype clock can move
back). An older e2e (JC3) now expects the digest group's note too. The import lint learned `DailyDigestRepository`.

**Deferred** — Claude writing the digest on the real Render deploy is Tyler's check after the merge to `main`. A
workspace time zone, a digest history, and removing the dev panel's `real` AI mode stay out.

**Open questions** — None new beyond the time zone.

**Documentation updated** — The decision and its index row; amendment to
[what counts as AI](../../decisions/2026-08-prototype-ai-scope-and-fun-fact.md); spec §24, §43, §44, §53, §54;
[mcp-setup](../../guides/mcp-setup.md) and [hosting](../../guides/hosting.md); architecture for contracts,
repositories, domain, mcp-tools, prototype-host, web and prototype-data.
