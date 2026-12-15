<!-- completed-record id="83" closed="2026-12-04" summary="Redesign slice 8: Connect agent in Settings › AI & Agents (name, preset read grants, a setup step with the token, HTTP settings and stdio line), Connection setup on every live card, a confirmed permanent Revoke, revoked cards with no grant, per-card saved cues; T10 completes in 3 clicks and 3 typed characters; Gate 2 passed" -->
# Slice 83 — Agent connections

**State (2026-12-04):** **Closed. Gate 2 passed; real use done (one defect fixed); see the Outcome.** Gate 2: the user said "pass the gate" on 2026-12-04, on the sheet built from `1d21f03` against `ca5af95` (194 pairs, 0 gate failures); passing also accepts the button name "Connection setup for X". Open question 3: (a), T10's baseline is 3 clicks and 3 typed characters ([decision](../../decisions/2026-12-t10-baseline-is-the-connect-path.md)). Open question 5: (b), product words with no seed note, as built in `5cef045`; W4-022 and C82-W4-011 close, and 12 records stay open by decision. Open questions 1, 2, 4 and 6 stand on their recommendations. Step 7: an HTTP and a stdio MCP client configured from the setup step's copied settings worked and were refused after Revoke; the stdio note was wrong (fixed, `e9e8501`). Earlier: **Steps 0–6 done; waiting on Gate 2.** Step 6: four review passes over `git diff
041936a..HEAD` (correctness against R1–R7, the security of the connect, setup and revoke routes, accessibility,
tokens, tests that assert the wrong thing, docs drift); the per-step reviews had been skipped, so each pass read the
whole diff. *Pass 1* found: `POST /api/agent-connections` parsed the body before the domain refused an agent, so an
agent bearer with a malformed body got 400, not 403 (the route now calls `assertUserActor` first; tested with a
blank name, an unknown permission, no body and the persona header beside the bearer); no test held a revoked or
unknown bearer to 401 on the two new routes, or a product-made token to 401 on `/mcp` once revoked (only the
acceptance script did; `routes.test.ts` and `handler.test.ts` now do, and stdio already did); the connect dialog's
specs did not pin focus on the token when the setup step opens, Escape staying inside the dialog, or Escape and
Cancel being ignored while connecting (all held; now pinned); J2 focused Done by script instead of tabbing to it
from the token (it now tabs, and checks a reopened setup opens on its token); docs drift (a stacked doc comment on
the page, `mcp-transport/what.md` still saying the authenticator reads a fixture table, the walkthrough's Revoke
step). *Pass 2* found: three "Connection setup" buttons with one name (now "Connection setup for X", as Revoke is
"Revoke X"; tested first, J2 and J6 follow); the permission fieldset's legend sat 2 px in from its groups (the
browser's legend padding); R5.2's saving-card buttons were not asserted (now `aria-disabled` and inert, the other
card's not); J2 raced the page's first render under load (it waits for the cards). *Pass 3* found the Connect
dialog's name refusal silent to a screen reader (focus never moves, since it is already on the field; now
`role="alert"`, as Add workstream's is; tested first) and the MCP guide not naming Connection setup or the
confirmed Revoke. *Pass 4* re-read the fixes and the rest of the diff (the token rule's one-token-per-connection
check, the domain's live-duplicate rule, the revoke and connect dialogs' pending guards, per-card busy and its
timers, the tokens in the new SCSS, the gateway boundary, T10's script) and found nothing material. Verified: the
host suite 308/308, the web suite 1851/1851, `agent-acceptance` (step 7: connect, `/mcp`, revoke, 401), the
`build-sheet` tests 125/125, and `agent-connections.spec.ts` 6/6 on the cloud config (J2 3/3 at `--repeat-each 3`
after its fix). Step 5: profile `83` in `build-sheet.mjs` (with tests): the seven contexts checked and paired, the
connect dialog and setup step after only, `settings-agents` and `settings` as Must change cells, every other cell
held, the step 0 task counts, and T10 completed within 3 clicks and 3 typed characters where the baseline is the
known dead end. The `ca5af95` before matrix was captured under `UX_BEFORE=ca5af95` (the rig's host runs from the
working tree); the after matrix, the seven contexts and the core tasks at `1d21f03` (the last UI change). Sheet:
`apps/e2e/ux-output/slice83-sheet/index.html` (run from `apps/e2e/ux-output`: `node
../../../docs/roadmap/70-ui-ux/tooling/build-sheet.mjs ca5af95 1d21f03… slice83-sheet --profile 83`): 194 matrix
pairs, 8 of them Must change, 14 context checks all passing, every core task at its step 0 count and T10 at 3 and 3,
**0 gate failures** on the first run. T12 was blocked once ("the failed section offers no Try again") and completed
on a re-run of the tasks alone, as at 82.3. For Gate 2: Open question 3 (T10's measure; the sheet holds it to
(a)'s 3 and 3) and Open question 5 (R6.3 landed on (b), in its own commit, `5cef045`) are the user's. Earlier:
**Steps 0–4 done. Open question 5 is still the user's:** R6.3
landed on the recommendation (b), in its own commit, so it can be reverted alone if the user picks (a). Its empty
state says "No agent is connected to this workspace yet. Connect one to let it read or change your work." with no
seed hint (J3 asserts it; the scaffolding decision has a pending amendment). Open question 3 waits for Gate 2. Step 4 (R5, R6.1, R6.2): busy is a set of ids (`isBusy`), so only the saving card's boxes and
buttons take `aria-disabled` (its box clicks prevented, focus kept) and other cards write; each card's status
line says "Saving…", then "Saved. Claude’s next call uses it." for `TOAST_DISMISS_MS`; the cards adopt
`AgentPermissionGroups` (four groups, two columns from 48rem, the checkbox names and data hooks kept) in a card
capped at `--layout-reading-width`; the intro and the Settings line read as R6.2. J5 green; `placement`, `mcp`,
`web`, `phone-layout`, `primitives`, `lifts`, `feedback` and `navigation-tree` green. Earlier: **Steps 0–3 done.** Step 3 (R3, R4): `AgentRevokeConfirm` (Cancel then
Revoke, "Revoking…" with `aria-disabled`, a failure kept in the dialog with Try again); the store's `revoke`
reaches its caller and `revokeError` and its page alert are gone; on success the revoked card's heading takes
focus and its `role="status"` line says "Revoked. Cursor can’t make calls any more."; a revoked card draws one
sentence and no checkbox, Revoke or Connection setup. Decision
[revoking is confirmed and permanent](../../decisions/2026-12-revoking-an-agent-is-confirmed-and-permanent.md). J4
green (W1-053 re-measured: live Revoke `button--danger`, opacity 1). Earlier: **Steps 0–2 done.** Step 2 (R2.2, R2.3): `GET /api/agent-connections/:id/setup`
(the domain's `get`; 409 for a revoked connection, 403 for an agent bearer); `AgentGateway.setup`; each live card's
Connection setup reopens the setup step (a failed read is a `Failure` with Try again in the dialog; Done, Escape and
Cancel return focus to that button); the roster lists every connection (the dead skip is removed). J6 and J2's
Connection setup line green. Earlier: Step 1 (R1, R7): `CreateAgentConnectionInputSchema`
and `AgentConnectionSetupSchema`; the token rule (`tokenFor` always answers, `connectionIdFor` with the fixture table
as an argument); `AgentConnectionService.create` (trimmed, blank and live-duplicate names refused with
`{ field: 'name', existingName }`, `agent_connection.created` "Connected \"Zed\"" — straight quotes, as the
service's other summaries); the authenticator resolves through `connectionIdFor`; `POST /api/agent-connections`
with `mcpUrl` from `main.ts`'s bound port; the stdio test and acceptance step 7 (connect, `/mcp`, revoke, 401);
`AgentGateway.connect`; `AgentConnectDialog` with its setup step, `AgentPermissionGroups` (the dialog only, until
Step 4) and `agentClientSettings`; Connect agent in the header. J1–J3 green (J2 without Connection setup, J3
without the empty sentence). T10 on the rig: **3 clicks and 3 typed characters**, no dead end, and the token
answers `initialize` on the rig host's `/mcp`; every other core task at its Step 0 count. Initial bundle 958.50 kB.
Earlier: **Step 0 done.** Steps 0–4 proceed on Open questions 1, 2, 4 and 6's
recommendations (the user overrode none at hand-off); Open question 5 is still the user's, so R6.3 lands in its own
commit in Step 4, and Open question 3 waits for Gate 2. Step 0: `CURRENT_SLICE = 83`; the rig
(`apps/e2e/ux/slice83.config.ts`, ports 4259 and 4359, `.prototype/ux-slice83.json`); the `ca5af95` baseline build
(initial 958.32 kB) under `apps/e2e/ux-output/slice83-baseline-web/`; and the before evidence under
`apps/e2e/ux-output/ca5af95/` from `apps/e2e/ux/agent-connections-verification.ts`: `settings-agents`,
`agent-revoke-confirm` (one click revokes Cursor, no dialog), `agent-revoked-card`, `agent-saved` (Claude's PATCH
held: no cue, and all 21 checkboxes and three Revokes disabled), `agents-empty-alex` (the seed sentence), light 1440
and dark 375, axe clean and no console errors in all. Core tasks: T01 2 clicks, T02 3, T03 10, T04 1, T05 2, T06 2,
T07 3, T08 4, T09 1, T11 1, T12 1; T10 blocked at "Find Connect agent control" (0 clicks). Re-confirmed at the
baseline: W1-053 stays stale (live Revoke `button button--danger`, opacity 1, pointer; disabled 0.5, default
cursor), and L1-027's half stands (each card 1152 px wide at 1440 with its content ending 657 px in; the second card
starts at 669 of 900). The plan is written from the code at `041936a` (Slice 82.4 merged); planning verified every
routed record (Findings closed).

## Goal

A person can connect a new agent from Settings › AI & Agents, see what it needs to reach the prototype, and
manage and revoke it there with clear consequences, so core task T10 ends in a working connection instead of a
dead end.

## Spec sections

- **§53** (Settings › AI & Agents), as corrected at Slice 70 Gate 1: "AI & Agents also lets a person connect a new
  agent: name it, choose its permissions, and see how to point an MCP client at the prototype." This slice builds
  that sentence.
- **§51** (prototype MCP authentication) and **§52** (connection records): the token stays a pointer with "no
  production security value", and the connection record stays §52's shape.
- **§59** (HTTP and stdio): a connection made in the product works over both, with no restart.
- **§46** (the development panel's Agent connection roster): it stays, read-only, and lists new connections too.
- **§57** (activity): a connect is recorded, as an update and a revoke already are.
- **§61** (prototype API): two new routes.
- **§80** (never build production OAuth, secret management or invitations): the boundary for every option below.
- **§21** (tokens only), **§77** (verify in real use) and **§78** (decisions recorded).
- The [overhaul protocol §6–§8](../../guides/ui-ux-overhaul-protocol.md#6-phase-3--slice-plan) and the
  [Gate 3 answers](../70-ui-ux/comb-82/gate3.md#gate-3-answers) set the scope; the umbrella's
  [proposed slice sequence](../completed/70-ui-ux-overhaul.md#proposed-slice-sequence-layer-order-re-confirm-at-planning)
  item 8 is the brief: "Its token mechanism is the first design question. Address the T10 blocker first."

## Build

A cross-system slice, as [connecting an agent becomes a product surface](../../decisions/2026-10-agent-connections-are-a-product-surface.md)
foresaw: contracts (one input and one answer schema), domain (`AgentConnectionService.create`), prototype-data
(the token rule), host (two routes and the authenticator's lookup), web (the page, the gateway and its fake), the
rig (T10) and docs. No MCP tool changes: `packages/mcp-tools` has 38 tools and none manages connections, because
`AgentConnectionService` is user-actors-only and `AgentPermissionSchema` has no `agents.*` member
([permissions live on the actor](../../decisions/2026-08-permissions-live-on-the-actor.md)). That stays true.

**Since Slice 82.4**, live work under an archived project is refused at commit. This slice writes no archived
project state; if a journey needs one, it archives with the group or loads a document (which repairs it), never
writes it straight to a repository.

### Routed records

| Group | Records | Rule |
|---|---|---|
| No way to connect an agent (T10's dead end) | C82-L7-006, C82-W1-001, C82-W2-012, C82-W3-008, C82-W4-010; Gate 1 L7-015, W1-052, W2-031, W3-020, W4-023 | R1, R2, R7 |
| Revoke is one click and silent; permissions save silently | Gate 1 L3-023 | R3, R5 |
| A revoked card still shows a grant | C82-L6-008; L3-023's revoked-card half | R4 |
| Revoke's look | Gate 1 W1-053 | stale; J4 re-measures |
| Carried by earlier slices | L1-027 (S3, Slice 77), Revoke's raw failure text (Slice 78's one exception to L6-003), checkboxes disabled on every card while one saves (Slice 75) | R3.3, R5, R6 |
| Open by decision, on this page | W4-022, C82-W4-011 (the empty state's seed sentence) | R6.3, only under Open question 5 (b) |

### R1 — Connect an agent (the T10 blocker; every S1)

- **R1.1 Domain.** `AgentConnectionService.create(actor, { name, permissions })`, user-actors-only like every
  other method. The name is trimmed; a blank name is refused (`DomainRuleError`, said beside the field); a name
  equal (case-insensitive) to one of this person's live connections is refused, so headings and "Revoke X" stay
  distinct. The id comes from `IdGenerator` (`agent-` prefix), `createdAt` from `Clock`, `revoked: false`, no
  `lastUsedAt`. It records `agent_connection.created`, "Connected “Zed”", as `updatePermissions` records its event
  (`agent-connection-service.ts:60-87`), after the insert, so the event's identity capture can read the target. The domain still knows nothing about tokens.
- **R1.2 Contracts.** `CreateAgentConnectionInputSchema` (`name` 1–60 characters after trim; `permissions` unique,
  as `UpdateAgentPermissionsInputSchema` refines them) and `AgentConnectionSetupSchema`
  (`{ connection: AgentConnection, token: string, mcpUrl: string }`) in `packages/contracts/src/agent.ts`.
  `AgentConnectionSchema` gains no field, and `SCHEMA_VERSION` stays 6 (under Open question 1 (a)).
- **R1.3 The token rule (Open question 1 (a)).** `packages/prototype-data/src/agent-tokens.ts` keeps
  `PROTOTYPE_AGENT_TOKENS` (§51's three strings, unchanged) and gains the rule for every other connection: its
  token is `prototype-` followed by its id (`prototype-agent-1a2b3c4d`). `tokenFor(id)` answers the fixture string
  where there is one, else the derived one, so it never answers `undefined`; `connectionIdFor(token)` answers the
  fixture's id, else the id a `prototype-agent-…` token names, unless that id has a fixture token (one token per
  connection). `connectionIdFor(token, fixtures = PROTOTYPE_AGENT_TOKENS)` takes the fixture table as an
  argument, so the authenticator's `tokens` option (kept for tests) replaces the fixtures and the derived rule
  still applies beside it. The authenticator takes `connectionIdFor` in place of its table lookup
  (`prototype-agent-authenticator.ts:63`); everything after that line is unchanged: the live record decides,
  and a revoked or missing connection is the same 401. `createApi` (`services.ts:84`) builds the one
  authenticator that the REST context (`api/context.ts:47`), `/mcp` (`mcp/handler.ts:63`) and stdio
  (`mcp/stdio.ts:141`, after reloading the file on every call) all call, so revocation is honoured on every
  path by the same live read. Why a token derived from a visible id is acceptable here is Open question 1's
  *Why a guessable token is acceptable*.
- **R1.4 Host.** `POST /api/agent-connections` answers `AgentConnectionSetup` (201) for the created connection;
  `GET /api/agent-connections/:id/setup` answers the same for one of this person's live connections, through
  `AgentConnectionService.get` (ownership and user-actor checks stay in the domain) and refuses a revoked one with
  409 (`rule_violation`). Both routes refuse an agent bearer with 403 (`assertUserActor`'s
  `PermissionDeniedError`), so no agent can read a token or make a connection through the product API. `mcpUrl` is the host's own `http://127.0.0.1:PORT/mcp`, passed from `main.ts` into the
  route context. `GET /api/agent-connections` still answers bare connections, and its no-token test
  (`routes.test.ts:1026-1036`) holds.
- **R1.5 Web.** `AgentGateway` gains `connect(input)` and `setup(id)`; the HTTP gateway and the fake gateway
  implement them. The page header gains a primary **Connect agent** button, present with or without connections
  and at every width. It opens a dialog lift (`lift lift--dialog`, as `project-archive-confirm` is): "Connect an
  agent", a Name field, the permission groups of R6.1 (built in Step 1 as one shared fragment for the dialog;
  the cards adopt it in Step 4) with the four read grants checked (Open question 6 (a)),
  and a footer of Cancel then **Connect** (the commit last, [dialog actions end with the
  commit](../../decisions/2026-11-dialog-actions-end-with-the-commit.md)). A blank name is caught in the dialog
  before any request ("Give the agent a name."); the host's refusals (400 `invalid_request` from the contract,
  409 `rule_violation` for a duplicate name) are field refusals too. A refusal is said beside the field and
  keeps the dialog open with the typed name; any other failure is a `Failure` inside the dialog. On success the
  dialog becomes **R2's setup step** for the new connection, and the new card is in the list behind it.
  Escape and Cancel close it with focus back on Connect agent. The custom creation dialog gives no toast
  ([one toast with Undo](../../decisions/2026-10-feedback-is-one-toast-with-undo.md): creation dialogs suppress it).

### R2 — The setup says how to point a client at it (L7-015, W1-052, and §53's correction)

- **R2.1 The setup step.** Titled "Set up Zed", it shows: the token in a read-only field with **Copy token**; the
  HTTP setting, a JSON block naming `mcpUrl` and `Authorization: Bearer` plus the token, with **Copy settings**; the
  stdio line, `CWM_MCP_TOKEN=…` with `pnpm mcp:stdio`, and the one-writer note ("Stop the host before an agent
  writes over stdio", from [stdio token and live auth](../../decisions/2026-08-stdio-token-and-live-auth.md) and
  [one writer per data file](../../decisions/2026-09-one-writer-per-data-file.md)); and one sentence of what it
  is: "This token only works on this computer, while the prototype runs." Copy writes to the clipboard, says
  "Copied" in a `role="status"` beside it, and swallows a clipboard failure (the text is selectable), as the
  roster does. The snippets are built by one pure function, `agentClientSettings(setup)`, in
  `features/settings/agents/agent-client-settings.ts`. **Done** closes the dialog and moves focus to the new
  card's heading; on a new connection's setup step Escape does the same, since the connection already exists
  and there is nothing to cancel.
- **R2.2 Every live card reopens it (Open question 2 (a)).** Each live card's footer gains **Connection setup**,
  which reads `setup(id)` and opens the same step for that connection; Claude's shows
  `prototype-user-a-readwrite`. A revoked card has none (R4). The read's failure is a `Failure` in the dialog
  with Try again. Opened from a card, Done, Escape and Cancel return focus to that card's Connection setup
  button (R2.1's move to the heading is for a new connection only).
- **R2.3 The roster.** The development panel's roster (`runtime.ts:63-70`) now lists every connection, because
  `tokenFor` always answers; its skip stays as dead-safe code or goes (Step 2 decides with its test). Its hint text
  is TH12 scaffolding and stays as written.

### R3 — Revoke is deliberate and permanent (L3-023; Slice 78's carried Revoke text)

- **R3.1 Confirmation (Open question 4 (a)).** Revoke opens a danger dialog: "Revoke “Cursor”?" and "Cursor’s next
  call is refused, and none of its permissions apply. This can’t be undone: to let it back in, connect it again
  as a new agent." Footer: Cancel, then **Revoke** (`button--danger`, last). While it writes, Revoke reads
  "Revoking…" with `aria-disabled`. Escape and Cancel return focus to the card's Revoke button.
- **R3.2 Success.** The dialog closes, the card turns into R4's revoked card, and focus goes to its heading; the
  card's `role="status"` line says "Revoked. Cursor can’t make calls any more." No toast and no Undo: the record
  asks for "either reversible or stated to be permanent", and R3.1 states it.
- **R3.3 Failure in the dialog.** A refused or failed revoke stays in the dialog as a `Failure` ("Couldn’t revoke
  Cursor. Try again.", the reason under Details), with the dialog open. `revokeError` and its raw page alert
  (`agent-connections-page.html:14-16`, `agent-connections-store.ts:21-25`) go, which ends Slice 78's one named
  raw-text exception to L6-003.

### R4 — A revoked connection says what applies (C82-L6-008)

A revoked card keeps its heading, the **Revoked** pill and "Last used", and replaces the permission fieldset and
the disabled Revoke with one sentence: "Revoked. It can’t make calls, and none of its permissions apply." No
checkbox, checked or not, is drawn for it, so nothing reads as a grant in force. The record keeps its
`permissions` (§52's shape is unchanged; the authenticator already refuses before they are read).

### R5 — A permission change says it saved (L3-023; Slice 75's carried busy state)

- **R5.1 Per card.** Toggling a permission shows "Saving…" in that card's `role="status"` line within 100 ms,
  then "Saved. Cursor’s next call uses it." for the toast's dismiss time (`TOAST_DISMISS_MS`), then nothing.
  The failure path (Slice 75's per-card `Failure`, checkbox reverted) is unchanged.
- **R5.2 Busy is per card.** While one card writes, only that card's checkboxes and buttons take `aria-disabled`
  (focus stays where it is, which `disabled` would drop to `body`); other cards stay operable. `aria-disabled`
  does not stop a native checkbox from moving, so the saving card's checkbox clicks are prevented
  (`preventDefault`) and the box does not move; the whole-set write stays race-free
  (`UpdateAgentPermissionsInputSchema`'s comment). The store's single `busy` becomes a set of ids.

### R6 — The page reads as a place to connect and manage agents

- **R6.1 Grouped permissions (L1-027).** The seven grants are drawn as four labelled groups, one row each:
  Projects (Read, Modify), Tasks (Read, Modify), Reflections (Read, Write), Workspace overview (Read, with its
  wider-grant note). Two columns from 48rem, one below; the card's inline size is capped at the existing
  `--layout-reading-width`, so the card fits its content and two cards begin on a 900 px screen at 1440. Checkbox
  names stay "Read projects", "Modify tasks" and so on, and the data hooks stay (`data-connection-id`,
  `data-agent-permission`, `data-permission`, `data-agent-permission-error`, `data-agent-revoke`), so
  `placement.spec.ts`, its verification script and the walk's locators hold.
- **R6.2 Words.** The intro becomes "Connect an agent and choose what it may do. Changes take effect on its next
  call, with nothing to restart." (W1-052: the old copy implied agents just appear.) Settings' AI & Agents line
  becomes "Connect agents and choose what each may do."
- **R6.3 The empty state (Open question 5).** Under (a), the sentence stays as written and Connect agent sits
  above it. Under (b), it becomes "No agent is connected to this workspace yet. Connect one to let it read or
  change your work." and the seed hint goes, which closes W4-022 and C82-W4-011.

### R7 — T10 completes in the rig

`apps/e2e/ux/tasks.ts`'s T10 becomes: inspect the permission labels; click Connect agent; type "Zed"; click
Connect; read the token (asserted `prototype-agent-…`); click Done; postcondition, a "Zed" card is on the page and
the token answers `initialize` on the rig host's `/mcp` (outside the click count). The expected count is 3 clicks
plus 3 typed characters (the read grants are preset); Open question 3 decides what T10 is measured against.

## Done when

- Every routed record is verified and classified at the plan's base (done at planning; Step 0 re-confirms at the
  baseline build).
- A person in any persona can connect an agent from Settings › AI & Agents, copy what a client needs, and that
  client's next call over HTTP or stdio succeeds with the chosen permissions, with no restart.
- Revoke is confirmed, permanent and said so; a revoked card shows no grant; a permission change says it saved.
- T10 completes with no dead end, measured as Open question 3 says.
- The sheet has zero gate failures, the user passes Gate 2, and real use (including a real MCP client using a
  token made in the product) is recorded under slice 83.
- The initial bundle stays under the 1,150 kB ceiling, with the ceiling unchanged.

## Do not

- Build OAuth, token rotation, expiry, secrets storage or anything else §80 forbids. The token stays a pointer
  with no security value.
- Add an MCP tool that manages connections, or an `agents.*` permission.
- Take on Slice 22's confirmations (§58): no per-connection "ask me first" setting and no approval queue.
- Remove or reword the development panel's roster or other TH12 scaffolding, except R6.3 under Open question 5 (b).
- Take on redesign slice 9's vocabulary (raw permission keys in the roster, "Last used" wording) or Slice 81.1's
  Recent Agent Activity layout.
- Raise the bundle ceiling.

<!-- ───────────── Written when the slice starts ───────────── -->

## Scope check

**This is a redesign slice under the overhaul protocol** (redesign slice 8), so the protocol §6 extras, a
before/after sheet and Gate 2 apply. It is also the umbrella's one cross-system slice: one service method, two
routes, one prototype-data rule and two contract schemas, with no seed, document or MCP tool change under Open
question 1 (a).

**Scope review.** The [product-surface decision](../../decisions/2026-10-agent-connections-are-a-product-surface.md)
asks for this slice to have "its own Gate 1-style scope review". This plan is that review's subject: the user
reads the Goal, this Scope check, the Do not list and the Open questions at hand-off, before Step 0, and may
narrow the scope or override any recommendation then. Silence lets Steps 0–4 proceed as *Before any answer*
says; it does not answer Open questions 3 or 5.

**Size.** 13 routed records (10 S1, 3 S2), one carried S3 and two carried items, all on one page. Ten of the
records are one missing control. The sheet covers one matrix surface (`settings-agents`), the Settings index
line and six runtime contexts, which fits one review screen. No split.

## Findings closed

**10 S1 and 2 S2 routed records stand; 1 S2 is stale.** Verified at `041936a` by the code and by a probe of the
running app (agent-heavy as Demo at 1440, as Alex at 1440, as Demo at 375 touch; the development panel; MCP
`initialize` with a fixture token and an unknown one). Each has a journey (J*n*, Acceptance item 4), a component,
domain or host test (T) and, where visible, a pair (P).

| Record(s) | Sev | At `041936a` | Probe | Evidence |
|---|---|---|---|---|
| C82-L7-006 | S1 | stands | main holds no connect action; its only link is the breadcrumb "Settings"; buttons and links named connect, add or new agent: 0 | R1.5, R2; J1; T page; P `settings-agents` |
| C82-W1-001 | S1 | stands | page buttons are the theme toggle, the sidebar's New project and Revoke ×3 | R1.5; J1; T page; P `agent-connect-dialog` |
| C82-W2-012 | S1 | stands | at 375 touch, Menu › AI & Agents: main's buttons are Revoke ×3 | R1.5; J3; P `settings-agents` 375 |
| C82-W3-008 | S1 | stands | the template's only controls are the seven checkboxes and Revoke per card (`agent-connections-page.html:31-74`) | R1.5; J2 (keyboard) |
| C82-W4-010 | S1 | stands | as Alex: heading, intro, the empty sentence, nothing else | R1.5, R6.3; J3; P `agents-empty-alex` |
| Gate 1 L7-015 | S1 | stands | the only tokens in the UI are the development panel's roster (`prototype-user-a-readwrite`, `-readonly`, `-revoked`) | R2.2; J6 |
| Gate 1 W1-052 | S1 | stands | intro still "What each connected agent is allowed to do…" | R1.5, R6.2; J1 |
| Gate 1 W2-031 | S1 | stands | as C82-W2-012 | R1.5; J3 |
| Gate 1 W3-020 | S1 | stands | as C82-W3-008 | R1.5; J2 |
| Gate 1 W4-023 | S1 | stands | as C82-W4-010; Sam is the same (every seeded connection belongs to `user-demo`, `seeds.ts:165-178`) | R1.5; J3 |
| C82-L6-008 | S2 | stands | Retired assistant's card: "Revoked", "What Retired assistant may do", "Read projects" checked and disabled | R4; J4; T page; P `agent-revoked-card` |
| Gate 1 L3-023 | S2 | stands | Revoke on Cursor: no dialog, no Undo, no status text; the card then keeps its grid and a disabled Revoke; a toggle with the PATCH held 1.5 s shows no pending or saved text | R3, R4, R5; J4, J5; P `agent-revoke-confirm`, `agent-saved` |
| Gate 1 W1-053 | S2 | **stale**, closed by Slice 72 (`d285b7b`, `button--danger`) | live Revoke: danger text, tint and border at full opacity, pointer cursor; disabled: the same at 0.5 opacity, default cursor | J4 re-measures; R4 removes the disabled one |
| L1-027 (carried, Slice 77) | S3 | partly stands | Claude's card is 1152 px wide and its content ends 657 px in; seven flat rows; the second card now starts at 669 of 900 px, so the "only one fits" half is gone | R6.1; P `settings-agents` |
| Revoke's raw failure (carried, Slice 78) | — | stands | `revokeError` holds `messageOf(e)` and the page shows it in a bare `role="alert"` | R3.3; J4 |
| Busy on every card (carried, Slice 75) | — | stands | with Claude's toggle pending, Cursor's checkboxes are disabled | R5.2; J5 |
| W4-022, C82-W4-011 (open by decision) | S2 | stand | as Alex: "No agent has been connected… Load the agent-heavy seed from the development panel to see one." | R6.3 under Open question 5 (b) only |

The S1 count is the tally's ten (`tally.json` `openS1`). **Stop-rule arithmetic:** this slice closes every open
S1. The three routed S2 records (C82-L6-008, L3-023, W1-053) leave the S2 count; under Open question 5 (b), so do
two of the fourteen open by decision, which would leave twelve and give slices 9 and 81.1 two records of slack
under the fewer-than-15 rule. The Outcome reports counts from `tally.json`, not from this table.

## Acceptance check

Run on the slice's final commit. "Sees" means a running app or a passing test named here.

1. `pnpm test` and `pnpm lint` are green. `pnpm docs:check` runs after the root docs tests, never at the same time.
2. `pnpm --filter web build`: initial total under 1,150 kB; `git diff 041936a -- apps/web/angular.json` is empty.
3. `pnpm --filter @cwm/e2e exec playwright test agent-connections.spec.ts mcp.spec.ts placement.spec.ts web.spec.ts phone-layout.spec.ts primitives.spec.ts lifts.spec.ts feedback.spec.ts navigation-tree.spec.ts`
   passes. The full `pnpm e2e` runs once, on the user's Mac mini, and the Outcome says if any part was not re-run
   after a later fix.
4. **Journeys**, in a new `apps/e2e/agent-connections.spec.ts` unless named. Each seeds `agent-heavy` first and
   sets the clock to `SEED_NOW`. 1440 with a mouse unless named; "375 touch" uses `hasTouch` and `isMobile`.
   - **J1 (connect, Demo).** On `/settings/agents`, Connect agent opens "Connect an agent" with Name focused and
     Read projects, Read tasks, Read reflections and Read workspace overview checked. Type "Zed", tick Modify
     tasks, press Connect: the dialog says "Set up Zed", the token field's value matches `^prototype-agent-`, the
     settings block names `http://127.0.0.1:` and `/mcp`, and Copy token says "Copied". Done: the dialog closes,
     focus is on the heading "Zed", and its card shows Modify tasks checked. With that token, `initialize` and
     `tools/call list_projects` on the test host's `/mcp` answer 200 with Demo's projects, and `create_task`
     succeeds; the card said "Never used" before the call and, after a reload, starts "Last used:" (not "just
     now": the stamp comes from the host clock set to `SEED_NOW`, while the page measures from the browser's
     `Date.now()`, `agent-connections-page.ts:100-104`). (The intro's new words are J5's, since R6.2
     lands in Step 4.)
   - **J2 (keyboard).** From the skip link, Tab reaches Connect agent before any card; Enter opens it; Connect with
     an empty name says "Give the agent a name." beside the field and keeps focus there; "claude" says a
     connection called Claude already exists; Escape closes with focus on Connect agent. A full keyboard connect
     (Tab, type, Tab to Modify tasks and Space, Enter on Connect, Enter on Done) ends on the new heading. Claude's
     Connection setup, opened by Enter and closed by Escape, returns focus to that button.
   - **J3 (375 touch, Alex).** As Alex, Menu › AI & Agents: Connect agent is visible without scrolling and is at
     least 44 px tall; connect "Desk helper"; its card appears; its token's `list_projects` answers only Alex's
     projects. Under Open question 5 (b), the empty sentence before the connect has no "agent-heavy" (this
     assertion is added in Step 4, with R6.3).
   - **J4 (revoke).** Revoke Cursor: a dialog says "Revoke “Cursor”?" and "This can’t be undone"; Cancel closes it
     with focus on Cursor's Revoke and Cursor still live. Revoke again, confirm: Cursor's card has the Revoked pill,
     the sentence "Revoked. It can’t make calls, and none of its permissions apply.", no checkbox and no Revoke
     button; `prototype-user-a-readonly` now gets 401 on `/mcp`. Retired assistant's card is the same (C82-L6-008).
     With the revoke route answering 500, confirming keeps the dialog open with "Couldn’t revoke Cursor. Try
     again." and no page-level `role="alert"`. Live Revoke is drawn with `button--danger` at full opacity (W1-053).
   - **J5 (saved).** With Claude's PATCH held 1 s, ticking Modify projects shows "Saving…" in Claude's card within
     100 ms while Cursor's checkboxes stay operable; then "Saved. Claude’s next call uses it."; Claude's token can
     now call `create_project`. The intro reads "Connect an agent and choose what it may do…" (R6.2).
   - **J6 (setup for a seeded connection).** Claude's Connection setup shows `prototype-user-a-readwrite`; Retired
     assistant has no Connection setup; `GET /api/agent-connections` carries no `token` (`routes.test.ts` too).
   - **T10** completes in the rig with no dead end, at 3 clicks and 3 typed characters, or the count Open
     question 3 accepts.
5. `apps/prototype-host/mcp/stdio.test.ts`: a connection created through the domain authenticates by its derived
   token as `CWM_MCP_TOKEN`, and is refused on the next call after it is revoked.
6. `pnpm --filter @cwm/prototype-host agent-acceptance` extends to: connect through `POST /api/agent-connections`,
   call `/mcp` with the answered token, revoke, and see 401 on the next call.
7. The sheet (profile `83`) has zero gate failures, and the user passes Gate 2.

## Capture scope

Rig: `apps/e2e/ux/slice83.config.ts` on ports 4259 and 4359 (free; never 4200 or 4310, and never beside another
rig), its own data file `.prototype/ux-slice83.json`, a baseline build at this plan's accepted commit (under
`apps/e2e/ux-output/slice83-baseline-web/`), `apps/e2e/ux/agent-connections-verification.ts` for the runtime
contexts and core tasks, and `build-sheet.mjs --profile 83`, modelled on profile `82.3`. At most two browser jobs at
once, and `route.fallback()` in routes.

**Must change (matrix cells):** `settings-agents` at every width and theme (Connect agent, grouped permissions,
revoked card, intro); `settings` (the AI & Agents line).

**Newly captured, runtime contexts (light 1440, dark 375; before and after where a before exists):**
`agent-connect-dialog` (J1; no before), `agent-setup` (J1; no before), `agent-revoke-confirm` (J4; before: the
card right after a one-click revoke), `agent-revoked-card` (J4), `agent-saved` (J5; before: the held toggle with
no cue), `agents-empty-alex` (J3).

**Must not change:** every other matrix cell, including `prototype-state` (the roster: no seeded connection is
added, and its text stays) and the dashboard's Recent Agent Activity.

## Visual acceptance

| Pair | What it shows |
|---|---|
| `settings-agents` 1440 | No connect action, flat seven-row grids → Connect agent in the header, four grouped rows, cards sized to content |
| `settings-agents` 375 | Revoke ×3 only → Connect agent first, one-column groups |
| `agent-connect-dialog` | (new) Name, grouped grants with the reads preset, Cancel then Connect |
| `agent-setup` | (new) Token, settings block and stdio line, each with Copy; Done |
| `agent-revoke-confirm` | One click revokes → a dialog that says it is permanent |
| `agent-revoked-card` | "Revoked" over a checked, disabled grant → the pill and one sentence |
| `agent-saved` | Nothing while saving → "Saving…" then "Saved." in the card |
| `agents-empty-alex` | An empty sentence only → Connect agent (and, under Open question 5 (b), product words) |

## Behaviour vs. appearance

**Behaviour changes**; an intent change under §77, so tests, implementation and docs move together.

**Tests that change with intent:**
- `agent-connections-page.spec.ts` and `agent-connections-store.spec.ts`: Revoke now confirms (R3), the revoked
  card has no grid (R4), the page alert for Revoke goes (R3.3), busy is per card (R5.2), the intro (R6.2).
- `prototype-agent-authenticator.test.ts`: the lookup goes through `connectionIdFor`; the three fixtures and the
  one-401-for-every-cause rule hold.
- `apps/prototype-host/prototype/routes.test.ts` and `dev-panel-controls.spec.ts`, if they assert that a connection
  without a fixture token is skipped from the roster (R2.3).
- `settings-page.spec.ts` (the AI & Agents line).
- `apps/e2e/ux/tasks.ts` T10 and `tasks.test.ts` (R7).
- `apps/e2e/ux/placement-verification.ts` and `states-verification.ts`, only where they reach the agents page
  through a Revoke press or the page-wide busy state.

**Tests that must stay green untouched:** `mcp.spec.ts` (it changes Cursor's permissions through the API),
`placement.spec.ts:304-320` (a refused permission change in its card, by the data hooks R6.1 keeps), `agent-connection-service.test.ts`'s existing cases, `routes.test.ts:1026-1036`, the MCP
contract suite (`packages/mcp-tools/src/contract.test.ts`), `handler.test.ts`, the four acceptance scripts' other
steps, every other core task.

## File-level change list

### R1, R2 — Connect and setup

| File | Change | Responsibility |
|---|---|---|
| `packages/contracts/src/agent.ts`, `agent.test.ts` | modify | `CreateAgentConnectionInputSchema`, `AgentConnectionSetupSchema`; trim, length and uniqueness |
| `packages/contracts/src/index.ts` | modify | Export them, if the barrel lists names |
| `packages/domain/src/agent-connection-service.ts`, `.test.ts` | modify | `create`: user-actors-only, trimmed name, blank and duplicate refusals, `IdGenerator`, `Clock`, the activity event |
| `apps/prototype-host/api/services.ts`, `packages/domain/test/test-support.ts` | modify | Pass `ids` to `AgentConnectionService` (`services.ts:52`, `test-support.ts:331`) |
| `packages/prototype-data/src/agent-tokens.ts`, new `agent-tokens.test.ts` | modify / create | `tokenFor` always answers; `connectionIdFor`; one token per connection |
| `apps/prototype-host/auth/prototype-agent-authenticator.ts`, `.test.ts` | modify | Resolve through `connectionIdFor` |
| `apps/prototype-host/api/routes.ts`, `routes.test.ts` | modify | `POST /api/agent-connections`, `GET /api/agent-connections/:id/setup`, `mcpUrl` |
| `apps/prototype-host/main.ts` | modify | Pass the bound port into the routes' context |
| `apps/prototype-host/mcp/stdio.test.ts` | modify | A created connection works as `CWM_MCP_TOKEN` and stops after revoke |
| `apps/prototype-host/prototype/runtime.ts`, `routes.test.ts` | modify | The roster lists every connection (R2.3) |
| `apps/prototype-host/scripts/agent-acceptance.mjs` | modify | Acceptance item 6 |
| `apps/web/src/app/core/gateway/work-manager-gateway.ts`, `prototype-work-manager-gateway.ts`, `.spec.ts`, `testing/fake-gateway.ts` | modify | `agents.connect`, `agents.setup` |
| `apps/web/src/app/features/settings/agents/agent-connect-dialog.ts`, `.html`, `.scss`, `.spec.ts`, `.stories.ts` | create | The connect form and the setup step (R1.5, R2.1) |
| `apps/web/src/app/features/settings/agents/agent-client-settings.ts`, `.spec.ts` | create | The HTTP and stdio snippets from a setup |
| `apps/web/src/app/features/settings/agents/agent-connections-page.ts`, `.html`, `.scss`, `.spec.ts` | modify | Connect agent, Connection setup, focus after Done |
| `apps/web/src/app/features/settings/agents/agent-connections-store.ts`, `.spec.ts` | modify | `connect`, `setup`, the new card in the list |

### R3–R6 — Revoke, revoked cards, saved, layout and words

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/features/settings/agents/agent-revoke-confirm.ts`, `.html`, `.scss`, `.spec.ts`, `.stories.ts` | create | The danger dialog, its pending and failure (R3) |
| `apps/web/src/app/features/settings/agents/agent-connections-page.*` | modify | The revoked card (R4), the status line (R5.1), groups (R6.1), intro (R6.2), empty state (R6.3) |
| `apps/web/src/app/features/settings/agents/agent-connections-store.*` | modify | Per-card busy and saved state; `revokeError` removed |
| `apps/web/src/app/features/settings/settings-page.ts`, `.spec.ts` | modify | The AI & Agents line |
| `apps/web/src/app/prototype/design-lab/design-lab-fixtures.ts` | modify | Only if it renders the agents card and needs the new states |

### E2E and evidence

| File | Change | Responsibility |
|---|---|---|
| `apps/e2e/agent-connections.spec.ts` | create | J1–J6 |
| `apps/e2e/ux/tasks.ts`, `tasks.test.ts` | modify | T10 (R7) |
| `apps/e2e/ux/slice83.config.ts`, `agent-connections-verification.ts` | create | The rig and the runtime contexts |
| `apps/e2e/ux/capture.ts` | modify | Only if the `settings-agents` cell needs a settled wait for the new header |
| `docs/roadmap/70-ui-ux/tooling/build-sheet.mjs` and its test | modify | Profile `83` |
| `apps/web/src/app/prototype/dev-panel/dev-panel-store.ts` | modify | `CURRENT_SLICE = 83` |
| `.prototype/notes.json` | modify | Real use (Step 7) |

### Documentation

| File | Change |
|---|---|
| `docs/decisions/2026-08-agent-tokens-are-fixtures-not-records.md` | Dated amendment: the token rule for product-made connections (Open question 1's answer), why August's rejection of id-derived tokens does not apply to them, why a token derivable from a visible id is acceptable and when it stops being so; the token now also rides on the product API's setup route, not only on `/prototype/state` |
| `docs/decisions/2026-08-agent-connection-panel-control-is-a-roster.md` | Dated amendment: the roster lists every connection; Settings also shows a token |
| `docs/decisions/2026-10-agent-connections-are-a-product-surface.md` | Dated amendment: built by Slice 83; the token question answered |
| `docs/decisions/2026-12-revoking-an-agent-is-confirmed-and-permanent.md` | New: Open question 4's answer |
| `docs/decisions/2026-10-prototype-scaffolding-stays-for-now.md` | Dated amendment, only under Open question 5 (b) |
| `docs/decisions/2026-11-t08-baseline-exception.md` or a new T10 entry | Open question 3's answer |
| `docs/decisions/README.md` | Index the new entries |
| Spec §51, §53, §61 | Dated notes: derived tokens, Connect and setup, the two routes |
| `docs/architecture/contracts/what.md`, `how.md` | The two schemas |
| `docs/architecture/domain/what.md`, `how.md` | `create` |
| `docs/architecture/prototype-data/what.md`, `why.md` | The token rule |
| `docs/architecture/prototype-host/api/what.md`, `how.md` | The two routes and `mcpUrl` |
| `docs/architecture/prototype-host/mcp-transport/how.md`, `what.md` | The authenticator's lookup |
| `docs/architecture/prototype-host/prototype-runtime/how.md`, `what.md` | The roster lists every connection |
| `docs/architecture/web/what.md`, `how.md`, `web/core/how.md`, `web/prototype-tooling/what.md` | The page, the gateway members, the roster note |
| `docs/guides/mcp-setup.md` | "Connect an agent in Settings › AI & Agents" ahead of the fixture tokens; the grant note at `:160` and `:401` |
| `docs/roadmap/completed/70-ui-ux-overhaul.md`, `docs/roadmap/goals.md` | Hand-off to redesign slice 9 at close |

## Implementation sequence

Each step fits one fresh session, ends green, and updates the State header.

- **Step 0 — Rig and before.** `CURRENT_SLICE`; the rig; a baseline build at the accepted plan's commit; the
  "before" contexts that exist (`settings-agents`, `agent-revoke-confirm`'s one-click result, `agent-revoked-card`,
  `agent-saved`, `agents-empty-alex`); all twelve core tasks recorded, T10 blocked. Re-confirm W1-053 stale and
  L1-027's half at the baseline.
- **Step 1 — The T10 blocker (R1, R7).** Contracts, then the token rule's tests, then domain `create`, the
  authenticator, the POST route, the stdio test and the acceptance script; then the gateway, the connect dialog
  with its setup step and the shared permission-group fragment (R6.1's groups, used by the dialog only until
  Step 4), and T10; J1–J3 without their Step 2 and Step 4 assertions (J2's Connection setup line, J3's
  empty sentence).
- **Step 2 — Setup on every card (R2.2, R2.3).** The GET setup route, Connection setup, the roster; J6 and J2's
  Connection setup line.
- **Step 3 — Revoke (R3, R4).** The confirm dialog, the in-dialog failure, the revoked card; the new decision; J4.
- **Step 4 — Saved, layout and words (R5, R6).** Per-card busy and saved; the groups; the intro and the Settings
  line; the empty state as Open question 5 says; the cards adopt Step 1's group fragment; J5 and J3's
  empty-sentence assertion.
- **Step 5 — Sheet.** Profile `83`, the "after" contexts, the sheet and triage.
- **Step 6 — Review.** AGENTS.md step 4's five passes on the diff; fixes; re-capture. **Stops for Gate 2**, where
  the user answers Open question 3 if not before.
- **Step 7 — After Gate 2.** Real use, including a real MCP client configured from the setup step; Outcome;
  `roadmap.mjs complete`; the umbrella and goals hand off to redesign slice 9.

**Before any answer:** Steps 0–4 can all proceed on the recommendations, apart from R6.3's empty-state sentence
(Open question 5), which can land last within Step 4. Open question 1 is answered by this plan unless the user
overrides it before Step 1; Open questions 2, 4 and 6 likewise before Steps 2, 3 and 1. Open question 3 blocks
nothing until Step 6's Gate 2.

## Test plan — tests first

| Test | Proves |
|---|---|
| `contracts/agent.test.ts: the create input trims, refuses blank and over-long names and duplicate permissions; the setup answer needs a connection, a token and a URL` | R1.2 |
| `prototype-data/agent-tokens.test.ts: the three fixtures keep their strings both ways; any other id gets prototype- and its id; connectionIdFor answers that id; a derived token for a fixture id answers nothing; tokenFor never answers undefined` | R1.3 |
| `agent-connection-service.test.ts: create is user-actors-only (an agent actor is refused); trims; refuses blank; refuses a live duplicate name case-insensitively and allows a revoked one's name; stamps the clock; uses the id generator; records agent_connection.created` | R1.1 |
| `prototype-agent-authenticator.test.ts: a derived token authenticates its connection with its live permissions; the same 401 for unknown, revoked, missing and a derived token naming a fixture id; with the tokens option, the given table replaces the fixtures and the derived rule still answers` | R1.3 |
| `routes.test.ts: POST answers 201 with the setup and the connection is listed without a token; an agent bearer (fixture or derived) gets 403 on POST and on GET setup; GET setup answers for a live own connection, 404 for another person's, 409 for a revoked one; mcpUrl names the bound port; a created connection's derived token reads /api/projects as an agent, and after revoke the same request answers 401` | R1.3, R1.4, R2.2 |
| `stdio.test.ts: a created connection's token as CWM_MCP_TOKEN calls list_projects; after revoke the next call is refused` | §59 |
| `prototype/routes.test.ts: the roster lists a created connection with its derived token` | R2.3 |
| `prototype-work-manager-gateway.spec.ts: connect posts the input; setup reads the route` | R1.5 |
| `agent-client-settings.spec.ts: the HTTP block names the URL and the bearer token; the stdio line names CWM_MCP_TOKEN and pnpm mcp:stdio` | R2.1 |
| `agent-connect-dialog.spec.ts: opens with Name focused and the reads checked; a blank name says so beside the field and keeps focus; a refusal keeps the typed name; a failed connect shows a Failure in the dialog and keeps the form; Connect shows the setup; Copy says Copied and survives a rejected clipboard; Escape and Cancel on the form emit close; Done, and Escape on the setup step, emit the new id` | R1.5, R2.1 |
| `agent-connections-page.spec.ts: Connect agent renders with and without connections; Done focuses the new heading; Escape focuses Connect agent; each live card has Connection setup and a revoked one has none; closing a setup opened from a card focuses that card's Connection setup` | R1.5, R2.2 |
| `agent-revoke-confirm.spec.ts: names the connection and says it can’t be undone; Cancel then Revoke last; pending aria-disabled with Revoking…; a failure stays in the dialog with Try again` | R3.1, R3.3 |
| `agent-connections-page.spec.ts: Revoke opens the dialog and does not call the gateway until confirmed; success focuses the heading and says Revoked; no page alert on failure` | R3 |
| `agent-connections-page.spec.ts: a revoked card has the pill and the sentence and no checkbox or Revoke` | R4 |
| `agent-connections-store.spec.ts: busy is per connection; Saving… then Saved…, cleared after TOAST_DISMISS_MS; a failure keeps today's per-card Failure` | R5 |
| `agent-connections-page.spec.ts: while a card saves, its checkboxes are aria-disabled, keep focus, and a click does not move them or write; another card's toggle writes` | R5.2 |
| `agent-connections-page.spec.ts: four groups with the existing checkbox names; the intro's new words` | R6.1, R6.2 |
| `settings-page.spec.ts: the AI & Agents line` | R6.2 |
| `agent-connections-page.spec.ts: the empty state's sentence (as Open question 5 says) with Connect agent` | R6.3 |
| `tasks.test.ts: T10's script names its steps and its postcondition` | R7 |
| `agent-connections.spec.ts: J1–J6` | Acceptance item 4 |

## Boundaries touched

- **Gateway boundary (§8).** The page and the dialogs talk to `AgentGateway` only; the MCP URL comes from the
  host's answer, not from the concrete gateway's base URL, so no component learns where the host is.
- **Domain depends on abstractions only.** `create` uses `IdGenerator`, `Clock`, the repository and
  `ActivityService`, all already in reach. The domain still never sees a token: the token rule is prototype data
  read by the host, as the authenticator reads it today.
- **MCP tools call domain services.** No tool changes; no tool can create, read or revoke a connection.
- **Contracts once.** The two schemas live in `packages/contracts`; the web's snippet builder takes the contract
  type and defines none.
- **No `new Date()` in domain code.** `createdAt` comes from `Clock`.
- **Tokens only (§21).** The groups, card width and dialogs use existing tokens and the lift primitive.
- **`core/` never depends on `prototype/`.** The agents feature is under `features/`; the roster stays in
  `prototype/`.
- **§80.** No OAuth, rotation, expiry or secret store; the token stays a pointer to a live record, localhost only.

## Explicit non-goals

- Agent confirmations, a per-connection "ask first" setting, or attributing a confirmation (Slice 22, §58).
- Un-revoking, renaming or deleting a connection, and Undo for connection changes (connections are not in
  operation history).
- A live "first call received" signal on the card (the authenticator's `touch` writes no live event); noted as a
  later candidate.
- Changing the development panel's roster beyond listing new connections, or its hint text.
- Raw permission keys and other product words (slice 9), and Recent Agent Activity's layout (Slice 81.1).
- A tool or permission for connection management (`agents.*`).

## Open questions

Open questions 3 and 5 are **the user's alone**: 3 changes how the §8 stop rule reads T10, and 5 would amend a
user decision about prototype scaffolding. The others proceed on their recommendation unless the user answers
otherwise before the step that builds each.

**1. Where does a product-made connection's token live? (Step 1; the slice's first design question)**
- *Context.* [Tokens are fixtures, not records](../../decisions/2026-08-agent-tokens-are-fixtures-not-records.md):
  three spec strings in `PROTOTYPE_AGENT_TOKENS`, resolved to an id, then the live record decides. The product
  surface decision left this slice to choose "a host-issued fixture added beside the seeds, or a token reference on
  the record". Stdio authenticates in its own process by reloading the data file on every call, so a token must be
  readable from the file or from code, not from host memory. In August that decision rejected "generate a
  token from the connection id", for one reason: §51's string encodes the grant's shape, and a spec reader must
  be able to paste `prototype-user-a-readwrite` and have it work. (a) below keeps that: the three fixtures keep
  their strings, and only connections with no fixture get a derived token. The amendment says so.
- *Options.* (a) **A derived pointer:** every non-fixture connection's token is `prototype-` and its id; no storage,
  no schema or seed change; the fixtures keep §51's strings. (b) **A token table in the document:**
  `agentTokens` beside `agentConnections`, minted at random by the host; seeds and `prototype/seeds/*.json` carry the
  three fixtures; `SCHEMA_VERSION` 7; the host writes it beside the domain's create. (c) **A `token` field on the
  record:** rejected in August, because it travels on every list answer and reads as a secret. (d) **A host-memory
  table:** lost on restart and invisible to stdio.
- *Recommendation.* (a). The token is already only a pointer; (a) keeps it one with the least code, works over
  stdio and after a restart, and changes no stored shape. Its cost is that anyone who sees a connection's id
  holds its token.
- *Where ids are visible.* A product-made id is `agent-` and eight hex characters from `crypto.randomUUID()`
  (`packages/domain/src/ids.ts`), so it is not guessable by counting, but it is not hidden either: it is on
  `GET /api/agent-connections`, in the agents page's `data-connection-id`, in the data file, on
  `/prototype/state`, and on every activity entry an agent makes (`actorAgentConnectionId`). The last reaches
  agents: `get_dashboard_context` (`workspace.read`, one of the four reads preset under Open question 6)
  answers `recentAgentActivity`, so an agent can read the id, and so the derived token, of a sibling
  connection in the same workspace that has acted.
- *Why a guessable token is acceptable here.* It gives no caller anything it cannot already get without a
  credential. On localhost every REST route accepts `x-prototype-user` with no token and acts as that
  persona with no permission check (`api/context.ts:46-52`); `/prototype/state` lists every connection's
  token, for every person; and under Open question 2 (a) the setup route shows any live token to its owner's
  persona header. A caller that can send its own HTTP request therefore already holds more than any token
  grants, and an agent that only speaks MCP cannot change the bearer its client sends, so learning a
  sibling's id gives it nothing. A random token stored in the document, (b), would close none of these
  paths: it would be just as readable from `/prototype/state` and the setup route. §51 says the tokens have
  "no production security value"; the experiment is the permission model on calls that carry a token, and
  the live read keeps that honest (revoke and permission edits apply on the next call, over HTTP and stdio).
- *When this stops being acceptable.* If the persona header gains a credential, `/prototype/state` stops
  listing tokens, or Open question 2 becomes (b), the derived token becomes the weakest link and (b) is
  required. The token decision's amendment records this condition and the MVP note: a real product issues a
  random secret, shows it once and stores only a hash, which §80 keeps out of the prototype. The setup step's
  sentence ("only works on this computer, while the prototype runs") and every doc keep calling it a pointer,
  never a secret.
- *Impact.* (a) as R1.3. (b) adds a contract, a repository member, a seed regeneration and a write the domain does
  not own. (c) and (d) are not viable.

**2. Can a connection's token be seen again after it is made? (Step 2)**
- *Context.* Gate 1 L7-015 asks for "everything about connecting and managing an agent … in one product place";
  the seeded connections' tokens are only in the development panel. Real API keys are usually shown once.
- *Options.* (a) **Any time:** Connection setup on every live card (R2.2). (b) **Once:** only the connect dialog
  shows it; the seeded connections' tokens stay in the panel.
- *Recommendation.* (a). The token has no security value, and (b) leaves L7-015 half open for the seeded agents.
- *Impact.* (a): one GET route and a button per card. (b): drop R2.2; L7-015 closes only for new connections.

**3. What is T10 measured against? (Gate 2; the user's alone)**
- *Context.* The §8 stop rule asks "every core task at or below its baseline click count, with no dead ends". T10's
  Gate 0 baseline is "blocked at 0 clicks" (`baseline.json`), so any completed T10 is above it as written, the
  same kind of conflict T08 had ([T08 keeps its four-click path](../../decisions/2026-11-t08-baseline-exception.md)).
- *Options.* (a) **This slice's measured path becomes T10's baseline** (3 clicks and 3 typed characters as
  scripted), recorded as a decision beside T08's; the tally reports it. (b) **T10 is judged on "no dead end"
  only**, with no click budget. (c) Keep the rule as written and accept that T10 always reports over baseline.
- *Recommendation.* (a). It keeps a number to regress against, and the scripted path is the shortest the design
  allows (the reads are preset).
- *Impact.* (a) or (b): a decision entry and a protocol §8 note, as T08's was. (c): the stop rule cannot pass.

**4. Is Revoke confirmed, or undoable? (Step 3)**
- *Context.* L3-023 asks that Revoke be "confirmed, and either reversible or stated to be permanent". The domain
  treats Revoke as the end of a connection (`agent-connection-service.ts:69-72`).
- *Options.* (a) **Confirm and say it is permanent** (R3). (b) **Undo in a toast:** a domain `restore`, which
  reverses that design and lets a person bring back a credential they meant to cut off. (c) Both.
- *Recommendation.* (a). It matches the domain's meaning and the archive confirmation's pattern; reconnecting is
  one dialog away.
- *Impact.* (a): one dialog and a decision entry. (b) or (c): a domain method, a route and an activity verb.

**5. Does the empty state keep its seed sentence? (Step 4; the user's alone)**
- *Context.* As Alex, the page says to load the seed that is already loaded (W4-022, C82-W4-011, both S2 and open
  by decision under [scaffolding stays for now](../../decisions/2026-10-prototype-scaffolding-stays-for-now.md)).
  With Connect agent on the page there is now a real next step.
- *Options.* (a) **Keep it** beside Connect agent; both records stay open by decision. (b) **Product words**
  (R6.3), closing both records, with a dated amendment to the scaffolding decision.
- *Recommendation.* (b). The decision's own exception is this surface, the sentence is false for two of three
  personas, and closing two open-by-decision S2 records gives the stop rule room it otherwise lacks.
- *Impact.* (a): no change to the sentence. (b): one sentence, one amendment, and 12 records open by decision.

**6. Which grants does a new connection start with? (Step 1)**
- *Context.* §53's example grants reads and one write. A connection with no grant authenticates but can do nothing.
- *Options.* (a) **The four reads preset**, writes off. (b) **Nothing preset.** (c) **Everything preset.**
- *Recommendation.* (a). Useful at once, nothing written without a choice, and it keeps T10 to three clicks.
- *Impact.* Only the dialog's initial state and T10's count.

## Revisions

Step 2's rounds below were run in a session with no subagent tool, so each "cold" round was a fresh pass by the
reviewing session against the code at `7c2cb2d` (code unchanged since `041936a`), reading AGENTS.md, this plan,
the brief (umbrella item 8), §51, §80, the agent and token decisions, `packages/mcp-tools`, the authenticator
and its three callers, the agents page and store, and `packages/prototype-data`, with the brief's checklist
(wrong code claims, unverified records, missing requirements, token security, untestable acceptance,
sequencing, conflicts with Slice 82.4's archive rule). The planning session's earlier pass is kept as the
pre-review round.

- **Review round 3 (2026-12-03):** nothing material. Re-read the whole plan after round 2 and checked R1.4's
  statuses against `api/errors.ts` (404, 401, 403, 409 as named). One minor gap fixed: R1.5 now says a blank
  name is caught in the dialog and that the host's 400 and 409 refusals are both said beside the field.
  Step 2 stops here.
- **Review round 2 (2026-12-03):**
  - *Untestable acceptance (material).* J1 expected "Last used: just now", but the journeys set the host
    clock to `SEED_NOW` while the page measures from the browser's `Date.now()`
    (`agent-connections-page.ts:100-104`), so it would read about a hundred days ago. J1 now asserts "Never
    used" before the call and a "Last used:" line after.
  - *Missing requirement.* Escape on a new connection's setup step was unspecified; it now acts as Done
    (the connection exists), with a component test.
  - *Wrong quote.* §51 says "no production security value"; Spec sections now quotes it.
  - *Records.* Spot-checked statically: `tally.json` lists the ten open S1 ids the plan routes; W1-053's
    `d285b7b` exists and the live Revoke carries `button--danger`; every seeded connection belongs to
    `PERSONAS[0]` (`seeds.ts:165-179`); Claude's seed grant lacks `projects.write`, so J5's tick adds it. The
    planner's runtime probe verdicts were not re-run.
  - *Slice 82.4 and the token design:* nothing further.
- **Review round 1 (2026-12-03):**
  - *Token security (material).* Open question 1's case for (a) rested on "§51 already accepts" it, misquoted
    (§51 says "no production security value") and silent on where ids are visible. The round found an
    agent-readable path: `get_dashboard_context` (`workspace.read`, preset on every new connection) answers
    `recentAgentActivity` with `actorAgentConnectionId`, so an agent can derive a sibling connection's token.
    The plan now lists every place an id is visible and says why that is acceptable (the persona header,
    `/prototype/state` and the setup route already give any local HTTP caller more than any token, and an
    MCP-only agent cannot change its bearer, so a random stored token closes no path), and when it stops
    being acceptable. The recommendation stays (a).
  - *Missed record (material).* The August token decision rejected id-derived tokens; the plan did not say
    so. Open question 1 now names that rejection and why (a) keeps its reason (fixtures keep §51's strings),
    and the amendment's row covers it and the token's new place on the product API.
  - *Missing requirement (material).* The product-surface decision asks for a "Gate 1-style scope review";
    the Scope check now says the user's read of this plan at hand-off is that review.
  - *Revocation on every path.* Verified: one authenticator from `createApi` serves REST, `/mcp` and stdio
    (which reloads per call). R1.3 now says so, and `routes.test.ts` gains the REST bearer path: a derived
    token works, and answers 401 after revoke. Both routes refuse an agent bearer with 403, named and tested.
  - *Sequencing (material).* J1 asserted R6.2's intro (Step 4), J2 used Connection setup (Step 2) and J3's
    empty sentence is R6.3 (Step 4), all under Step 1; the dialog used R6.1's groups before Step 4. Those
    assertions move to their steps, and the group fragment is built in Step 1 for the dialog.
  - *Smaller.* `connectionIdFor` takes the fixture table, so the `tokens` test option keeps meaning; the
    authenticator citation is `:63`; R2.2 says where focus returns for a setup opened from a card; J2's
    "Space on a group" names a checkbox.
  - *Slice 82.4.* No conflict: no step writes project state, and the `agent-heavy` seed loads through repair.
  - *Not accepted:* switching Open question 1 to (b). It costs a schema version, seed changes and a host
    write the domain does not own, and closes no path while the persona header and `/prototype/state` stand.
- **Pre-review round (2026-12-03, a review pass against the code; this session had no subagent tool, so the pass was run
  by the planner, not by a cold reviewer, and the next session should run AGENTS.md step 2's subagent rounds
  before Step 0):**
  - *Mechanics:* `aria-disabled` does not stop a native checkbox from moving, so R5.2 prevents the click on a
    saving card instead of queueing a second write; the card's width uses the existing `--layout-reading-width`
    rather than an unnamed token.
  - *Lists:* `placement.spec.ts:304-320` reaches the page by data hooks, so R6.1 keeps them and the spec moves to
    the must-stay-green list; `mcp.spec.ts` uses the API, not the checkboxes; the services and test-support
    constructors that need `ids` are named; corrected line citations in R1.1 and Open question 4.
  - *Tests:* a failed connect keeps the dialog and its form; a saving card's prevented click.
  - *Not accepted:* none.
- **First draft (2026-12-03):** written from the code at `041936a`, the umbrella's brief and handoff (82.4's close
  changed only its own paragraph there and in `goals.md`: Slice 82.4 completed, next is redesign slice 8), the Gate
  3 answers and tally, the C82 and Gate 1 records, the agent and token decisions, §51–§53, §58, §59, §61, §73,
  §80, `packages/mcp-tools`, the agents page and store, and planned Slice 22. A throwaway Playwright probe on a
  private host (4371) and the static web build (4271) verified the records (Findings closed); it is not
  committed. The slice number follows the umbrella's: redesign slices 1–7 are 71–81 (4 split as 74/75, 6 as
  77/78/79, 80 inserted by the user), the comb is 82–82.4, so redesign slice 8 is 83.

<!-- ───────────── Written before roadmap.mjs complete ───────────── -->

## Outcome

**Deliverables.** Settings › AI & Agents can connect an agent: **Connect agent** in the page header opens a dialog
that names it and chooses its grants in four groups (the four reads preset), then becomes a setup step with the
token, the HTTP `mcpServers` settings and the stdio line, each with Copy
([`agent-connect-dialog.ts`](../../../apps/web/src/app/features/settings/agents/agent-connect-dialog.ts),
[`agent-client-settings.ts`](../../../apps/web/src/app/features/settings/agents/agent-client-settings.ts),
[`agent-permission-groups.ts`](../../../apps/web/src/app/features/settings/agents/agent-permission-groups.ts)).
Every live card's **Connection setup for X** reopens that step. Revoke opens a danger dialog that says it can't be
undone and keeps a failure inside it
([`agent-revoke-confirm.ts`](../../../apps/web/src/app/features/settings/agents/agent-revoke-confirm.ts)); a revoked
card draws one sentence and no grant; a permission change says "Saving…" then "Saved. X’s next call uses it." on its
own card, and only that card is busy
([`agent-connections-page.ts`](../../../apps/web/src/app/features/settings/agents/agent-connections-page.ts),
[`agent-connections-store.ts`](../../../apps/web/src/app/features/settings/agents/agent-connections-store.ts)). The
empty state speaks product words. Under it: `CreateAgentConnectionInputSchema` and `AgentConnectionSetupSchema`
([`agent.ts`](../../../packages/contracts/src/agent.ts)); `AgentConnectionService.create`
([`agent-connection-service.ts`](../../../packages/domain/src/agent-connection-service.ts)); the token rule, a
derived `prototype-` + id pointer beside §51's three fixtures
([`agent-tokens.ts`](../../../packages/prototype-data/src/agent-tokens.ts)), read by the one authenticator that REST,
`/mcp` and stdio share; `POST /api/agent-connections` and `GET /api/agent-connections/:id/setup`, both refusing an
agent bearer with 403 ([`routes.ts`](../../../apps/prototype-host/api/routes.ts)); the development panel's roster
lists every connection. T10 completes in 3 clicks and 3 typed characters with no dead end
([`tasks.ts`](../../../apps/e2e/ux/tasks.ts)). Browser proof: `apps/e2e/agent-connections.spec.ts` (J1–J6);
`agent-acceptance` step 7 and `stdio.test.ts` cover connect, call and revoke on both transports. Gate 2 sheet: 194
matrix pairs, 8 Must change, 14 context checks, 0 gate failures. At Step 6: host 308/308, web 1851/1851,
`build-sheet` 125/125. Bundle 958.81 kB initial at close (958.50 kB at Step 1; over the 850 kB budget as before,
under the unchanged 1,150 kB ceiling; `angular.json` unchanged).

**Deliberate choices.** Open question 1 (a): a product-made connection's token is derived from its id, so nothing
new is stored, stdio works after a restart, and the schema stays at 6; why a guessable pointer is acceptable here,
and when it stops being so, is in the [token decision's amendment](../../decisions/2026-08-agent-tokens-are-fixtures-not-records.md).
Open question 2 (a): the token can be seen again from every live card, so the seeded agents' tokens are in the
product too ([roster amendment](../../decisions/2026-08-agent-connection-panel-control-is-a-roster.md)). Open question
3 (a), the user's at Gate 2: T10's baseline is this slice's path, 3 clicks and 3 typed characters, recorded beside
T08's exception and noted in the protocol §8
([decision](../../decisions/2026-12-t10-baseline-is-the-connect-path.md)). Open question 4 (a): Revoke is confirmed
and permanent, with no Undo ([decision](../../decisions/2026-12-revoking-an-agent-is-confirmed-and-permanent.md)).
Open question 5 (b), the user's at Gate 2: the empty state has product words and no seed note, closing W4-022 and
C82-W4-011 ([scaffolding amendment](../../decisions/2026-10-prototype-scaffolding-stays-for-now.md)). Open question 6
(a): the four reads are preset. No MCP tool or `agents.*` permission manages connections. The user overrode no
recommendation; Gate 2 also accepted "Connection setup for X" (Step 6, pass 2).

**Deviations from the plan.** The per-step reviews were skipped, so Step 6's four passes each read the whole diff
(see the State header): an agent bearer with a malformed body now gets 403 before the body is read, the three
"Connection setup" buttons are named by their agent, the permission legend lines up, and the Connect dialog's name
refusal is `role="alert"`. R2.1's stdio note, "Stop the host before an agent writes over stdio", was wrong: real use
showed every stdio call refused while the host owns the data file, reads included, as the
[one-writer decision](../../decisions/2026-09-one-writer-per-data-file.md) says. It now reads "Run it from this
checkout, with the host stopped: while the host runs, every stdio call is refused, so use the HTTP settings beside
it." (`e9e8501`, test first in `agent-connect-dialog.spec.ts`). The Gate 2 sheet's `agent-setup` "after" cells were
captured before this fix, so they show the old note. The plan's rows for `contracts/how.md`,
`prototype-host/api/how.md`, `web/how.md` and `web/core/how.md` were not changed; the new schemas, routes and gateway
members are described in the `what.md` files and the doc comments.

**Real use** (2026-12-04, `agent-heavy` as Demo, the host on 4310 with a scratch data file and the web build on 4200,
1440 mouse, driven by Playwright; `note-2026-12-04-001`, `-002`). Connect agent, "Notebook agent" with Modify tasks,
Connect; Copy settings and Copy command put the setup on the clipboard, and those copies configured two real MCP
clients (`@modelcontextprotocol/client` 2.0.0, unpinned, so they negotiated the legacy protocol era). **HTTP**, from
the copied `mcpServers` entry (URL and `Authorization` header): initialize, 38 tools, `list_projects` answered Demo's
two root projects, `create_task` succeeded, `create_project` was refused for the missing `projects.write`.
**Stdio**, from the copied `CWM_MCP_TOKEN=… pnpm mcp:stdio` (with `CWM_DATA_FILE` added for the scratch file): with
the host running every call was refused `data_file_in_use` (the defect above); with the host stopped the same
session's `list_projects` and `create_task` succeeded. **Revoke** in the product (the dialog says it can't be
undone; the card then shows the pill and the sentence): the open HTTP session's next call and a fresh HTTP connect
both got 401 "the bearer token is not a usable agent connection", and the stdio session's next call was refused
with the same sentence. Neither client was restarted between connect, the host restart and revoke. No console
error. Notes: right after Revoke the card shows two near-identical sentences until reload (R4's and R3.2's status),
a candidate for redesign slice 9; focus reaches the new heading a frame after Done.
**Full e2e on the Mac mini:** 409/409 passed at `c6bd4ac` on 2026-12-04 (7.1 min, Chromium, `--trace off`), with no flaky tests; the task-lifts Escape-revert flake passed first time. Step 7's one code change after it (`e9e8501`, the setup step's stdio sentence) touches no e2e assertion; `agent-connections.spec.ts` passed 6/6 on the cloud config at `b9b4d08`.

**Open S2 after this slice.** `tally.json` (unchanged; it changes only when a comb re-captures the records) still
counts 117 open S2 records. This slice closes every open S1 (the ten routed records), the routed S2 records C82-L6-008
and L3-023, W1-053 as stale, and two of the fourteen open by decision (W4-022, C82-W4-011), so **12** stay open by
decision. The stop rule (fewer than 15 open S2, counting those 12) is judged at the next comb.

**Deferred.** Raw permission keys in the roster, "Last used" wording and the revoked card's doubled sentence go to
redesign slice 9 (vocabulary), which is next. Recent Agent Activity's layout stays with Slice 81.1. A live "first call
received" signal on a card, confirmations (Slice 22, §58), un-revoke, rename and delete stay out (§80 and the
non-goals).

**Open questions.** None for this slice.

**Documentation updated.** Decisions: the new
[revoking](../../decisions/2026-12-revoking-an-agent-is-confirmed-and-permanent.md) and
[T10 baseline](../../decisions/2026-12-t10-baseline-is-the-connect-path.md) entries; amendments to
agent-tokens-are-fixtures-not-records, agent-connection-panel-control-is-a-roster, agent-connections-are-a-product-surface
and prototype-scaffolding-stays-for-now; the index. The overhaul protocol's §8 note. Spec notes for §51, §53 and §61.
`contracts/what.md`, `domain/{how,what}.md`, `prototype-data/{what,why}.md`, `prototype-host/api/what.md`,
`prototype-host/mcp-transport/{how,what}.md`, `prototype-host/prototype-runtime/{how,what}.md`, `testing/how.md`,
`web/{what,why}.md`, `web/prototype-tooling/what.md`, `mcp-setup.md` and the first-milestone walkthrough. Tooling:
profile `83` in `build-sheet.mjs` with tests; the rig `apps/e2e/ux/slice83.config.ts`.
