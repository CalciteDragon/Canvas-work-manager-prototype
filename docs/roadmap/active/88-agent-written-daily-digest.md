<!-- plan id="88" status="active" summary="The daily digest is written by the person's connected agent over MCP instead of by a host-side AI provider, so no API key is needed" -->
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

1. `pnpm test`, `pnpm lint` (with `docs:check`) and `pnpm e2e` are green.
2. **Tool.** An agent connection with the new **Write daily digest** grant calls
   `write_daily_digest({ lines })` with 1 to 6 lines of 1 to 300 characters. The tool answers the
   stored digest. Without the grant it is refused like every other ungranted tool. A malformed
   input is refused with the contract's message. The registry has 39 tools.
3. **Stored.** The data file holds at most one digest per workspace in a new `dailyDigests`
   collection: the lines, the workspace's local `date` (from the injected `Clock`), `writtenAt`,
   and the `agentConnectionId`. Writing again replaces it. A data file from before this slice,
   which has no `dailyDigests`, still loads (the collection defaults to empty).
4. **Home.** When today's digest exists, the Daily Digest widget shows its lines with
   "Written by <connection name> at <time>", and keeps the rows it draws from data (the overdue
   tasks) beneath. Otherwise it shows §43's built-in summary, as now, with one hint line:
   "Ask your agent to write today's digest." Yesterday's digest is never shown as today's.
5. **Live.** A digest written over MCP appears on an open Home without a reload, through a
   `digest.written` activity, which Recent activity also lists ("Claude wrote today's digest").
6. **No key anywhere.** `RealAIProvider`, `PROTOTYPE_AI_PROVIDER=real` and the dev panel's "real"
   AI mode are gone. The dev panel's AI failure switch stays, for §44's "only the digest fails".
7. **Hosted end to end.** `pnpm acceptance:hosted` adds: the agent writes the digest and it
   appears live on Home.

## File-level change list

| File | Change | Responsibility |
|---|---|---|
| `packages/contracts/src/digest.ts` (+ test), `index.ts` | create | `DailyDigestSchema`, `WriteDailyDigestInputSchema` (1–6 lines, 1–300 chars each, trimmed) |
| `packages/contracts/src/agent.ts` (+ test) | modify | `digest.write` in `AgentPermissionSchema` |
| `packages/contracts/src/document.ts` (+ test) | modify | `dailyDigests` collection, `.default([])`; no schema version bump |
| `packages/contracts/src/dashboard.ts` (+ test) | modify | `GeneratedContent.source` is `prototype` or `agent`; `author?` (the connection's name) |
| `packages/repositories/src/interfaces.ts`, `json-repositories.ts`, `data-store.ts` (+ tests) | modify | `DailyDigestRepository` (`findForWorkspace`, `save`), JSON implementation |
| `packages/domain/src/daily-digest-service.ts` (+ test) | create | `write(actor, input)`: agent actors only, today's date from `Clock`, replaces, records `digest.written` activity |
| `packages/domain/src/dashboard-service.ts` (+ test) | modify | Today's stored digest wins over the provider; the provider is not called then |
| `packages/domain/src/activity-service.ts` (+ test) | modify | Describe `digest.written` (entity type `digest`) |
| `packages/mcp-tools/src/tools/workspace.ts`, registry, tests, `test/harness.ts` | modify | `write_daily_digest` behind `digest.write`; `get_dashboard_context` description |
| `apps/prototype-host/api/services.ts`, `persistence/store.ts` | modify | Wire the repository and service |
| `apps/prototype-host/api/real-ai-provider.ts` (+ test) | delete | No real provider |
| `apps/prototype-host/prototype/*`, `packages/contracts/src/prototype.ts` | modify | AI modes are `mock` and `fail` only; `PROTOTYPE_AI_PROVIDER` other than `mock` refuses to start |
| `apps/web/src/app/features/dashboard/widgets/daily-digest/*` | modify | Author line for `agent`; hint for `prototype` |
| `apps/web/src/app/features/settings/agents/agent-permission-groups.ts` (+ spec) | modify | "Daily digest" group, "Write daily digest" |
| `apps/web/src/app/prototype/dev-panel/*` | modify | No "real" mode |
| `packages/prototype-data/src/seeds.ts`, `prototype/seeds/*.json` | modify | `dailyDigests: []`; `agent-heavy` gets one digest for its reference day |
| `apps/e2e/mcp.spec.ts`, `states.spec.ts`, hosted spec | modify | Real-provider journeys become the `fail` switch; agent digest journey |
| Docs | modify | Decision `2026-12-agents-write-the-daily-digest.md`; spec §24, §42–§44, §52–§54 amendments; architecture for contracts, repositories, domain, mcp-tools, prototype-host, web dashboard and settings; `docs/guides/mcp-setup.md` and `hosting.md` (how to ask Claude, and a Claude scheduled task, to write it each morning); README env table |

## Test plan — tests first

| Test | Proves |
|---|---|
| `digest.test.ts: 1–6 trimmed lines of 1–300 chars; blank, 7 lines, 301 chars refused` | The input contract |
| `document.test.ts: a document without dailyDigests parses with []` | Old files load |
| `daily-digest-service.test.ts: an agent writes today's digest; a second write replaces it` | One per workspace |
| `…: the date is the Clock's local day, not UTC` | §45 |
| `…: a user actor is refused` | Only agents write it |
| `…: records digest.written with the connection` | Activity and live |
| `dashboard-service.test.ts: today's digest wins and the provider is not called; yesterday's is ignored; provider failure still null` | Fallback |
| `mcp-tools: write_daily_digest needs digest.write; answers the digest; registry has 39 tools` | Tool and permission |
| `routes.test.ts / services.test.ts: PROTOTYPE_AI_PROVIDER=real refuses to start with a message` | No key path |
| `daily-digest-widget.spec.ts: agent digest shows lines and "Written by …"; prototype shows the hint` | Widget |
| `agent-permission-groups.spec.ts: eight grants in five groups` | No hidden grant |
| `mcp.spec.ts (e2e): an agent writes the digest and Home shows it live` | End to end, local |
| `hosted.spec.ts: the hosted agent writes the digest and Home shows it live` | End to end, hosted |

## Boundaries touched

- Contracts once: the digest and its input live in `packages/contracts` only.
- The tool calls `DailyDigestService`, never the repository.
- The service takes the day from `Clock`, never `new Date()`.
- The widget reads `GeneratedContent` through the gateway; no component learns about MCP.

## Explicit non-goals

- Scheduling from the app (a client's job, such as a Claude scheduled task).
- MCP sampling (Tyler chose the tool, 2026-12-15).
- A digest history or a person editing the digest.
- Project summaries (`generateProjectSummary` stays as is, uncalled).

## Open questions

1. **What Home shows before an agent writes today's digest.** (a) §43's built-in summary, with
   a hint to ask the agent (recommended: Home is never blank, no key, and §43 stays true).
   (b) An empty state only.
2. **Which grant writes it.** (a) A new "Write daily digest" grant, unticked by default
   (recommended: a write needs its own grant, and the person sees it). (b) Reuse
   "Read workspace overview".

Tyler's standing direction is to go with the recommended answers and not stop for questions
that don't change the shape of the work; both are taken as (a) and listed on the Gate 2 sheet.

## Revisions

