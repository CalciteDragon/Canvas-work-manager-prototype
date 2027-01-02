# Canvas Work Manager
## Prototype Product, Design & Development Specification

**Status:** Prototype v0.1  
**Phase:** Design-first exploration  
**Primary goal:** Learn what the product should be before committing to the production architecture or MVP specification.

---

# 1. Purpose of the Prototype

The prototype exists to answer:

> What should this application actually feel like and how should its concepts behave?

It is **not** intended to prove:

- production scalability
- production database design
- cloud deployment
- Supabase configuration
- production authentication
- billing
- collaboration infrastructure
- production OAuth
- production AI infrastructure

The prototype should instead make it extremely fast to:

- create UI concepts
- change navigation
- redesign project pages
- add/remove section types
- change task semantics
- experiment with layouts
- alter data shapes
- try multiple dashboard designs
- test AI-generated features
- connect real MCP clients
- change MCP tool definitions
- observe how agents actually interact with the product
- throw away bad ideas cheaply

---

# 2. Prototype Success Criteria

The prototype is successful when it allows us to confidently answer questions such as:

### Project organization

- What exactly is a project?
- Are nested projects useful?
- Should sub-projects behave exactly like projects?
- How much hierarchy feels useful before it becomes cumbersome?

### Project pages

- Should pages feel closer to Notion?
- Should sections behave like dashboard widgets?
- Should sections have columns?
- Should sections be resizable?
- Is full freeform placement actually useful?
- Which section types deserve to exist?

### Tasks

- What task states are useful?
- Do tasks need start dates?
- Do subtasks help?
- Should tasks belong to one project or multiple?
- Should milestones and tasks be different concepts?

### Dashboard

- What information is genuinely useful each day?
- How much upcoming work should be shown?
- What should be configurable?
- Which AI-generated widgets provide value?

### MCP

- What tools do agents naturally use?
- Which tools confuse agents?
- How much context should tools return?
- Should some operations be combined?
- Which permissions are actually understandable?
- What agent changes should require confirmation?
- What information should be exposed as resources instead of tools?

The **final MVP specification should be written from what is learned here**, not treated as predetermined.

---

# 3. Prototype Philosophy

## 3.1 Behaviors should be real

These should behave approximately as they would in production:

- project creation
- task management
- section configuration
- section ordering
- dashboards
- search
- calendars
- timelines
- reflections
- progress calculations
- MCP tools
- MCP tool schemas
- MCP results
- agent permissions
- activity history

These are the things being evaluated.

---

## 3.2 Infrastructure should be fake

These should be replaced by lightweight local equivalents:

| Production Concern | Prototype Replacement |
|---|---|
| Supabase Auth | Prototype personas |
| PostgreSQL | Local JSON data store |
| Supabase Storage | Local fixture assets |
| Production Fastify API | Prototype Host |
| OAuth authorization server | Prototype token/auth adapter |
| OpenAI/other AI service | Mock AI provider |
| cron/scheduled jobs | Manual/time-simulated triggers |
| cloud deployment | localhost |
| email | mock notification log |

---

# 4. Recommended Prototype Stack

## Frontend

**Angular 22 + TypeScript**

Use:

- standalone Angular components
- Angular Signals
- Angular Router
- Angular CDK
- SCSS
- CSS custom properties
- native CSS Grid/Flexbox

Angular Signals should be the primary mechanism for UI state.

Do not place application persistence logic directly inside components.

---

## Component Development

**Storybook**

Use Storybook heavily during the prototype.

Purpose:

- design components in isolation
- create visual variants
- test states without navigating the entire application
- compare alternative designs
- demonstrate loading/error/empty states
- experiment without committing to application behavior

Examples:

```text
TaskRow
├── Normal
├── Overdue
├── Completed
├── High Priority
├── Selected
├── Compact
└── Agent Modified
```

```text
ProjectSection
├── Full Width
├── Half Width
├── Collapsed
├── Editing
├── Empty
└── Loading
```

Storybook's Angular integration supports controls, actions, interaction testing, viewport testing, and related design-development workflows.

*Amended 2026-10-01, Slice 61:* TaskRow component tests cover completion, reopen, selection
and Delete; the six implemented variants remain unchanged.

---

# 5. Prototype Runtime Architecture

The full prototype consists of two development applications, each started in its own
terminal. They were started by one command until `concurrently`'s piped stdin was found
to hang the host's watcher silently
(`docs/decisions/2026-08-web-and-host-start-separately.md`).

```text
pnpm dev:web

pnpm dev:host
```

Conceptually:

```text
┌───────────────────────────────┐
│ Angular                       │
│ localhost:4200                │
│                               │
│ Actual application UI         │
└──────────────┬────────────────┘
               │
               │ localhost HTTP
               ▼
┌───────────────────────────────┐
│ Prototype Host                │
│ localhost:4310                │
│                               │
│ Fake API                      │
│ MCP server                    │
│ Fake auth                     │
│ Mock AI                       │
│ Domain services               │
│ Local persistence             │
└──────────────┬────────────────┘
               │
               ▼
       .prototype/data.json
```

The developer should never have to manually launch a database or external backend.

The root development command starts both processes.

**Amended, 2026-12-15 (Slice 87).** A second mode, `CWM_MODE=hosted`, runs the same host at one public HTTPS origin for one
owner. There it also serves the hosted web build (`ng build --configuration production,hosted`), so
browser, API, event stream and MCP share one origin over one JSON file on a disk. Local mode, and
the two-process local start, are unchanged ([decision](docs/decisions/2026-12-hosted-mode-lifts-production-oauth.md),
[architecture](docs/architecture/prototype-host/auth/overview.md)).

---

# 6. Why a Prototype Host Exists

For normal frontend prototyping, the entire application could live inside the browser.

MCP changes that.

An external MCP client cannot directly call:

```text
localhost browser tab
```

The browser cannot expose an HTTP MCP server to another application.

Therefore a lightweight local process is required.

The Prototype Host solves two problems simultaneously:

```text
Angular
   │
   ▼
Prototype Host
   │
   ▼
Local data


MCP Client
   │
   ▼
Prototype Host
   │
   ▼
Same local data
```

This guarantees that an agent modifying a task through MCP immediately affects the same workspace being displayed in the browser.

**Amended, 2026-12-15 (Slice 87).** The guarantee holds when hosted: an agent calls its connection's `/mcp/c/<id>` on the same
process the owner's browser is watching, and the write reaches the open tab over the same stream.

---

# 7. Prototype Host Is Not the Production Backend

This distinction should be explicit.

The Prototype Host is allowed to:

- use insecure local authentication
- read/write one JSON file
- reset all application data
- inject artificial latency
- inject errors
- switch users instantly
- use development-only endpoints
- expose debug controls
- provide deterministic AI responses

It should **not** accumulate production infrastructure.

The goal is:

```text
real behavior
+
fake infrastructure
```

**Amended, 2026-12-15 (Slice 87).** Hosted mode is still this host, not a production backend. For its one origin it adds real
sign-in and agent OAuth through a hosted provider (WorkOS AuthKit). It drops the insecure local
parts (persona switching, fixture tokens, development endpoints) instead of securing them
([decision](docs/decisions/2026-12-hosted-mode-lifts-production-oauth.md)).

---

# 8. Core Architectural Boundary

The most important code-reuse boundary is:

```text
UI
 │
 ▼
Application Gateway Interface
 │
 ├── Prototype Adapter
 │
 └── Production HTTP Adapter
```

Angular components must not know whether data comes from:

```text
localhost JSON
```

or:

```text
Supabase/Postgres through production API
```

---

# 9. Application Gateway

Define an interface similar to:

```ts
interface WorkManagerGateway {
  projects: ProjectGateway;
  tasks: TaskGateway;
  sections: SectionGateway;
  history: OperationHistoryGateway;
  milestones: MilestoneGateway;
  reflections: ReflectionGateway;
  dashboard: DashboardGateway;
  search: SearchGateway;
  activity: ActivityGateway;
}
```

```ts
interface SectionGateway {
  remove(id: SectionId): Promise<SectionRemovalResult>;
}

interface OperationHistoryGateway {
  summary(projectId: ProjectId): Promise<OperationHistorySummary>;
  transition(historyId: OperationHistoryId, input: OperationHistoryTransitionInput): Promise<OperationHistoryTransitionResult>;
}
```

Individual contracts:

```ts
interface TaskGateway {
  list(query: TaskQuery): Promise<Task[]>;
  get(id: TaskId): Promise<Task>;
  create(input: CreateTaskInput): Promise<TaskAddResult>;
  update(id: TaskId, input: UpdateTaskInput): Promise<TaskWriteResult>;
  complete(id: TaskId): Promise<TaskWriteResult>;
  archive(id: TaskId): Promise<TaskWriteResult>;
  restore(id: TaskId): Promise<TaskWriteResult>;
}
```

`restore` was added once the prototype showed that an archive nothing can reverse is a row a
person has lost (docs/decisions/2026-09-what-undo-means-for-an-archived-row.md). It restores
the task and every descendant that came down with it.

*Amended in Slice 36.* Task and reflection writes return `{ task|reflection, operation }` so the
entity and the receipt describe the same committed state. A normalized no-op carries
`operation: null`; browser stores unwrap the entity and still re-read where their projection
requires it ([decision](docs/decisions/2026-09-row-operation-history.md)).

*Landed in Slice 31, amended in Slice 35.* `sections.remove` returns `{ section, operation,
archiveListed }`; `section` is an archived-shaped result snapshot even when the domain deleted the
disposable section. `history.transition` accepts only a history id, an action id, a direction and
the revision the caller read; inverse data, ordering and actor checks remain server-side. Removal
and history are interface members shared by the HTTP gateway and its fake
([decision](docs/decisions/2026-09-disposable-removal-and-immediate-undo.md),
[history scope](docs/decisions/2026-09-operation-history-scope.md)).

The frontend depends on these interfaces.

*Landed in Slice 44.* `projects.archived()` reads the current actor's archived projects
through the same gateway boundary. The adapter validates the shared workspace result from
`GET /api/archived-projects`; Settings never fetches directly or infers eligibility locally.

---

# 10. Prototype Adapter

During prototyping:

```text
Angular
   ↓
PrototypeWorkManagerGateway
   ↓
localhost:4310
```

Later:

```text
Angular
   ↓
HttpWorkManagerGateway
   ↓
Production API
```

Angular page and component code should not change.

---

# 11. Shared Contracts Package

Create a shared package containing application schemas.

Recommended:

```text
packages/contracts
```

Use runtime schemas as well as TypeScript types.

Recommended library:

```text
Zod
```

Example:

```ts
const CreateTaskSchema = z.object({
  projectId: ProjectIdSchema,
  title: z.string().min(1),
  dueAt: z.iso.datetime().nullable().optional(),
  priority: TaskPrioritySchema.optional()
});

type CreateTaskInput = z.infer<typeof CreateTaskSchema>;
```

The same contract can eventually be used by:

```text
Angular forms

Prototype API

Production API

MCP tool schemas

tests

seed-data validation
```

This is one of the most valuable reuse points in the prototype.

---

# 12. Domain Package

Create:

```text
packages/domain
```

This package contains application behavior that should survive into production.

Examples:

```text
TaskService
ProjectService
SectionService
DashboardService
TimelineService
ProgressService
ReflectionService
SearchService
ActivityService
```

Example:

```text
TaskService.completeTask(...)
```

should not know:

- whether MCP called it
- whether Angular called it
- whether storage is JSON
- whether storage is PostgreSQL

---

# 13. Repository Interfaces

Domain services depend on repositories.

```ts
interface TaskRepository {
  find(id: TaskId): Promise<Task | null>;
  list(query: TaskQuery): Promise<Task[]>;
  insert(task: Task): Promise<void>;
  update(task: Task): Promise<void>;
}
```

Prototype:

```text
JsonTaskRepository
```

Production:

```text
PostgresTaskRepository
```

The domain service remains unchanged.

---

# 14. Local Prototype Storage

Use one file:

```text
.prototype/data.json
```

Example:

```json
{
  "schemaVersion": 6,
  "users": [],
  "workspaces": [],
  "projects": [],
  "sections": [],
  "tasks": [],
  "milestones": [],
  "reflections": [],
  "activityEvents": [],
  "agentConnections": []
}
```

Do **not** introduce SQLite or Postgres initially.

JSON is preferable during this phase because:

- schemas can change instantly
- fixtures are human-readable
- state can be committed as examples
- bugs can be reproduced by copying a file
- no migrations are initially necessary
- entire workspaces can be reset easily
- AI agents can inspect test fixtures
- prototype data volume is tiny

Local prototype data is disposable until further notice. A stored-shape or section-type change
updates the seed builders and snapshots. A file this build cannot read is refused with a message
naming `pnpm prototype:reset` or reseeding; no converter, migration or compatibility path carries
old local files forward. See [the disposable-data policy](docs/decisions/2026-10-prototype-data-is-disposable.md).

The following cutover notes record earlier implementations; **Slice 66 removes every conversion
step, the legacy prose encoder, conversion fixtures and the old conversion command**. Schema
version remains 6, and current seeds use Markdown. These notes no longer describe a runnable path.

*Amended in Slice 35:* the second cutover wrote its own converter, so the CLI now runs **two named
steps in a fixed order** — version 2 → 3, frozen at its version-3 output, then version 3 → 4 —
after sniffing the file's version. That is a chain of two explicit functions called from one place,
still not a runner or registry; the earlier wording "not … a version chain" described the single
step that existed then ([decision](docs/decisions/2026-09-schema-version-4-conversion.md)).

*Landed in Slice 25.1: the former explicit conversion CLI converts a version-2 file in place,
keeping a backup beside it.*

*Slice 30 added `undoRecords` inside version 3 as a defaulted collection
([why](docs/decisions/2026-09-section-removal-undo-records.md)).*

*Landed in Slice 35: `SCHEMA_VERSION` is 4.* Single-use Undo records gave way to per-actor,
per-project **operation histories**: the document holds `operationHistories` (a cursor, an order
high-water mark and a revision per exact actor and project) and `operationActions` (typed, ordered
actions), and every section carries an `archiveGeneration`. `undoRecords` is gone. the former explicit conversion CLI converts a version-2 or version-3 file, retiring any version-3 receipts with a
notice rather than translating them, and validates the version-4 result before writing a byte.
Integrity checks a history's scope and ordering and never resolves the ids an action's payload names
([conversion](docs/decisions/2026-09-schema-version-4-conversion.md),
[retention](docs/decisions/2026-09-operation-history-retention.md)).

*Amended in Slice 36: `SCHEMA_VERSION` is 5.* A third explicit converter, version 4 → 5,
preserves histories/actions and backfills Activity with captured project/root scope plus the task
title or reflection label needed if Undo Add later removes its target. The earlier converters stay
frozen at their literal output versions
([decision](docs/decisions/2026-09-schema-version-5-conversion.md)).

*Amended in Slice 63: `SCHEMA_VERSION` is 6.* A fourth explicit converter, version 5 → 6, retires
Rich Text: every Rich Text section — live, archived, and every `section.add`/`section.remove`
snapshot and `section.update` config edit history keeps — becomes Markdown whose source is the old
prose escaped by one fixed, reversible rule, so it renders as the same prose and never as structure.
Whitespace-only prose is stored raw. *Amended in Slice 64:* only a config Markdown takes is written,
so extra keys are dropped and a config with no string `text` becomes empty; the drops are counted
([decision](docs/decisions/2026-10-section-config-validated-on-write.md)). An edit to a section no record holds is left as recorded. The version 4 → 5 step is now
frozen at literal 5 as well, and only the last step validates. Re-running the upgrade on a version-6
file that still holds Rich Text converts it; a clean file is a byte-identical no-op
([decision](docs/decisions/2026-10-schema-version-6-markdown-conversion.md)).

*Amended in Slice 42:* project creation Undo adds no collection or schema version. A stored project
may be absent only when its workspace retains the lifecycle Activity that proves creation Undo and
the creator's exact-actor history retains the corresponding `undone` `project.add`. The lifecycle
events and history must name the same actor who created the project; a second actor's history or an
absent-project history in another workspace is invalid. The Activity anchor and the history anchor
are checked separately; all other records still require their project to exist.
Neither anchor depends on a tombstone or a history record retained by Activity
([decision](docs/decisions/2026-09-project-creation-history.md)).

---

# 15. JSON Persistence Behavior

The Prototype Host should:

1. Load `data.json`.
2. Validate it.
3. Keep data in memory.
4. Execute operations against memory.
5. Persist changes atomically.
6. Broadcast relevant changes to the frontend.

Do not write the file after every individual property mutation.

Persistence should occur at operation boundaries.

Example:

```text
completeTask()
├── update task
├── create activity event
└── persist snapshot
```

---

# 16. Prototype Seeds

Store predefined datasets:

```text
prototype/seeds/
```

Examples:

```text
empty.json
personal-workspace.json
busy-week.json
large-project.json
nested-projects.json
overdue-chaos.json
completed-project.json
agent-heavy.json
```

Developer controls should allow:

```text
Load Seed
```

to immediately replace the current application state.

This is important for design work.

---

# 17. Prototype Personas

Do not build real accounts yet.

Create fake users:

```text
Demo User
Alex
Sam
```

Each uses the canonical `User` contract fields:

```text
id
name
avatar
workspaceId
preferences
```

The referenced workspace is a separate record in the prototype document (§14), not a
nested or persona-specific workspace shape.

A development menu allows:

```text
Switch Persona
```

This lets the prototype test:

- empty accounts
- busy accounts
- different preferences
- user isolation
- different AI connections

without authentication infrastructure.

---

# 18. Prototype Authentication Contract

**Slice 89.** Hosted anonymous visits and expired sessions show an explicit sign-in screen. Refreshing after sign-out must not start AuthKit automatically.

Application code should still depend on:

```ts
interface IdentityProvider {
  getCurrentIdentity(): Promise<Identity>;
}
```

Prototype implementation:

```text
PrototypeIdentityProvider
```

Production:

```text
SupabaseIdentityProvider
```

Components should never directly depend on Supabase APIs.

**Amended, 2026-12-15 (Slice 87).** The hosted build's second composition root, `app.config.hosted.ts`, provides a
`HostedIdentityProvider` behind `IDENTITY_PROVIDER`. Identity comes from a signed, `HttpOnly`
session cookie set after AuthKit sign-in, for 30 days. Every verified, allowlisted sign-in is the
workspace's owner user, and there is no persona switching. A 401 sends the browser to sign-in
([decision](docs/decisions/2026-12-browser-session-is-a-signed-cookie.md)).

---

# 19. UI Architecture

Use:

```text
Page
 ↓
Feature Facade / Store
 ↓
Gateway
 ↓
Backend
```

Example:

```text
ProjectCanvas
       ↓
ProjectPageStore
       ↓
WorkManagerGateway
```

The store should contain reactive state.

Example:

```ts
class ProjectPageStore {
  sections = signal<ProjectSection[]>([]);
  loading = signal(false);
  editMode = signal(false);
}
```

*Since Slice 25.3 this store holds the sections of **one page**, and the project record it used
to carry belongs to `ProjectWorkspaceStore` — a root has several canvases and one identity (§26).
The shape of the rule is unchanged: a feature store, provided by the component that needs it,
talking to the gateway and to nothing else.*

Angular Signals are well suited to this kind of reactive view state.

---

# 20. Do Not Create One Global Mega-Store

Avoid:

```text
AppStore
  everything
```

Prefer feature-scoped stores:

```text
DashboardStore

ProjectPageStore

CalendarStore

SearchStore

SettingsStore
```

Shared entities can still come through the common gateway.

This makes prototype features easier to delete or replace.

---

# 21. Visual Design System

Create design primitives before polished pages.

Use CSS custom properties.

Example categories:

```text
--color-background

--color-surface
--color-surface-raised

--color-text
--color-text-muted

--color-border

--color-accent

--space-1
--space-2
--space-3
--space-4

--radius-sm
--radius-md
--radius-lg

--shadow-sm
--shadow-md
```

Do not scatter literal styling values throughout components.

*Slice 76.* Canvas chrome uses `--canvas-chrome-rest-opacity`, adjustable in the Design Lab,
plus tokens for the resting insertion mark and asymmetric end resize hit width. Tools and
marks are quiet but visible on pointer and touch, and interaction raises their emphasis.

*Corrected at Slice 70 Gate 1 (2026-10-14).* The redesign adds token families for the frosted-glass **Depth** direction: plane tints and alphas (ground, pane, sheet, lift), blur radii, lift elevation, focus ring, durations and easings, plus the z-index, breakpoint and font-weight values that escape tokens today. Design values live in `_tokens.scss`; CSS-free breakpoint constants live beside it in `_breakpoints.scss`, with TS query agreement checked by the token lint. Contrast over the worst backing is measured and reported in both themes under the user contrast amendment; it does not gate the chosen demo tints. They fall back to solid token surfaces under reduced transparency, without `backdrop-filter`, and in forced colours ([decision](docs/decisions/2026-10-frosted-glass-depth-direction.md), [direction](docs/roadmap/70-ui-ux/direction.md)).

*Corrected at slice 72 (2026-10-15).* Control primitives are global classes in `_controls.scss` over native elements, applied in templates: buttons in four ranks (primary, secondary, ghost, danger) and two heights, where ghost is unfilled but keeps a faint edge at rest (amended at slice 72.1), icon buttons, tools, one field and select treatment, checkbox and radio, pill, link, a visible control label and a separated danger zone. Every interactive primitive is at least 24 px with a pointer and 44 px on touch, and heights follow the density knob while targets never do. Components position a primitive and never paint one. App-owned marks are one monochrome SVG set; user-chosen project emoji stay content ([decision](docs/decisions/2026-10-control-primitives-are-global-classes.md), [decision](docs/decisions/2026-10-app-icons-are-one-svg-set.md)).

*Slice 78.* Failure, loading and stale states share one form, `.state-message`, in two weights: a *region* replaces a section body, page or widget, and an *inline* message keeps a row's, field's or card's place. A failure is a sentence in product words with its recovery control (Try again, Retry refresh, Go to Home or Reload page); the host's raw reason sits only under a collapsed native Details beside it (in a toast, behind View details since Slice 79). A loading line is muted, with `aria-busy` on its region. A write failure whose sentence is scrolled out of the workspace is pinned to the scroll port's edge with an arrow toward it, and only pressing it scrolls ([decision](docs/decisions/2026-10-failures-speak-product-words.md), [decision](docs/decisions/2026-10-feedback-stays-on-the-object.md)).

*Slice 79.* `.state-message` gains two variants that are not failures and are not coloured: *empty*, a muted sentence with at most one action beside it, and *archived*, a quiet band on the sunken surface with a hairline border, sized for a banner. A shared restore choice, “Restore as [status] · Restore”, offers the restore statuses in one casing with Active preselected and shown; the Design Lab shows it inside the archived band ([decision](docs/decisions/2026-10-failures-speak-product-words.md)).

---

# 22. Prototype Themes

Initially implement:

```text
Dark

Light
```

Also include a development-only:

```text
Design Lab
```

where tokens can be changed live.

Potential controls:

```text
radius

spacing density

surface contrast

accent

font scale

card elevation

sidebar width
```

This allows broad visual experiments without rewriting component CSS.

*Corrected at Slice 70 Gate 1 (2026-10-14).* With no explicit choice, the theme follows `prefers-color-scheme`. An explicit choice persists in the browser, and the persona preference no longer sets it ([decision](docs/decisions/2026-10-theme-follows-device-and-persists.md)). Dark keeps an orange accent and light a blue one ([decision](docs/decisions/2026-10-accents-stay-split-per-theme.md)). The Design Lab gains knobs for the glass and motion tokens.

---

# 23. Application Shell

**Slice 89.** The top-right gear opens Settings, including Light, Dark and Match device. The profile link opens Account. The single sidebar keeps Home and all live projects visible, expanding multiple roots inline. This replaces the two-level tree described below. The selected page fill slides to its new sidebar row unless reduced motion is on. Project page panes have a 250 px minimum height.

Desktop-first layout:

```text
┌──────────────────────────────────────────────┐
│ Top bar                                      │
├─────────┬────────────────────────────────────┤
│         │                                    │
│ Sidebar │ Main workspace                     │
│         │                                    │
│         │                                    │
│         │                                    │
└─────────┴────────────────────────────────────┘
```

Sidebar:

```text
Home

Projects
  Project A  +
    Page
    Workstream
  Project B
  Project C
```

Project hierarchy should optionally expand inline.

*Slice 79.* The sidebar lists live projects only. With none, it says "No projects yet" only when the workspace has no projects at all; when only archived projects exist it says "No active projects." with the link "View archives" to Settings › Archived projects ([decision](docs/decisions/2026-11-empty-workspace-offers-the-first-project.md)).

*Corrected 2026-12-12, Slice 85.4 RP (§23, §37, §40, §68).* Calendar and Search are not listed until they are built
(Slice 18 for Calendar, Slice 21 for Search with the command palette); each of those slices puts its entry back. Until
then the top level is Home, Projects and Settings with its children, here and in the two-level tree below. Their
routes stay: `/calendar` and `/search` show the shared unavailable page in plain words with Go to Home. The rule
"exactly one item is current" holds on every place the tree holds; a place it does not hold (the not-found page, or
a place not built yet) marks no item current, Home included
([decision](docs/decisions/2026-10-one-navigation-tree.md), 2026-12-12 amendment;
[scaffolding](docs/decisions/2026-10-prototype-scaffolding-stays-for-now.md)).

## The project navigation column

*Superseded in Slice 81 (2026-11-16): there is no project navigation column; the sidebar's tree is
the navigation.* The column this subsection describes, its gear, its Work plus and its narrow
"Show project navigation" toggle are deleted; the notes below record how it stood until then, and
the Slice 81 notes at the end of §23 are current. The sidebar draws **one tree in two levels**
(alternative B, picked by the user; [decision](docs/decisions/2026-10-one-navigation-tree.md) and its
2026-11-10 amendment). The **top level** lists Home, Projects (a label, not a toggle, with New project
and the live roots as links), Calendar, Search, and Settings with its children. Inside a project the
tree shows that **root's level**: the root's own row, which opens its first page (there is no "Home"
row; [decision](docs/decisions/2026-11-a-root-first-page-is-named-by-its-project.md)); its other
enabled pages this build can render (Archive is a dialog, not a page); then its workstreams, each parent
followed by a "Show/Hide Kitchen’s workstreams" disclosure button, with the indent capped. Exactly one
item is `aria-current="page"`. A row of icon actions tops the root level: a chevron ("All projects")
goes up a level without navigating and keeps focus on the root's row there, which is
`aria-current="location"` until the next navigation; a pencil ("Pages and workstreams"; "Edit project" before Slice 82.2) opens a menu with
"Pages of Home renovation…" and "Add workstream", the two items the header's More also offers after
Open archive. Page settings and the Add workstream dialog keep their content; Parent defaults to the
open workstream ([decision](docs/decisions/2026-10-creation-defaults-follow-the-open-work.md)).
Creating a workstream opens it and focuses its heading; the toast says "Created Pantry under
Kitchen." and its Undo returns to the parent
([decision](docs/decisions/2026-11-undoing-a-new-workstream-returns-to-its-parent.md)). The tree
reads the root's pages and work from a `NavigationContext` the project route publishes, so
`ShellStore` still loads no pages (§20;
[decision](docs/decisions/2026-11-navigation-reads-project-place-from-a-context.md)). The workspace
is one track: the header, with the breadcrumb above its `h1` (§26), then any notice, then the page.

*Amended 2026-12-09, Slice 85.2 R11 and R12 (§23).* The indent is no longer capped: levels one to four step
`--space-4` and deeper levels `--space-2`, each nested list drawing a hairline guide on its start edge; rows share a
leading icon column, so pages and workstreams start their text at one x, and a done mark shares the disclosure's
trailing column. The chevron shows its word: "‹ Workspace", named "Workspace: Home, projects and Settings"; it still
goes up a level without navigating ([decision](docs/decisions/2026-10-one-navigation-tree.md)).

*Amended 2026-12-09, Slice 85.2 R16 (§23, §26).* One icon, one action: the pencil and its menu are gone, and the
pencil glyph means Rename everywhere. The action row ends in "+ Workstream" (named "Add workstream", described by its
root), which opens Add workstream directly; the root's page list ends in a quiet "Choose pages…" row, which opens
page settings under itself. Both are drawn only while the project route listens. From the phone drawer each closes
the drawer and opens its lift with Menu as its return. More keeps "Pages of Home renovation…" and "Add workstream"
([decision](docs/decisions/2026-10-one-navigation-tree.md)).

*Corrected in Slice 60 (2026-09-30).* The gear beside the root name opens the same root-scoped
page settings from every route. Since Slice 73 it is a native auto popover with fixed Home,
optional Todos/Archive/Reflections, pending/refusal/retry states and Escape focus return. Opening
focuses its first enabled toggle; pending toggles retain focus with aria-disabled, and outside
dismissal preserves the clicked control. The plus beside **Work** opens
**Add workstream**, with Name and explicit Parent, root by default. Completed parents are marked;
archived ancestry is unavailable. Creation is awaited, keeps the current route, refreshes the
tree and uses the header's existing child's-history feedback and Open link. An archived root's
plus stays focusable with its reason. No Work page toggle is added.

After a later navigation preceded by trusted pointer or keyboard input, Slice 73 recovers focus
only if it was lost to body. It waits for the new page/header heading, bounded to two seconds,
then falls back to main; initial loads and input-free redirects move nothing. Existing history,
column and phone navigation hand-offs take precedence. Open archive opens the root recovery dialog
without navigating; closing it returns focus to its opener or the header More button
([decision](docs/decisions/2026-10-route-focus-lands-lost-focus.md)).

A root project is a workspace with pages (§26), so opening one adds a **second navigation
column** between the sidebar and the main workspace:

```text
┌─────────┬──────────┬─────────────────────────┐
│ Sidebar │ Project  │ Main workspace          │
│         │  Home    │                         │
│         │  Todos   │                         │
│         │  Archive │                         │
│         │  Reflect │                         │
│         │  ──────  │                         │
│         │  Work    │                         │
└─────────┴──────────┴─────────────────────────┘
```

The global sidebar stays where it is; the project column is additional, not a replacement. It
lists the root's **enabled** pages *that this build can render* — a kind with no renderer is not
advertised, because a tab leading to a blank screen is worse than no tab — and beneath them the
root's subprojects as the work hierarchy, a subproject being a unit of work rather than a page.

Opening a subproject keeps its root's column and adds breadcrumbs back through its parents, so
a work unit three levels deep never loses its context. At narrow widths the project column
collapses behind a labelled control rather than disappearing. Links are keyboard reachable and
carry an active state; nothing here uses a literal colour or spacing value (§21).

*Landed in Slice 25.3.* `ProjectWorkspaceShell` owns the column and its state; `AppShell` and
`ShellStore` are untouched, because loading a root's pages and walking its ancestors in the one
store every route pays for is the mega-store §20 forbids. Placement is a single CSS rule instead:
the routed component declares `data-flush-workspace` and the shell drops the workspace region's
padding, so the column sits flush against the global sidebar with no shell state at all. The
column is sticky, so a long canvas scrolls beneath it rather than taking it along; at ≤ 60rem it
collapses behind a labelled button and its links leave the tab order with it.

Today navigation lists the root, any enabled optional page this build can render, and the work
hierarchy. *Slice 101:* Archive has no navigation row or page renderer. The existing root recovery
dialog opens from More, project details, the root recovery button and removal toasts, without a write.
Legacy Archive page records and the page enable contract remain for compatibility; neither controls
access to recovery. See [Archive is always visitable](docs/decisions/2026-10-archive-is-always-visitable.md).
The required row names the root ("Home renovation", "Home renovation is required"), not "Home" (C82-L7-004,
C82-L2-002, C82-L6-006, C82-L7-003).

Workspace **Settings → Archived projects** is a separate recovery route. It lists archived roots
and subprojects whose ancestors are live across the actor's workspace, independently of root
Archive recovery. Restore requires a deliberate non-archived status and uses the existing
project write; Open project goes to the canonical project route. *Slice 80:* a row whose restore
brings workstreams back says "Comes back with N workstreams", as root Archive's does, and the toast
counts them from the response: "Restored X as Active. N workstreams came back as they were."

*Slice 79.* "Deliberate" means visible and changeable, not unchosen: Settings and Archive restore a project through one shared choice, "Restore as [status] · Restore", with the restore statuses in one casing (Planning, Active, On hold, Completed) and **Active** preselected and shown before the press, so Restore is enabled at once. After a restore from Settings, focus moves to the toast's Open it; dismissing the toast moves it to the restore choice of the row that took the restored row's place, else the heading ([decision](docs/decisions/2026-09-actionable-archive-and-archived-projects.md)).

*Slice 82.3 (2026-12-02), correcting lines 1085 and 1087.* Every restore toast is one toast: "Restored X as S."
with **Go to it** and **Undo**, from Archive, from Settings (which reads the restored project's history for its
Undo) and from an archived banner that restores another project than the page's own. The workstream count
("N workstreams came back as they were.") opens from View details. Focus after a keyboard restore from
Settings moves to Go to it. The page's own project restored from its banner still adds no toast: focus goes to
the heading and the header's Undo is there. The banner's button names the project it restores, "Restore Home
renovation", when that is not the page's project ([decision](docs/decisions/2026-11-toasts-say-it-short-with-view-details.md)).

*Landed in Slice 27.* The column fills the available workspace height below the top bar and
keeps its own long navigation list scrollable while the canvas scrolls independently. The
column has no **Open archive** action. The project's **More** menu opens Archive from root
and nested work routes without navigating away from the current page
([why](docs/decisions/2026-09-root-archive-recovery-guidance.md)).

*Slice 25.8 exercised the column as a product surface:* a root's **Manage pages** disclosure keeps
Home fixed and lets a person toggle the three optional kinds in View Mode. The same root-owned
column remains available on a nested work route, while the work canvas is not presented as a
toggleable page. Keyboard navigation and the existing collapsed-column breakpoint were checked
against the integrated showcase.

*Corrected in Slice 58 (2026-09-29): "desktop-first" is not "desktop-only".* At phone width
(≤ 48rem) the diagram above does not fit: the sidebar alone took two thirds of a 375 px screen.
Below that breakpoint the same single sidebar leaves the grid and becomes a modal navigation
drawer behind a labelled **Menu** in the top bar, with a focus trap, Close, a backdrop and Escape,
the workspace inert behind it. Choosing a destination closes it and moves focus to the workspace;
a resize resets it. While the project column is collapsible (≤ 60rem), choosing one of its links
collapses it again and focuses its toggle, so the chosen canvas is not pushed under an open list.
A 768 px tablet keeps the inline sidebar
([why](docs/decisions/2026-09-phone-navigation-drawer.md)).

*Corrected in Slice 81 (2026-11-16).* The drawer holds the one tree and has **no visible Close**:
its top row is the tree's chevron and pencil, 44 px at drawer width. It is dismissed by Escape, the
backdrop (a button named "Close navigation"), choosing a destination, a resize, or a "Close
navigation" button that is its last Tab stop and becomes visible on focus; each returns focus to
Menu. The pencil's items close the drawer, focus Menu and open their lift with Menu as its return.
The drawer takes the lift's plane, blur, shadow and entrance motion. With no project column there is
no re-collapse hand-off. The 768 px sentence above was wrong: the query is `max-width: 48rem`, so a
768 px viewport gets the drawer ([why](docs/decisions/2026-09-phone-navigation-drawer.md)).

*Corrected at Slice 70 Gate 1 (2026-10-14): one navigation tree.* The global sidebar and the project column condense into one hierarchy. Each root expands to its enabled pages and its workstreams, exactly one current item is marked, and phones get one pattern. The two-column layout above remained the implemented state until Slice 81 landed the tree (see the start of this subsection) ([decision](docs/decisions/2026-10-one-navigation-tree.md)).

*Slice 78.* The sidebar says "Loading projects…" until its first read answers, and "No projects yet" only when a read has answered with none. A failed read says "Couldn’t load your projects." with Try again in a polite status region, so an outage that also fails Home is announced once ([decision](docs/decisions/2026-10-failures-speak-product-words.md)).

*Slice 81 (step 11).* The first Tab stop on every route is **Skip to content**, visible once focused, which moves focus to the one `main`; no page draws a `main` of its own. The document title names the place most specific first: "Todos · Home renovation · Canvas Work Manager", "Cabinets · Home renovation · Canvas Work Manager", "AI & Agents · Settings · Canvas Work Manager"; a root's first page is "Home renovation · Canvas Work Manager" ([decision](docs/decisions/2026-11-document-titles-and-skip-link.md)). In-content mentions of a root's first page use the project's name ("Showing Home renovation instead"), never "Home" ([decision](docs/decisions/2026-11-a-root-first-page-is-named-by-its-project.md)).

*Slice 82.2 (2026-12-01).* The focused skip link is solid: the lifted plane's opaque fill and shadow, so nothing behind it shows through (C82-L1-004, C82-L5-001).


*Slice 82.2 (2026-12-01), continued.* On touch the drawer shows its Close navigation button, and its backdrop is hidden from assistive technology. When the tree flips from the top level into a root and a tree link held focus, focus follows to the current item; the top level, reached with the chevron from inside a project, starts with "Back to &lt;root&gt;", which returns without navigating. The pencil and its menu are named "Pages and workstreams", which is what they open (C82-L6-014); the tooltip follows and the four-click T08 path is unchanged.

*Amended 2026-12-10, Slice 85.2 R20 (§23).* A project that fails to load keeps its place in the tree. After a
place in the same root, the tree keeps that root's pages and workstreams with the failed project as the current row,
its parents open; after a reload it draws the root and its workstreams from the projects list, without pages. A
failed project the list does not know, a missing one and an undone creation fall back to the workspace level, as
before. The page names the project, "Couldn’t load Kitchen" with "In Home renovation" under it, and says "Its
sections and tasks didn’t load."; the action row shows Workspace alone, since nothing can be added to a project that
did not load ([decision](docs/decisions/2026-10-failures-speak-product-words.md)).

---

# 24. Home Dashboard

Prototype the dashboard as a configurable widget surface.

Initial widgets:

### Today

Tasks relevant today.

### Upcoming

Work approaching within configurable range.

### Active Projects

Active project overview.

*Amended 2026-12-09, Slice 85.2 R14 (§24, §39).* Each project's percentage is its own, by its own formula: the
number its header shows. A non-count figure names its measure, "20% · by estimate points" or "50% · entered by
hand"; a count figure stands alone ([decision](docs/decisions/2026-08-progress-formula-experiment.md)).

### Calendar

Compact upcoming calendar.

### Recent Progress

Recently completed work.

### Daily Digest

Mock AI-generated overview.

*Amended 2026-12-16, Slice 88 (§24).* A digest a connected agent wrote with `write_daily_digest` in the last 24 hours replaces the overview, and says "Written by &lt;connection's name&gt;, &lt;time&gt;". Otherwise the overview shows as before, with "Ask your agent to write today’s digest." under it ([decision](docs/decisions/2026-12-agents-write-the-daily-digest.md)).

### Work Summary

Longer AI-generated progress summary.

### Fun Fact

Low-priority optional daily content.

### Recent Agent Activity

Changes made by connected AI agents.


*Slice 82.2 (2026-12-01).* When Home's Try again succeeds it also asks the shell for a quiet re-read of the sidebar, so one recovery reaches both regions; a sidebar failure still clears only when its own read succeeds (C82-L4-002).

---

*Slice 77 (§24).* Today, Upcoming and Recent Progress task titles open the canonical owner
section, with the same transient expansion and heading focus as Todos. Rows carry page/section
origin identity under workspace.read and omit tasks whose container cannot resolve. Active Projects
shows ancestor names. Task metadata shares status, high priority, date and Overdue ordering.

*Slice 78 (§24, §44).* A failed dashboard read is one alert, "Couldn’t load Home.", with Try again. The Daily Digest can fail alone: the dashboard context's `dailyDigest` is `null` when the AI provider fails, the other widgets render, and the digest's place says "Couldn’t write today’s digest." with Try again and no Details. The provider's reason stays on the host's console; MCP's `get_dashboard_context` returns the same `null` ([decision](docs/decisions/2026-10-failures-speak-product-words.md)).

*Slice 79 (§24).* A workspace with no projects at all, live or archived, opens on a first run: above the widgets, which stay below with their own empty sentences, Home says what projects are for and offers **New project**, which opens the sidebar's one creation form (the Menu first on a phone). It is said only after the project read answered, never while loading or after a failure, and it goes when the first project arrives ([decision](docs/decisions/2026-11-empty-workspace-offers-the-first-project.md)).

*Slice 79 (§24).* The Daily Digest's overdue line leads to the tasks: under its prose it lists up to five overdue tasks from the same dashboard context, each linking to its owner section as Today's rows do, then a muted "and N more overdue" with no link. A failed digest shows only its failure ([decision](docs/decisions/2026-11-digest-overdue-line-leads-to-the-tasks.md)).

*Amended 2026-11-30, Slice 82.1 (§24).* Today, Upcoming, Recent Progress and the Daily Digest's overdue rows link to the task, not only its section: the link carries `?task=<id>`, and the owner Task List marks the row "Linked", brings it into view and focuses its title, with task details closed. If the task has left that list, the section says "The task this link points at isn’t in this list any more." and focuses its heading; nothing searches for it ([decision](docs/decisions/2026-10-rows-open-their-canonical-owner.md)).

*Amended 2026-12-10, Slice 85.2 C2 (§24, §34).* The arrived row's mark reads "Opened from link", which says why it
is marked; its release rules are unchanged ([decision](docs/decisions/2026-10-rows-open-their-canonical-owner.md)).

*Amended 2026-12-04, Slice 81.1 (§23, §24).* Home adds no gutter of its own: the workspace's padding is the page's one gutter, so on a phone the tiles take the workspace's width, and Home's heading starts where a project page's header does ([decision](docs/decisions/2026-12-pages-keep-one-gutter.md)).

# 25. Dashboard Widget Model

```ts
interface DashboardWidget {
  id: string;
  type: DashboardWidgetType;
  position: number;
  size: WidgetSize;
  config: unknown;
  hidden: boolean;
}
```

Initial size choices:

```text
small
medium
wide
full
```

Avoid implementing arbitrary pixel resizing initially.

The prototype should test whether resizing is useful before building a sophisticated layout engine.

*Note, 2026-12-07 (Slice 85.1, R5): the four sizes are minimum spans of a 12-column grid (small 3, medium 6,
wide 8, full 12). Tiles are packed into rows in the person's order; a tile that does not fit closes the row, and
the last tile of every row stretches to fill it, so no row ends in a hole. On a phone every tile spans the row.
See [the dashboard layout decision](docs/decisions/2026-08-dashboard-layout-and-content-split.md).*

---

# 26. Project Page Design

**Slice 89.** Use the active root’s plus to create a named base page. More → Make workstream turns on status, progress and dates while keeping the URL, canvas and history. This replaces the optional-page picker and direct Add workstream flow. Old page links remain readable.

The project page is the central product experience.

Structure:

```text
Project Header

Project Navigation / Controls

Section Canvas
```

Header:

```text
Icon

Project Name

Status

Progress

Target Date  (Due date, on a unit of work)

Undo · Redo

More
```

**Section creation belongs to the canvas, not the project header.** Contextual insertion points
open one creation dialog at the selected location; they do not use a Quick Add header or controls
row. A canonical canvas's dialog — a root's Home or a workstream's Work canvas (*Slice 65*) — also
offers **Add shortcut**. The project **More** menu keeps the
project-level actions, including **Open archive** for the root recovery dialog
([why](docs/decisions/2026-09-canvas-chrome-is-revealed-not-moded.md)).

*Slice 82.3 (2026-12-02), correcting line 1264.* The dialog offers the shortcut as its **Shortcut** choice (§27).

*Landed in Slice 27.* The former Quick Add and Edit Layout controls are removed; the canvas
owns section and shortcut creation at the point where each will appear.

*Slice 76.* A labelled ghost “Add a section” follows a populated canvas whenever its combined
placement order is complete. It is a sibling after the drop list; the empty canvas keeps its
primary add action. Small insertion marks remain visible before placements and in grid gaps.

The header itself is rendered **once per project** — at the top of the workspace track, above
whichever page is showing (*Slice 81:* there is no navigation column beside it; §23). It describes the
project, not the page, and a header living inside Home would vanish the moment another page
rendered.

*Corrected in Slice 81 (Q6 (i), 2026-11-10).* The header's `h1` names the **current page**: the
project's name on a root's first page and on a workstream; on a root's Todos and
Reflections the page's name ("Todos"), with the project's name as the breadcrumb's first step above
it. The header still carries the project's facts, history and More; the pages draw no heading of
their own, so a page is named once and the heading equals the navigation tree's current item
([decision](docs/decisions/2026-11-document-titles-and-skip-link.md)).

*Slice 81.* The structure above has no navigation row: a root's pages and its work are in §23's
navigation tree. The header begins with a **breadcrumb**, the path to the place, above the `h1`: on
a workstream its ancestors as links and its own name as text ("Home renovation › Kitchen ›
Cabinets"); on a root's other pages the project as a link and the page as text; none on a root's
first page. Its links are themed pills, 44 px on touch; Archive's origin sentence uses the same
component's inline variant ([decision](docs/decisions/2026-10-one-navigation-tree.md)).

*Landed in Slice 41, amended in Slice 74.* **Undo** and **Redo** are two always-present icons in the header, before More.
A committed write's toast also offers Undo of its exact receipt. Header controls act on the **displayed project's**
history (§31): a root's on every root page, a sub-project's on its work page. Each is enabled only
when the server summary offers a step in that direction and that step is not blocked; otherwise it
stays focusable and says why — "Nothing to undo", "Saving a change…", "Undo unavailable while
Legacy attic is archived". Results and refusals appear in one toast docked at the bottom of the
content track. A cross-owner write whose writer has no toast of its own offers Undo and Open owner
there; receipt Undo checks the owner's current next step without replacing the header's summary.
Header and toast transitions exclude each other. Archiving from More closes its confirmation,
then opens “Archived {name}.” with Undo. The archived project stays on screen with
its Undo enabled. Below 40rem the header's actions move to their own row under the identity, so the
name keeps its width ([why](docs/decisions/2026-09-project-header-history-controls.md)). *Repaired in
Slice 45:* that row and the Undo/Redo pair wrap, so the controls stay inside the header and can be
tapped at 375 px even though the global sidebar keeps its width.

*Note, 2026-12-09 (Slice 85.1, R9 and R17):* Undo and Redo are labelled buttons, not icons alone: the label
names the step ("Undo: Removed the Markdown section", "Nothing to undo", "Undo: saving a change…") on one line,
cut with an ellipsis rather than wrapped. Below 48rem the header is four rows: the path's parent step, the icon
and name with only More beside it, a facts line (status, date and Details), then Undo and Redo; above 48rem they
sit on the name row before More ([decision](docs/decisions/2026-09-project-header-history-controls.md)).

*Corrected 2026-12-12, Slice 85.4 RU (C85-L3-001).* On the phone the label is not cut: below 48rem it wraps between
words with no ellipsis and its button grows with it, and a step too long to sit beside Redo takes the row, Redo moving
under it; at 48rem and up it stays one line with an ellipsis (the decision's 2026-12-12 amendments,
[decision](docs/decisions/2026-09-project-header-history-controls.md)).

*Since Slice 56,* a descendant-owned row on root Todos or Archive offers a separate
`Open <owner> history` link to these existing header controls. The `#history-controls` route scrolls and focuses
the group after the owner loads, including on reload. The link offers the current owner's history,
not a guaranteed Undo of that row; a root-owned row adds no link.

*Since Slice 74,* a committed task Delete from a Task List or root Todos opens `Archived “{title}”.`
(*since Slice 84,* the action is Remove task and the toast `Removed “{title}”.`, §34)
with receipt Undo and Open archive. Undo stays present but aria-disabled while its owed summary
read settles; it disappears when that receipt is no longer the enabled next step. Opening Archive
records no write, so it does not replace Delete as the latest action
([why](docs/decisions/2026-10-feedback-is-one-toast-with-undo.md)).

*Since Slice 79,* every page of a project that is archived, or under an archived ancestor, shows a
banner under the header that names the outermost archived owner and restores it in place. Its
canvas is read-only: no insertion marks, Add a section, drag, resize, section rename, settings or
remove, and the sections' own write controls are absent, not disabled. Task List rows are static,
with no drawer; an empty archived canvas says "This page has no sections." Collapse stays and
toggles locally, unsaved, from the stored state. An archived root's Todos has no task checkbox,
Complete or Delete, and its Reflections page no composer; their empty sentences say "Restore to
view N hidden todos." (or reflections) when work is hidden (§31). The header's Rename, status,
Undo/Redo and More stay ([why](docs/decisions/2026-11-archived-pages-are-read-only.md)); on a
workstream archived with its owner More has no status buttons, because only the owner's restore can
bring it back (*Slice 80*).

*Slice 80's archive confirmation.* With live workstreams beneath the project, More's Archive asks
"Archive “X” and its N workstreams?", says they leave the sidebar together and that restoring “X”
brings them back, and lists each one with its status, nested by depth, as static text in a region
that scrolls by itself. Its button says **Archive all**, and a press names exactly the list on
screen. With none, the confirmation is the one it always was. If the list was stale the dialog
closes and the header says "The workstreams under “X” changed. Choose Archive again to confirm the
current list.", with the reason under Details, and the page re-reads; on a project under an archived
owner it says "Restore “Owner” first." The toast counts what the response moved:
"Archived X and N workstreams." ([why](docs/decisions/2026-11-cascading-project-archive.md)).

*Slice 82.3 (2026-12-02), correcting line 1334.* The late refusal says "Nothing was archived: the workstreams
under “X” changed since the list was shown. Choose Archive again to see the current list." (C82-CL-10). History
labels say **Restored**, as the toasts do (`Restored "X" and N workstreams`; C82-CL-14), and a project status has
one casing everywhere, "On hold" included (C82-CL-15). Undo refusal details quote a label once, name no record ids
and, for a take-down refused by a live workstream, say "Archive or move it" (C82-CL-02, C82-CL-07).

*Slice 74 feedback.* One toast owns the confirmation, actions and transition result. It follows
the acted region in Tab order and is docked at the content track's bottom, with a matching reserve.
Status feedback closes after eight unattended seconds. Hover, focus and modal suppression pause
that timer and restart eight seconds when the pause ends; alerts and pending Undo never time out.
Header Undo remains the untimed equivalent path. Escape inside a toast closes only that toast.
Navigation, a newer write and prototype reload close it; an explicit Retry remove is exempt from
the newer-write rule. Under a modal lift the toast is hidden without being discarded, and it is
solid whenever another lift is open. Focus moves to it only from body or the removed control;
dismissal falls back to a surviving action or heading. Receipt Undo morphs the same toast, focuses
Dismiss, and may hand focus to a restored section heading with a bounded wait. Restore toasts name
the actual title, breadcrumb and page and offer Go to it when that origin page is enabled.
Settings project recovery instead names the resulting status and offers Open it without Undo.

*Slice 82.3 (2026-12-02), correcting line 1361.* Settings' project recovery offers Go to it and Undo, as
Archive does. A removal's Undo that lands elsewhere says "It landed on another page." or "It is on a page that is
switched off. Turn that page on to see it.", with no page id; a refusal for want of a page says its first sentence
in the toast and the repair under View details.

*Slice 79 (Open question 9, user decision).* A toast says one short message. A longer reason, a
refusal's repair lines or a failure's raw reason open from **View details** in a modal view titled by
the message: focus goes to its Close and back to View details, Escape closes only the view, and the
toast stays open while the view is. An undo refused by a conflict says "Couldn’t undo." (or
"Couldn’t redo.") with the full sentence in the view. The live region still announces the message,
reason and lines ([decision](docs/decisions/2026-11-toasts-say-it-short-with-view-details.md)).

*Slice 75 placement.* A section or shortcut created from the canvas dialog is scrolled to its top
and its heading (`tabindex="-1"`) takes focus, for every type, instead of focus returning to the
insertion point. A cancel, or a create that landed after the page changed, returns focus as
before ([why](docs/decisions/2026-10-feedback-stays-on-the-object.md)).

*Since Slice 55,* a newly recorded section update's header label names a lone rename (including
the resulting default after a title clear), Markdown edit (`Edited Markdown in …`), collapse or expand, or resize to
its saved column count. Mixed updates and other configuration changes use one general "Updated"
label for their one action. Undo and Redo reuse that stored label after reload; older action labels
are left as recorded ([why](docs/decisions/2026-09-section-update-history-labels.md)).

*Landed in Slice 42.* The same header controls remain available after creation Undo: the creator's
missing-project URL shows the captured creation action and its Redo. Undo is allowed only before
content, children, references, field changes or another actor's history depend on the project; the
project and its canonical page return with their original ids on Redo. The parent header does not
gain the child action; it names the child's history and links to it
([why](docs/decisions/2026-09-project-creation-history.md)).

*Slice 73.* More is a top-layer menu: Edit details, a group of four status radios, a separator,
Open archive, a separator and Archive project/workstream (absent while archived). Arrow keys wrap, Home/End
jump, and Tab or Escape close it. Edit details opens a modal draft for Name, Description and
Target date (Due date for a workstream), with Clear, one primary Save and Cancel. One Save sends
one PATCH containing only changed fields, and records one history step. Unchanged Save writes
nothing; a blank name is refused. Clean fields follow live refreshes while dirty fields retain
their base. Dirty Cancel, Escape or backdrop dismissal asks Discard changes; failure retains
the draft and owns one dialog error. Archive opens a separate modal danger confirmation; it
still stays on the project with Undo. Closing returns focus to More, while Open archive
lands on its heading. These replace the former inline More forms
([decision](docs/decisions/2026-10-more-is-a-menu-with-a-details-dialog.md)).

*Amended 2026-11-30, Slice 82.1:* Save reads the date field itself. A half-typed date (a year of 0202, or a part
left empty) is refused under the field with "Enter a full date, such as 2026-09-04.", focus goes to it and nothing
is saved; Clear empties the field even after a partial entry ([decision](docs/decisions/2026-11-a-typed-date-saves-once.md)).
*Amended 2026-12-04, Slice 84:* the sentence's example reads "such as 4 Sep 2026.", the product's one form for a date
([decision](docs/decisions/2026-12-dates-read-one-way.md)).

*Amended 2027-01-02, Slice 103:* Edit details includes Icon for projects, user-created base pages
and work items. A searchable inline palette within the same modal offers common emoji, default
clearing, and one pasted/native-keyboard standard emoji on engines supporting Unicode RGI emoji
strings (older engines accept listed choices). Selection remains draft-only until Save; the existing
changed-only PATCH, history, Undo/Redo and failure/discard behavior apply. Existing legacy icon
strings are preserved unless intentionally changed. The header and project navigation reflect a saved
icon; built-in page navigation retains app-owned monochrome marks. Escape closes the picker before
Details, with focus returned to its opener; composing keyboard events do not close or commit it.

## Two kinds of project

*Terminology correction, Slice 60 (2026-09-30).* People and agents call the nested
`kind: 'subproject'` a **workstream**. Roots remain projects. The identifier, ids, routes, tool
names and recorded history labels remain unchanged; this is a prose change
([decision](docs/decisions/2026-09-workstream-user-terminology.md)).

*Slice 66 removes the former Sub-Projects section; Work navigation and Add workstream remain the
hierarchy surface.*

A project is one of two things, and the difference is structural rather than cosmetic:

| | **Root project** | **Subproject** |
|---|---|---|
| Is | a configurable workspace | a unit of work |
| Parent | none, ever | required — a root or another subproject |
| Children | subprojects | subprojects, to any depth |
| Canvases | one per enabled page | exactly one work canvas |
| Pages | Home, plus optional pages | one, fixed: its work canvas |

`kind` is part of the stored model and the schemas — a discriminated union, not a label
derived from whether `parentProjectId` happens to be set. Roots and subprojects share an ID
space and a repository so references between them stay cheap, but their create and update
operations are separately named and separately capable. A root cannot acquire a parent; a
subproject cannot acquire pages; neither converts into the other.

A subproject carries the work metadata the canvas vocabulary needs: a description, an optional
**due date** (the existing date-only `targetDate`, relabelled), a status, and a `completedAt`
timestamp. Empty descriptions and undated work stay valid — most work units will have both.
Completion is explicit and does **not** complete descendants; reopening clears `completedAt`.

*Landed in Slice 39: every change to an existing project is an **undoable operation**.* Rename,
description, icon, due or target date, status, parent, layout mode and progress settings all run
through one write, and each call that changes something records exactly one action in the acting
person's or agent's history **for that project** — a sub-project's own history, not its root's, even
when the write moves it to another root. The status names the step: entering `archived` is an
**archive**, leaving it a **reactivation**, and everything else — completion and reopening included —
an **update**. One call that changes a status and a name is one step. A call that changes nothing
records nothing. Undo writes back exactly the fields that call changed and Redo writes them again, so
an unrelated edit someone made since survives both, while a later change to the same field refuses.
A completion time comes back exactly as it was recorded, never re-stamped. Reversing a move re-checks
the destination as if it were a new move: it must still exist, must not sit beneath the project, and
must not be under anything archived. *Landed in Slice 42:* creating a root or subproject records one
`project.add` in the created project's own history and returns `{ project, operation }`. Undo removes
only an untouched project and its canonical page; Redo restores both with the same ids and original
`createdAt` values, while stamping each `updatedAt` with the Redo time. A subproject's creation belongs to its own history, so a parent page reports it with an
Open link. After the creator undoes creation, `/projects/:projectId` keeps that actor's Redo
reachable in a recovery view; other actors see the ordinary unavailable state
([decision](docs/decisions/2026-09-project-creation-history.md)).

## Pages

Pages are persisted records — stable ID, owner project, kind, enabled state, and the canvas
layout where the kind has one. Four kinds are a root's, and one is a subproject's:

```text
Home        required on a root, exactly one, cannot be disabled

Todos       optional  (§34)
Archive     optional  (§31)
Reflections optional  (§36)

Work        required on a subproject, exactly one
```

A subproject's work canvas is a page record like any other — that is what keeps the ownership
chain in §27 unbranched, since every section belongs to a page. It is simply not a *tab*: it
cannot be disabled, cannot be added, and has no toggle API. Only the four root kinds are
navigation.

Home and a subproject's work canvas are full section canvases: every registered section type
(§30) may be added to either. Reflections owns its own reflections container and shows the
journal feed. **Todos and Archive are derived** — they project rows that live elsewhere and
own none of their own.

A new page kind is a deliberate addition: an entry in the capability table plus a renderer.
The prototype is not building a generic page builder, and arbitrary user-defined pages are a
non-goal (§80).

Which pages a root shows is ordinary persisted product state, defaulting to **Home only** for
a new root. Disabling a page keeps its content, its layout and every reference to it —
nothing is destroyed by a toggle. A URL pointing at a disabled page falls back to Home, says
why, and offers to re-enable it.

*The model landed in Slice 25.1 and the operations in Slice 25.2: `kind` is stored and
enforced, every project owns its canonical page, and every section names one. A root's optional
pages are listed and toggled through `ProjectPageService`, `GET`/`PATCH
/api/projects/:projectId/pages`, and `list_project_pages`/`set_project_page_enabled` over MCP.
"Defaulting to Home only" is the literal stored state: an optional page's record is created by
its first enable, and disabling one writes a single boolean and keeps everything on it
([why](docs/decisions/2026-09-optional-pages-are-created-on-first-enable.md)). Slice 25.3 added the
**navigation**: §23's second column (since Slice 81, the one navigation tree), §68's two routes,
and the renderer behind Home and a sub-project's work canvas. Slice 25.5 added Todos (§34), Slice
25.6 added Archive (§31), and Slice 25.7 added Reflections (§36). Slice 101 retires the Archive page renderer in favor of the existing dialog. Other page kinds without renderers are
still not advertised in the navigation tree and a URL pointing at one falls back to Home saying it is
not built yet. A sub-project's
`/pages/…` URL is refused the same way, because it has no pages to name.

Slice 25.5 adds a **fragment** to both project routes — `#section-<id>` — so §34's Todos rows can
link to the container that owns them and not merely to the page. It is handled by the canvas rather
than by the router's global anchor scrolling: the application scrolls its own region, and a canvas
is loaded asynchronously, so a scroll attempted at navigation time lands before the section exists.
The canvas matches the fragment against the sections **that page actually loaded**, never
interpolating it into a selector; an unmatched one leaves the canvas usable and says so. Arriving
writes nothing — a collapsed target is opened for that visit only.*

*Slice 25.8 completed the person-facing optional-page path. The project navigation manager shows
the root's actual page records, updates navigation only after the page write and fresh context read
settle, and preserves the confirmed state on refusal. A URL for a disabled optional page other than Archive falls back
to Home with an exact re-enable action for that kind; unknown, unbuilt, Home, work and subproject
page requests do not acquire an enable action.*

*Landed in Slice 38: a page toggle is an **undoable operation**.* Every toggle that changes the
stored state records exactly one action in the owning **root's** history — whatever route the
control was on — and answers `{ page, operation }`. The two writes §26 gives a page are two
operations, not one: the first enable creates the record and records `page.add`, while every later
change of the switch records `page.update`. A toggle already where it was asked to go is still not a
write: it answers a `null` receipt and changes no timestamp, event, history revision or Redo branch.

Because the first enable is what *creates* the page, undoing it **removes** that page — the same
record, and only while it is still the one that enable created and nothing on it refers to it. Any
canonical section on the page, archived ones included, and any shortcut placement on it refuses the
whole reversal and asks for that reference to be removed first; nothing is cascaded, emptied or
cleaned up on its behalf, because a page toggle must never destroy content. Redo brings the same page
id and `createdAt` back. Undoing a later toggle writes the switch back and nothing else, so sections,
their layout, their rows and every reference survive both directions.

Enabling a page is still allowed while the project is archived: its navigation visibility can be
adjusted without changing content. Open archive itself requires no enable write (*Slice 74*).
Reversing a page toggle through history is **not** allowed: a page transition is blocked on an archived
root in either direction, like every other family, so history is not a way around the freeze
([why](docs/decisions/2026-09-optional-page-operation-history.md)).

*Corrected at Slice 70 Gate 1 (2026-10-14).* The decisions below change the project page.

- Add workstream proposes the open workstream as Parent, and the root only on root pages.
- Adding a task keeps focus in the add field and does not open its details ([decision](docs/decisions/2026-10-creation-defaults-follow-the-open-work.md)).
- Section tools stay visible at low emphasis at rest, and adding a section is a persistent affordance.
- Confirmation and Undo for a removal appear beside the change ([decision](docs/decisions/2026-10-frosted-glass-depth-direction.md)).


*Slice 82.2 (2026-12-01).* Available Undo and Redo draw the secondary edge; a control's own transition is `aria-busy` and pulses; at 48rem and up the word shows beside the icon. The header's Retry is "Retry history", and history re-reads by itself when the canvas's read recovers, with no write (C82-CL-06). Every dialog's buttons end with the commit: Cancel, then Save, Create or Archive all, `--space-3` apart ([decision](docs/decisions/2026-11-dialog-actions-end-with-the-commit.md)). The archive confirmation says "This list changed while it was open. It now has N workstreams." when a live frame changes its list (C82-CL-16).

---

# 27. Section Canvas

The first prototype should support two experimental layouts.

## Flow Layout

Notion-like:

```text
[ Overview                         ]

[ Tasks                            ]

[ Timeline                         ]

[ Reflections                      ]
```

Supports:

- drag reorder
- collapse
- snapped width resizing

*Landed in Slice 27.* Flow keeps one ordered column. Width handles snap to the supported
4, 6, 8 or 12 column spans, and content height remains intrinsic so sections reflow vertically
as their contents change.

---

## Grid Layout

Dashboard-like:

```text
[ Tasks             ][ Progress   ]

[ Timeline                       ]

[ Reflection ][ Milestones       ]
```

Use a 12-column CSS grid.

Sections receive:

```text
columnSpan
```

rather than absolute X/Y coordinates.

Example:

```text
12
8
6
4
```

This gives substantial flexibility without prematurely creating an infinite-canvas system.

*Slice 75.* The canvas holds the working placement (the one holding focus, or the last one
pressed) still while placements above it change height. A scroll since the last layout change,
the person's or a reveal's, stands as the new baseline. Nothing is held at offset 0, off screen
or during a drag, and native scroll anchoring is off for the canvas so the two never correct the
same growth twice ([why](docs/decisions/2026-10-feedback-stays-on-the-object.md)).

---

*Slice 77 (§27).* Read-only shortcut task rows open their source section through the title.
The frame says “Read-only here. Open the source to change it.” The picker groups sections by
owner/page and offers an on-demand read-only Preview through the viewer’s content grants.
Discovery carries the canonical section record including config, but never task/reflection rows.
Preview stays inside the dialog and passes no navigation source link.

## Who owns what

One chain, and it does not branch:

```text
project → page → section → row
```

A section belongs to a page; a row belongs to the section that owns it (see
`docs/decisions/2026-09-sections-own-their-data.md`). Rows keep the `projectId` and
`sectionId` they already carry — a row's *page* is derived from its section rather than stored
a second time, so the two cannot disagree. Document integrity checks that they agree anyway.

Sections reorder within their page. Reordering one page never renumbers another, and
duplicating a section leaves the copy on the page that owned the original.

Subprojects are not sections and do not live on a page: they belong to the parent's work
hierarchy. §23's navigation tree shows it and **Add workstream** creates nested work.
The former Sub-Projects section is retired in Slice 66; no hierarchy view remains on the canvas
([decision](docs/decisions/2026-10-retiring-the-sub-projects-section.md)).

*Landed in Slices 25.1 and 25.2. Sections carry `pageId`, `validateDocumentIntegrity` holds a
section's page and project in agreement, and positions are dense **per page**: adding,
reordering, duplicating, removing and restoring all renumber one page and never another. A read
that names no page spans the project grouped by page, since two pages both number from zero.*

## Where a write lands when nobody said

A person creating a section and an agent's `create_task` both have to resolve a canvas or
container. With pages, "the project's task container" is no longer a single answer, so the
resolution is stated rather than inferred:

- **Nothing supplied** — a root resolves a matching container on Home; a subproject resolves
  one on its sole canvas.
- **A page supplied** — resolve there, but only if that page accepts that kind of data.
  Otherwise refuse; do not fall back somewhere the caller did not name.
- **A section supplied** — authoritative, and it must agree with any page or project also
  supplied. A mismatch is an error, not a preference order.

A write never lands on a disabled page. Silent placement somewhere invisible is worse than a
refusal, because the writer believes it worked.

*Landed in Slice 25.2, in `SectionService`. At that time, all three cases were reachable for a
person through Quick Add; Slice 27 replaced that control with contextual canvas creation. HTTP
and `create_task`/`add_reflection` over MCP retain the same resolution and stay reachable with
`tasks.write` or `reflections.write` alone — resolution runs through the unchecked doors a row
write already uses on its own behalf, and acquires no `projects.read`.*

*The disabled-page rule needed one more sentence than it has above, because §27 also says a
source on a disabled page is still a valid source. The two are about different verbs: **placing**
new content on a disabled page is refused — adding or duplicating a section there, creating or
moving a row into a container there — while everything already there
stays readable, editable, reorderable, removable and restorable. Undo is never behind a toggle
([why](docs/decisions/2026-09-a-disabled-page-hides-navigation-not-data.md)).*

*Landed in Slice 27.* Section and shortcut creation may include an optional `position`.
The domain inserts at that point and densely renumbers the page's combined section/shortcut
order in the same operation. The canvas remembers an insertion anchor by placement ID and
resolves its current position when the dialog is submitted; a missing anchor is reported instead
of silently appending. Grid gaps are insertion targets in the existing wrapping order, not cells.
The chosen supported width is retained if neighboring placements change while the dialog is open
([why](docs/decisions/2026-09-contextual-insertion-names-its-position.md)).

*Landed in Slice 31, amended in Slice 35.* A section removed from the current canvas yields its
server operation receipt to an accessible, page-local Undo action. The notice keeps only that receipt in memory; it clears
on leaving the canvas or reloading, and does not depend on Archive being enabled. When the
remove response is uncertain, the canvas exposes an explicit retry with the original action
after the section has disappeared from a live refresh. A live refresh never repeats a write
([decision](docs/decisions/2026-09-disposable-removal-and-immediate-undo.md)). *Amended in
Slice 74:* the removal's receipt is reported to the project history store and retained by the
acting toast. “Removed the {name} section.” offers receipt Undo for listed and unlisted removals,
plus Open archive when listed. Explicit Retry remove and read-only Retry refresh stay in that
same toast ([why](docs/decisions/2026-10-feedback-is-one-toast-with-undo.md)).

*Landed in Slice 32.* Explicit section creation, movement and editable settings writes use the
same page-local receipt surface. A completed contextual add records `section.add`; a completed
move records `section.move` against the page's combined section/shortcut order; and title,
config, collapse and column-span changes record `section.update` with only the changed fields.
Normalized no-ops, cancelled edits, a move clamped to its current position and implicit
row-container creation record nothing. *Since Slice 37* duplication records the `section.add` it
is, capturing the copy that was actually made: Redo replays that copy rather than duplicating a
source that may have changed or gone since. Duplication still copies configuration and layout and
**no rows**. Since Slice 35 the receipt names its history and carries
that history's `revision`, so a page keeps the newest committed operation when concurrent responses
arrive. *Since Slice 41* none of these writes shows a notice: each reports its receipt to the
project header, whose Undo and Redo replaced the page-local action (§26). Undo is field-aware for settings,
placement-aware for moves, and refuses when the recorded footprint is no longer safe to restore
([decision](docs/decisions/2026-09-section-edit-undo-boundaries.md)).

*Amended in Slice 36.* Implicit row-container creation still records no separate `section.add`.
Instead the created container is captured inside the single `task.add` or `reflection.add` action,
so Undo/Redo removes and restores the row and container together with stable ids
([decision](docs/decisions/2026-09-row-operation-history.md)).

## Shortcuts on Home

A project's **canonical page** — a root's Home or, since Slice 65, a workstream's Work canvas — may
show a section that canonically lives somewhere else in the same root tree: another of the root's
pages, or any subproject at any depth, ancestors and siblings included. A root's optional pages
(Reflections, Projects, Todos, Archive) never hold shortcuts. This is a **placement**: a stored
reference to a source section ID plus its own position, span and collapse state. No rows are
copied and the source's configuration is not duplicated; there is exactly one owner of the
data, and it is the source.

The canvas holds one combined ordering of its own sections and its shortcut placements — a shortcut
sits in the canvas like anything else.

Rules the model enforces rather than the UI suggesting:

- source and destination are in the same root tree, and the same workspace — and they stay so:
  moving a sub-project to another root is refused while any placement has exactly one end — its
  canvas or its source — inside the moving subtree, naming each placement to remove first
  (*Slice 40*, [why](docs/decisions/2026-09-forward-reparent-refuses-cross-root-shortcut.md);
  *amended in Slice 65*, which added the canvas end, [why](docs/decisions/2026-10-work-canvas-shortcut-destinations.md))
- no shortcut to a shortcut, and no shortcut to itself
- removing a placement never archives the source
- an archived source shows an unavailable placeholder — not its content — and restoring the
  source revives the reference
- a source on a *disabled* page is still a valid source; hiding a page hides navigation, not
  data

The first pass renders source content **read-only**, identifies where it came from, and offers
**Open source** for editing. The placement's own layout stays editable. Whether embedded
editing is worth the ambiguity of two live views of one section is a question for later use,
not an assumption to build in now.

*Since Slice 69* an untitled source's shortcut is named with its owning project:
`Markdown (Garden)`, including a same-project source on another page (`Reflections (Home renovation)`).
A titled source keeps its chosen title alone. The frame, its control names, canvas placement
labels, newly recorded history labels and the add's Activity summary share this rule. The frame
follows the owner's current name on a resolved read; each recorded label and summary freezes at
write time. Local section names and existing historical text are unchanged
([decision](docs/decisions/2026-10-untitled-shortcut-sources-name-their-owner.md)).

The control that creates one is labelled **Add shortcut**.

*Slice 82.3 (2026-12-02), correcting line 1765.* Where shortcuts are allowed, **Add a section** opens with a
choice named "What to add": two pressed buttons, **Section** and **Shortcut**, the current one pressed, and one
line under it, "A shortcut shows a section from elsewhere in [root] here, without copying it." Pressing one keeps
focus on it; the shortcut footer's Back returns to the section form's type select
([decision](docs/decisions/2026-12-add-a-section-offers-a-shortcut-choice.md)).
*Slice 85.2 (2026-12-09), C1.* The line follows the choice that is made: in Section mode it reads "A section adds
new content to this page."; in Shortcut mode it keeps the shortcut sentence. The pair is one joined choice group
whose pressed segment carries a check ([decision](docs/decisions/2026-12-add-a-section-offers-a-shortcut-choice.md)).

*Landed in Slice 37.* Every placement write is undoable. Adding, resizing, collapsing, moving and
removing a shortcut each return an operation receipt and record one action in the **destination**
root project's history, never the source sub-project's — a placement belongs to the canvas it sits
on. A same-value resize or collapse, and a move to the position the placement already holds, write
nothing and carry no receipt. Undo and Redo of any of them **write** the placement only: the source
section, its configuration and its rows are never written and never returned as content, so an edit
to the source is never a conflict for a placement action. Recreating a placement does *read* the
source, because §27's own rules — same root tree, same workspace, not the destination page itself —
have to hold before a reference may exist again. Recreating a placement returns the same id pointing at the
same source, including when that source has since been archived or hidden — it comes back as the
existing unavailable placeholder, which is recovery of the reference rather than a second Add
([why](docs/decisions/2026-09-section-restore-and-shortcut-history.md)).*

*Landed in Slice 25.4. Home stores sections and shortcut placements in one combined order;
the resolver returns the source section and project/page identity without rows, and the source
content is mounted read-only with an **Open source** link. Placement writes require the same-root
Home and project-write rules; archived source sections show `source_archived`, while a source
project or ancestor archived beneath it shows `source_hidden`. A disabled source page remains a
valid source because disabling hides navigation, not data.*

*Amended in Slice 65.* A workstream's Work canvas is a destination with exactly Home's rules: same
root and workspace, never its own page, any depth. Its placement writes are recorded in the
**workstream's** history — the destination project's, never the root's or the source's. Undo and
Redo of a reparent apply the same one-end-inside rule as the forward move. There is no new tool or
grant ([why](docs/decisions/2026-10-work-canvas-shortcut-destinations.md)).

*The integrated 25.8 showcase put all seven registered section kinds and four shortcut placements
on root Home, used a Reflections-page source and a nested work source, and observed source updates
without copying rows. The source frame stayed read-only and identified its canonical owner; removal
changed only the placement. This is browser/MCP evidence for the ownership boundary, not a decision
that embedded shortcuts are yet an MVP requirement.*

*Slice 66 removes the retired Sub-Projects view from those seeds; Home now has six registered
section kinds with the same four shortcut placements.*


*Slice 82.2 (2026-12-01).* On touch, insertion points say "Add section" and their names begin "Add section before" or "Add section after"; section tools show their words at full opacity. After a removal paints, removal controls ignore the pointer until it moves 8 px or 700 ms pass, so nothing destructive lands under it.

*Amended in Slice 85.5 (2026-12-14), the controls.* Every insertion point and the canvas's end button say
**Add section** (the empty canvas's button too); their accessible names still begin "Add section before" or "Add
section after". On a fine pointer an insertion point between rows is a hairline with a 24 px "+" chip that appears on
hover or keyboard focus; a grid gap shows a dashed ghost cell on hover or focus only. On touch the canvas's rows are
44 px apart and each holds a 32 px "Add section" pill clear of the cards; grid gaps offer no control on touch (the end
button and the pills cover them). A resize has one handle, on the placement's end edge, in both layouts and on every
pointer: it is quiet at rest and full ink while its card is hovered or holds focus, its touch target is 44 px (at the
canvas's end edge too, since round 3b), and while one resize runs every other handle and insertion point hides and the resized card's
header tools fade, returning on commit or cancel. During a resize a column guide sits beneath the cards (twelve
columns in grid, the four widths in flow) and a badge names the width: "One third", "Half", "Two thirds" or "Full
width" in flow, "8 of 12" in grid; the same wording is the handle's value and what a polite live region announces
("Notes set to two thirds width.", "Resize cancelled."). Every pointer can also set the width without dragging
(WCAG 2.5.7): a **Width** tool in the section's tools on a fine pointer, and a **Width** submenu in the Section menu
on touch, each a menu of the four widths with the current one checked, committed as a resize is
([decision](docs/decisions/2026-09-canvas-chrome-is-revealed-not-moded.md)).

*Amended in Slice 85.5 (2026-12-14), motion.* The canvas animates its layout. A layout switch (and its Undo and Redo)
moves every card to its new place and size over 240 ms, the cards' tools fading for the switch and the canvas keeping
its height until it ends; a move by keyboard or the Section menu, a Width choice, each keyboard resize step and Undo
and Redo of those move the affected cards over 180 ms (a keyboard step 120 ms); focus stays on the moved card's grip or
Section button. A change made elsewhere (another tab, an agent) slides the cards into place too, without taking the
pointer: a press during it still lands. A drop or a pointer resize's release lands at once (the drag already showed
it), and a change from elsewhere waits while a drag or a pointer resize runs. Under reduced motion nothing moves: every change lands in
one frame ([decision](docs/decisions/2026-12-canvas-motion.md)).

*Amended in Slice 85.5 (2026-12-14), pointer move.* Dragging a card by its grip lifts it (slightly larger, a deeper
shadow, on the raised surface) and holds it within the canvas's width; in flow it moves only up and down. Where it
will land shows as a dashed slot at its width, and the other cards slide aside as the slot moves (in grid they reflow
into their new rows). Near the window's top or bottom edge the page scrolls. On release the card settles into the slot
and the new order is saved once, and the live region says where it went ("Moved Notes to position 3 of 6."). A change
made elsewhere while a card is held waits until it is released, then slides in. Under reduced motion the slot still
shows but nothing slides, lifts or settles ([decision](docs/decisions/2026-12-canvas-motion.md)).

*Amended in Slice 85.5 (2026-12-14), pointer resize.* Dragging a card's end-edge handle (with a mouse, a pen or a
finger) snaps its width to the four widths as the pointer passes the halfway point between them; each snap shows the
new width at once and moves over 120 ms: the cards it pushes to another row, or that close up behind it, slide there,
a card that grows is revealed from its old edge, and the handle and badge follow the edge. Escape, or a cancelled
touch, puts the width back (what moved slides back over 180 ms) and says "Resize cancelled."; the release saves once and moves nothing more.
If the save fails the width goes back, the cards it moved slide back, and the resize's error shows. A change made elsewhere while a card is being
resized waits until it is released, then slides in. Under reduced motion each snap lands in one frame. A Task List
row narrower than about 32rem (a card of 4 or 6 columns) puts its meta and Remove under the title, as on a phone, so
the title keeps the row's width ([decision](docs/decisions/2026-12-canvas-motion.md)).

*Amended in Slice 85.5 (2026-12-14), design review round 3.* No card ever slides across another: in a pointer resize's
snap or rollback a card that changes rows fades in at its new place over 120 ms (a card that stays in its row still
slides), and a growing card's new part dissolves in through a soft edge, so no text is shown cut; a card that narrows shows its width at once, its
handle jumping with its edge. Escape returns the handle to rest at once, and the resized card stays above the others
until what moves has settled. In a layout switch the cards are solid until it ends, and a card moving up passes beneath
the others. A grid card's handle is as tall as the card, never its row. Full width is "Full width" in both layouts (the
handle's value in grid: "Full width, 12 of 12 columns"; "Notes set to full width."). A switch made with the pointer is
said ("Layout set to grid."), and the picker fades during a resize. Move keys pressed while a move is still landing are
kept: three presses move the card three places. Timeline rows stack their meta in a narrow card as Task List rows do; a
narrow card's Section button on touch is its icon alone, with the same name
([decision](docs/decisions/2026-12-canvas-motion.md)).

*Amended in Slice 85.5 (2026-12-14), design review round 3b.* A switch from flow to grid ends where its last frame
showed: the grid's rows pack at the top, so no row jumps when the switch ends. In a snap or rollback only a card that
changes both its row and its place along the row fades in; a card that only moves up or down a row slides, beneath the
one fading in. Every card that moves is opaque while it moves, in a snap and in every animated change (a switch, a
key or menu move, Undo, Redo), and its glass returns over 120 ms. A card's tools stay inside it at any width: in a
card too narrow for them they wrap onto a second line at the card's end, and the grip's hint ends at that edge
([decision](docs/decisions/2026-12-canvas-motion.md)).

*Amended in Slice 85.5 (2026-12-14), design review round 3c.* In a snap or rollback, a card that fades in at a new row
waits until the cards sliding out of its new place have left it (at most 120 ms), so it fades into empty space and no
card shows through it half faded. A growing card's soft edge ends at its moving edge, so no faded text shows past the
handle. A toast stays above the cards while they animate. A card about 218 px wide or less, on any pointer, shows its
grip and one icon-only Section button whose menu holds every tool (Collapse, Move up and down, Width, Rename,
Settings, Remove), instead of the separate tools; no content crosses a card's edge (a reflection's date stacks under
its title in a narrow card). Above 48rem, where the project header is too narrow for about twelve characters of Undo's
label, Undo and Redo show their icons alone, still named in full by their accessible names and tooltips. Growth above
the canvas (the header's history row while a write is in flight) is held like growth on it
([decision](docs/decisions/2026-12-canvas-motion.md)).

*Amended in Slice 85.5 (2026-12-14), design review round 3d.* Focus never goes to a tool a narrow card has folded
away: after a rename, a width change (from the Width tool, the Section menu or the resize handle) or a move, it returns
to the card's control that shows, the Rename or Width tool where the card shows its tools and its Section button where
they are folded. A move chosen from the Section menu returns to the Section button, as on touch; a move made with the
grip keeps the grip. With a mouse, the folded Section button is a 32 px tool like the grip beside it; on touch it stays
44 px.

*Amended in Slice 85.5 (2026-12-15), after Gate 2, at the owner's request.* On a phone, or on any touch device held
upright or sideways, the canvas always shows flow with every section at full width. Precisely, that is a window at or
below 48rem, a coarse primary pointer in portrait orientation, or a coarse primary pointer on a viewport at most 30rem
(480 px) tall, which is a phone held sideways. It is a display rule: the project's stored layout and the sections'
widths are unchanged, so the same project is still a grid on a desktop or on a tablet turned to landscape. There the
layout picker, the Width tool and the resize handles are absent. Turning the device switches the display at once, with
no animation and nothing saved. Focus that was on a control the switch hides moves to the nearest control that shows.
Moves keep the reading order
([decision](docs/decisions/2026-12-layout-picker-on-the-canvas.md), 2026-12-15 amendment).

---



# 28. Layout Experiment Flag

Include:

```text
projectLayoutMode
```

with:

```text
flow
grid
```

Switch it from the canvas: a two-icon layout picker ("Flow layout", "Grid layout") at the top right of each project
canvas. The development panel's `gridProjectLayout` flag still turns grid off everywhere.

*Corrected in Slice 85.5 (2026-12-14):* this section said "Switch it from the development panel." The owner asked for
the switch on the canvas, so the panel's control is deleted and the picker replaces it; it is absent below 48rem (and,
since Gate 2, on a touch device held upright, where the canvas always shows flow; §27) and with the flag off, and disabled with its reason on a read-only project
([decision](docs/decisions/2026-12-layout-picker-on-the-canvas.md)).

The prototype should deliberately compare the two approaches.

Do not decide the production model until both have been used with realistic project data.

---

# 29. Section Registry

Section types must be modular.

Create:

```ts
interface SectionDefinition {
  type: string;
  displayName: string;
  icon: string;

  createDefaultConfig(): unknown;

  component: Type<unknown>;

  inspectorComponent?: Type<unknown>;
}
```

Register definitions:

```text
SECTION_REGISTRY
```

*Landed in Slice 29.* Every registered type also declares one capability in the contracts
package's `SECTION_CAPABILITIES`: which rows it owns, if any, and what removing it could leave
worth recovering — owned rows (Task List, Reflections), config prose (Markdown, with a declared `proseKey`) or nothing
(Progress, Timeline, Recent Activity). Ownership (`SECTION_OWNERSHIP`) is derived
from it, and the registry test fails when a registered type has no declaration, so adding a type
now touches its folder, one registry line and one capability line. A type nothing declares — a
stale or hand-edited `type` — has *unknown* recovery, never "nothing to recover"
([why](docs/decisions/2026-09-content-oriented-archive-policy.md)).

*Amended in Slice 64:* a type that owns config also declares its schema in contracts
(`SECTION_CONFIG_SCHEMAS`), and `SectionService` refuses any other config on create and update for
every caller. Only Markdown declares one; a type without one stays opaque
([decision](docs/decisions/2026-10-section-config-validated-on-write.md)).

*Amended in Slice 79:* a definition may also say `summary: true`. Only such a type is given
`reportSummary(text: string | null)`, through which it reports a short summary its frame shows
after the name; Task List is the one type that does. The marker exists because the frame renders
content through `NgComponentOutlet`, which sets every key it is given, and an input the component
does not declare is an error (NG0303) ([decision](docs/decisions/2026-11-task-list-shows-its-count.md)).

---

# 30. Initial Section Types

Prototype:

```text
Markdown

Task List

Sub-Projects

Milestones

Timeline

Calendar

Progress

Reflections

AI Summary

Recent Activity
```

*Slice 66 retires Sub-Projects from the historical Prototype list above; the current registered
types are the eight listed below.*

*Slice 75.* A Recent Activity row that arrives after the feed's first render fades in with
opacity only. Its growth no longer moves a section below it that is being worked in (§27).

Adding a new section type should require minimal changes outside its own feature folder.

## Which pages accept sections

Eight types are registered today. Markdown, Task List, Progress, Reflections, Timeline and Recent Activity are joined by Todos and Journal, reusable root-wide views. Markdown stores exact source in `config.markdown`;
its deferred body offers Edit, Source/Preview and explicit Save/Cancel. Unchanged Save and
Cancel write nothing, refusal keeps the draft, and live updates retain it with a replacement
notice. Unreadable config cannot be overwritten here and shows only the guidance note. *Amended in Slice
64:* every write refuses a Markdown config other than `{}` or exactly `{ markdown }`, so only a hand
edit, or history replaying state recorded before it, can store one. *Amended in Slice 63:* Rich Text is retired — converted to
Markdown at schema version 6, refused on create through every surface, and refused on load
([decision](docs/decisions/2026-10-schema-version-6-markdown-conversion.md)). *Amended in Slice 66:*
Sub-Projects is retired too, with workstream creation under the project as its replacement.
The retired-type record supplies each type's replacement guidance, while unreadable local files
are reset or reseeded. Schema version stays 6
([decision](docs/decisions/2026-10-retiring-the-sub-projects-section.md)). The type stays an open
string; retired types are the narrow exception. *Amended in Slice 79:* Cancel and navigation keep
a changed draft for the app session (never across a reload, reseed or persona switch); the next Edit
offers it back with "Your unsaved draft is back." and Discard draft, keeping the source it started
from so the replacement notice still shows. Preview is captioned "Unsaved preview"
([decision](docs/decisions/2026-10-markdown-source-and-rendering.md)). *Amended in Slice 81.1:* opening the editor brings
the whole editor, its Save included, into view by the least scroll, and moves nothing when it is already in view
([decision](docs/decisions/2026-10-markdown-source-and-rendering.md)). *Amended in Slice 102:*
Markdown automatically saves after one second of idle input (not during composition); guarded
config writes pause on external changes and preserve the draft, rather than silently replacing
another writer's source. The editor remains open during autosave, with explicit Unsaved, Saving,
Saved or failure status; explicit Save commits immediately and closes, guarded against further
unseen changes. Typing may continue during autosave, with newer text saved only after the prior
snapshot is acknowledged. Close keeps only unsaved text for this app session and leaves already
saved edits in history. Navigation/collapse keep unsent drafts as before; unsaved text still
does not survive a browser reload, and the editor must show Saved before reload can guarantee
persistence. See [decision](docs/decisions/2026-10-markdown-source-and-rendering.md).

| Page | Sections |
|---|---|
| Home (root) | all registered types, plus shortcut placements (§27) |
| Work canvas (subproject) | all registered types, plus shortcut placements (§27, *Slice 65*) |
| Reflections | its own reflections container, and the journal feed |
| Todos | none — derived (§34) |
| Archive | none — derived (§31) |

"All registered types" means exactly that, including types registered after this is written; a
page kind declares a capability, and it is not a hand-maintained list of section names. A
container the page does not accept — a Task List on the Reflections page — is refused by the
domain, not merely hidden by the UI.

*Landed across Slices 25.1, 25.2, 25.4, 25.6 and 25.7. The coarse answer — does this page hold sections at all —
is `pageAcceptsSections`; the narrow one is `pageAcceptsSectionType`, which reads Reflections'
capability out of `SECTION_OWNERSHIP` (derived from `SECTION_CAPABILITIES` since Slice 29) rather than naming section types, so a type registered
later needs no entry. `SectionService` refuses on the way in and `validateDocumentIntegrity`
refuses at load, because a hand-edited `data.json` (§14) must fail then rather than at whichever
request first renders it. Slice 25.4 adds the Home-only shortcut placement beside the registered
types; Slice 65 extends it to a workstream's Work canvas. Slice 25.5 registers the Todos renderer — a derived list that holds no sections, so nothing
about this table changes for it. Slice 25.6 adds the Archive renderer and Slice 25.7 adds the
Reflections renderer; both remain derived/page-owned surfaces as shown above.*

---

# 31. Project Section Frame

**Slice 101.** Project details, More, the root recovery control and removal toasts open a single modal Archive for the whole root, including from a child canvas. Closing it keeps the underlying page and any details draft.

Every section renders inside the same frame.

Frame provides:

```text
drag handle

title with inline naming

collapse

configuration, when the type provides an inspector

horizontal resize handles

remove
```

The content component handles only its feature.

*Landed in Slice 27, amended in Slice 76.* A plain level-2 heading names the section and its
region, with the type icon at the content's left edge. A separate Rename tool opens the current
name, prefilled and selected. A primary mouse or pen title click also opens rename; a touch tap
or click without a preceding pointerdown does not. Resize handles snap the section or
shortcut placement to 4, 6, 8 or 12 columns. The frame has no Size dropdown or Duplicate
button; settings remain available through a compact icon only when the registered type declares
an inspector. Enter or blur saves the name; Escape restores the previous value, and clearing it
restores the type's default. Clicking the title does not drag or collapse the frame. A failed
rename keeps the entered text available to correct or retry. Unchanged saves, including an
untitled section's exact derived default, write nothing. Enter or Escape returns focus to
Rename; blur leaves focus where it went. The tool remains present while editing
([why](docs/decisions/2026-09-canvas-chrome-is-revealed-not-moded.md)).

*Amended in Slice 85.5 (2026-12-14).* The resize handle is on the end edge only; the start-edge handle is gone (dragging
it moved the end edge). It is a slider ("Width of Notes", "Half" or "6 of 12 columns") described by "Arrow keys
change the width. Enter or leaving saves, Escape cancels."; that sentence shows as a tooltip on keyboard focus, which
stays while hovered and which Escape hides (after Escape has cancelled a pending width). The frame's tools gain
**Width** after Move, opening the four widths as a menu; on touch the Section menu holds it as a submenu after Move
down ([decision](docs/decisions/2026-09-canvas-chrome-is-revealed-not-moded.md)).
In grid, the grip's keyboard focus shows "Up and Down move in reading order.", which is also its description: Up and
Down move one place in the order, which the grid reads left to right, row by row (Slice 85.5, step 6a). The hint ends at the
toolbar's end, inside the card, and hides while a move animates; in flow the grip is described by "Up and Down move it
one place." with no visible hint. The keyboard resize tooltip closes on the first width step (the badge and guide show
the draft), and the Section menu's Width item shows a chevron for its submenu (Slice 85.5, design review round 3).
*Amended in Slice 85.5 (2026-12-15), after Gate 2.* Where the canvas always shows flow (at or below 48rem, or a touch
device held upright; §27), the frame has no Width tool or Width item and no resize handle, and its Move up and Move down
move one place in the reading order.

**Remove preserves what the person can lose and deletes only an unreferenced disposable.**
One remove gesture archives every live task or reflection still owned by the container with the
section; removal has no policy or destination input. Tasks can still move through their own
ordinary update. Independently archived rows are not changed by removal, so their own Archive
markers and restore steps remain intact. The domain then retains the section when
recoverable or uncertain content remains, or when any canonical task, reflection or Home
shortcut still references it. Otherwise it deletes the section: known disposable views,
empty containers and whitespace-only Markdown do not need permanent tombstones. Archived
rows and shortcut source ids count in the reference audit. Existing tombstones are not purged
by this operation. No row or shortcut is silently deleted.

Creation, movement and settings edits are also explicit writes. The contextual create action
returns a `section.add` receipt after the combined placement is committed. Drag and keyboard
movement returns one `section.move` receipt only after the final placement is committed. Inline
title, inspector configuration, collapse and supported width writes return a `section.update`
receipt containing only the normalized fields that changed. Header Undo and Redo cover every
recorded family (§26); since Slice 74 a removal toast also offers its exact receipt's Undo,
Open archive when listed, Retry remove for an uncertain response or read-only Retry refresh
([why](docs/decisions/2026-10-feedback-is-one-toast-with-undo.md)).

## Where archived work is found

Archived work does not appear on ordinary pages, views or read models. Root **Archive** is a
current recovery projection across its tree: it lists only archived items that can be restored
now, with the highest ready owner first. An archived subproject suppresses its descendants; an
archived section suppresses its owned rows; an archived task suppresses its archived subtasks.
The underlying records and independent archive markers remain intact. Restoring an owner can
reveal independently archived children as the next steps. A container holding only independently
archived rows stays listed when that container itself is archived, because it must be restored
before its rows. The projection keeps origin, cause, cascade and separate-restore information on
each listed item, independently of the legacy Archive page record.

Live content merely hidden by an archived project and archived descendants whose current
structure blocks their own Restore do not appear as rows. Archived roots are recovered from
workspace **Settings → Archived projects**, not from their own root Archive. That Settings list
also includes archived subprojects whose ancestors are live. Project reactivation requires an
explicit non-archived status for the project restored; the prototype does not guess a prior status,
though workstreams archived with it return to the status they recorded (below). *Slice 79:* the status
is explicit because it is shown: Archive and Settings preselect **Active**, visibly, in one shared
restore choice, and the person can change it before Restore (§23). *Slice 79:* an archived root
is also restored in place from the archived banner over each of its pages. Since Slice 101, its
root Archive dialog explains that the person must close the dialog and restore the root from that
banner or Settings, since the banner is inert while the modal is open ([decision](docs/decisions/2026-09-root-archive-recovery-guidance.md)).

**A project archive takes down only what the caller named** (*Slice 80*, reversing Slice 25.0's
no-cascade rule; [decision](docs/decisions/2026-11-cascading-project-archive.md)). An implicit cascade
would archive work the caller never named, so a project with live workstreams refuses unless the
caller names its **whole live subtree**, at any depth and with a Completed workstream counted as
live, compared as an exact set. A refusal lists each one's name and id. The walk stops at an archived
node: work archived separately is not named and keeps its state, along with anything beneath it. Each
workstream that comes down records its owner and what it was, and every restore of the owner, from any
entry point, returns exactly those to their recorded status and completion time; the status the
restore names is the owner's alone. The banner, the Archive row and the Settings row say what comes
back before the restore, and Archive's and Settings' toasts count it after. A workstream that came down cannot change status or move until
its owner returns. It is one action in the owner's history and one Activity line on the owner. A
whole-tree Archive dialog makes archived work *findable*; it does not make archiving *contagious*.

*Amended 2026-12-04, Slice 81.1.* An Archive item reads in one column at every width: its name across the row,
then its facts, then its restore control at the row's start, so no control squeezes the name and the order on
screen is the order of focus ([decision](docs/decisions/2026-12-widget-rows-put-the-title-above-the-meta.md)).

*Amended in Slice 101.* The Archive list adds no gutter of its own inside the native dialog;
the dialog supplies its surrounding spacing.

*Slice 101, replacing Slice 74's page route.* Archive is always accessible for a root, whether its
legacy page record is missing, disabled or enabled. **Open archive** in More and recovery toasts
opens the same native Project archive dialog as project details and the root facts control. It keeps
the current page and history unchanged; no write is made to open it. The legacy root Archive URL
replaces itself with Home and opens the dialog once after the correct project loads. A workstream's
page URL still redirects to its canvas with explanatory guidance. Closing the dialog leaves the
underlying canvas and restores focus to its opener or header More fallback. Navigation from the
dialog closes it, even when a link targets the already-current URL.

*Landed in Slice 27, amended in Slice 101.* Navigation has no Open archive button; the project's
header and recovery toasts open the same dialog from root and nested work routes.

*Landed in Slice 29, amended in Slice 43: Archive lists **recoverable content**, not every section tombstone.* A
removed or hidden section is listed only when something in it remains to recover: a Task List
or Reflections container with any rows still assigned to it (archived rows included), Markdown
whose only config is its declared string prose key that trims to something (an empty config holds nothing), or a type or config the domain cannot read as
empty (listed conservatively as unknown content). Removed Progress, Timeline and Recent Activity
views — and a container with no remaining rows, or blank prose — are deleted
when no canonical row or shortcut references them. Historical tombstones remain unlisted;
shortcut-backed disposable sections keep an internal tombstone, leaving the shortcut's source
unavailable placeholder intact. Only currently restorable archived sub-projects, tasks and
reflections are listed. Each section entry carries the domain's recovery metadata: the total
rows still in the container, apart from the exact count that restores with it and the number of
row restores still needed afterwards (a subtask archived with its parent comes back with it). A container
holding only independently archived rows stays listed on purpose — it is the first step of their
recovery: restore the section, then restore those rows individually. Removal changes only live
rows, marking each with its owner's section id so Undo, Redo and Archive Restore recover the exact
cascade. A live container beneath an archived project is omitted until that project returns.
Restore itself is unchanged: it appends
to the page's current combined order, revives exactly its cascade, and a retry changes nothing
([why](docs/decisions/2026-09-content-oriented-archive-policy.md)).

*Landed in Slice 30, extended in Slice 31 and amended in Slices 35–36: **Undo and Redo** are distinct
from Archive Restore.* Every supported section, task and reflection write records one typed action
into the actor's **operation history** for the owning project, in the same unit of work, and returns
a receipt with its final entity. Undo puts a removed section back on its page
**between the neighbours it left** — after the surviving previous section or shortcut, else before
the next, else at its old index — with exactly the rows the removal archived, keeping later edits
such as a renamed task. New removals cascade live owned rows; a stored version-1 reassign action
still restores the rows it moved. Redo re-removes exactly what the removal removed, replaying its
recorded state. The history is **bidirectional and per exact actor**: a person or agent connection
steps only its own stack, only the next action in either direction, for 24 hours per action and 50
actions per history. A transition requires the stored action family's one write grant —
`projects.write` for a section, a shortcut placement, an optional page or an existing
project's own write, `tasks.write` for a
task, `reflections.write` for a reflection; a new write discards what was waiting to be redone. A
transition refuses rather than overwrite a later change (a moved row, a new subtask under a moved
task, a new row in a section being re-removed), while the project or an ancestor is archived, or
after the action expired. An action that can never succeed again — the section restored from Archive
by **someone else**, or removed again since — is **retired** so the actions beneath it stay
reachable. Archive Restore remains the durable path for sections: no receipt is needed to invoke
it, it never expires, and it appends. *Since Slice 37* a Restore that changes something also
records an action of its own, so the same actor can take the Restore back before undoing the
removal beneath it; a repeat on a live section still writes nothing and carries no receipt. Task
and reflection Restore are ordinary row writes and therefore record new history actions
([scope](docs/decisions/2026-09-operation-history-scope.md),
[retention](docs/decisions/2026-09-operation-history-retention.md),
[retired actions](docs/decisions/2026-09-operation-history-retired-actions.md),
[removal footprint](docs/decisions/2026-09-section-removal-undo-records.md)).

*Since Slice 56,* the root's Todos and Archive projections link descendant-owned rows to
their owner's header (§26). The route only discovers that actor's current summary for that
project; it does not merge project cursors or reveal another actor's steps.

*Landed in Slice 37.* Undoing a recorded Restore is **not** the removal: it re-archives the section
at the marker, generation and stored position the Restore found, and takes back down exactly the
rows that Restore revived. It never runs removal policy, never deletes the section, never advances
`archiveGeneration`, and never touches a row that was archived independently beforehand. It refuses
rather than hide a live row added since, and Redo refuses rather than absorb a row now marked as
having come down with the section. The first ordinary Restore appends; a Redo returns the section to
the placement that Restore committed. An action whose section has moved on to a later generation is
retired, because nothing can bring that generation back
([why](docs/decisions/2026-09-section-restore-and-shortcut-history.md)).

*Landed in Slice 38.* §26's optional-page toggle joins the same history as a fifth operation family.
The enable that created a page is a creation, so its inverse removes that page after proving the
record is unchanged and that no canonical section — archived ones included — and no shortcut
placement names it; a dependency refuses the whole transition and asks for the reference to be
removed, never for it to be archived, because an archived section still names its page. Every later
toggle reverses one boolean and touches nothing else, so a disabled page's content is as safe under
Undo as it is under the ordinary disable. No page conflict is permanent: an occupied id, a changed
record or a live dependency all stay repairable. The ordinary toggle keeps this section's archive
exemption; the transition does not
([why](docs/decisions/2026-09-optional-page-operation-history.md)).

*Landed in Slice 39.* An existing project's update, archive and reactivation join the same history as
a sixth operation family. A history step moves exactly its recorded group (*Slice 80*) and never
sweeps in new work: redoing an archive, or undoing a reactivation, refuses while any live workstream
is not recorded, and undoing an archive or redoing a reactivation refuses if the group has changed. The freeze
keeps one narrow exception, for the project's **own** status only: an archive's Undo, a
reactivation's Redo and an edit made while the project was already archived may run while that same
project is archived, because the ordinary write allowed them and refusing would wedge the stack on
the very project it is about. An archived **ancestor** still blocks every step, and no other family
gets the exception. The history summary keeps naming the archived project as its project-level
blocker; *since Slice 41* each summary entry also carries its own `blockedBy`, computed by the same
check a transition runs, so a control knows which single step is still eligible. Durable restoration
is unchanged: it takes an explicit status and needs no receipt
([why](docs/decisions/2026-09-project-update-operation-history.md)).

*Amended in Slice 48.* A task step's Undo and Redo — edit, completion, reopen, move or reparent —
refuse with `history_conflict` while the row's current section, or the section the step would put it
in, is archived, whether the row itself is live or archived. The refusal names each section once,
writes nothing and retires nothing, and the same step works again once the section is restored.
An ordinary reparent also refuses when a subtask would follow its parent into an archived section,
even when both tasks are archived. A history direction that enters `done` refuses an archived task;
section-cascaded rows report the section as the single repair, while an independently archived row
reports the task and, when needed, the section. Leaving `done` remains allowed on an archived task
in a live section ([why](docs/decisions/2026-09-archived-task-completion-history.md)).

*Amended in Slice 74.* Header **Undo** and **Redo** remain driven by the displayed project's
server summary (§26). Every write reports its receipt to that store. A removal toast confirms
listed and unlisted removals, offers receipt Undo, and includes Open archive only when listed.
A writer that shows no toast of its own receives cross-owner feedback with Undo and Open owner;
the owner's current next step and revision are checked on press. A toast transition returns its
result in place and never opens a second shell toast
([why](docs/decisions/2026-10-feedback-is-one-toast-with-undo.md)).
The server action remains independently scoped to the exact actor for 24 hours. If a removal
response is lost, repeating it remains a refusal; while that removal is still the actor's applied,
unexpired action, the exact actor receives its receipt in HTTP `details` or MCP error text, without a
second write or event. The browser also offers an explicit retry of the original removal after a
live refresh removes its frame. A deleted disposable section's `{ section, operation }` response uses an archived-shaped
snapshot for compatibility and does not claim the section remains stored. Archive is available
as a recovery destination for retained content; it does not promise to recreate a deleted view
([decision](docs/decisions/2026-09-disposable-removal-and-immediate-undo.md)).

*Landed in Slice 25.6: the per-canvas Archived region was replaced by the root-wide Archive
page, delegating every restore to the existing canonical domain operation. Slice 44 limits its
rows to currently restorable archived items; blocked cascade members and effectively hidden live
work wait behind their owner. Disabling the page does not block Settings recovery.*

*Since Slice 79,* an archived root's Todos and Reflections reads still answer no rows, but they
carry `hiddenItemCount`: how many rows a restore would bring back, never which. Work archived in
its own right, which a restore leaves archived, is not counted. A live root's answer has no such
field. The pages say "Restore to view N hidden todos." (or reflections) when the count is above
zero and keep their ordinary empty sentence when it is zero; the count reveals no more than the
archived project's own page already renders
([why](docs/decisions/2026-11-archived-pages-are-read-only.md)).

*The same slice made the rest of this section's visibility promise real, and the two halves of
it are not the same rule. **Archived owners** are excluded by the `status` filter each aggregate
read already had — the dashboard, workspace search and upcoming work — and by the unscoped task
list, which had none. **Live work beneath an archived ancestor** is excluded by all of those and
by the project list too, which still returns a project that is itself archived so that
`status: ['archived']` keeps working. Archived descendants are reached through root Archive
and workspace Settings recovery (Slices 44 and 47). A read that names a project or a section always answers, because an
archived project's own page keeps rendering.*

*Writes beneath an archived ancestor are refused naming the ancestor, and the two operations
that could produce that state — reparenting under an archived project, and reactivating beneath
one — are refused too, so the rule cannot strand the work it has just hidden
([why](docs/decisions/2026-09-reactivating-under-an-archived-ancestor.md)).*

*Note, 2026-12-02 (Slice 82.3): since Slice 80's group archive no write produces live work beneath
an archived ancestor, and a document that still holds it is repaired when it is loaded: each such
workstream is archived with its nearest archived, unmarked ancestor, marked to come back as it was
when that ancestor is restored. The exclusions and refusals above still guard every write
([why](docs/decisions/2026-12-invalid-states-are-repaired-on-load.md)).*

*Note, 2026-12-03 (Slice 82.4): the state is now an integrity failure at commit as well, so work
beneath an archived ancestor is always archived itself. The exclusions above are each read's own
`status` filter, a write to such work is refused naming its owner (or itself, when archived on its
own), and the create, reparent and reactivation refusals check the parent alone.*

*Slice 25.4 applies the same visibility distinction to Home shortcuts: an archived source
section is unavailable in place, and live content whose project or ancestor is archived is
hidden in place, even though a direct read naming that section can still answer. Reactivating
the source owner or restoring the source section revives the reference.*

*The 25.8 integrated browser/MCP journey exercised direct task and section recovery from the root
Archive page, then reactivated an archived intermediate subproject with an explicitly chosen status.
Its live descendant returned after reload, while independently archived rows stayed archived. The
manager and **Open archive** path kept recovery reachable from nested navigation.*

Example:

```text
ProjectSectionFrame
        │
        └── TaskListSection
```


*Slice 82.2 (2026-12-01).* Markdown's Preview says "Unsaved preview" only while the draft differs from the saved source (C82-CL-03). A selected Task List row draws the selected edge, apart from focus, and forced colours keep selected, pressed, overdue and high-priority states. *(Since Slice 85.1 R7, 2026-12-09, high priority draws no edge of its own; overdue keeps it.)*

---

*Landed in Slice 42.* The creating actor's first history action is `project.add`. Undo preflights the
captured project, its canonical page, and every reference before recording `project.creation_undone`
and removing only that project and page. Later content and children, changed project or page fields,
references, and any other actor's project history refuse creation Undo without a partial change.
The last case retires the action without Activity or a live frame. Redo restores the same project
and canonical page ids under the current hierarchy rules. Nothing is cascaded or retained as a
tombstone; section content is preserved by refusing while any remains
([decision](docs/decisions/2026-09-project-creation-history.md)).

# 32. Section Editing

Canvas organization uses contextual controls rather than a separate layout-editing mode.
Sections and shortcut placements share the page's ordered layout. Their drag handles,
collapse controls, rename affordance, resize handles and removal controls are reserved in the
frame and visible at low emphasis at rest, rising to full on hover or keyboard focus on pointer
and touch alike. Canvas Remove ink is muted until its hover, focus or press. The header toolbar
has one Tab stop: Left/Right wrap, Home/End jump, and any focus entry updates its active tool.
*Note, 2026-12-09 (Slice 85.1, R8 and RX):* on touch the toolbar, its drag handle included, is one labelled
Section button whose menu names every tool in words (Move up and Move down replace dragging), and a tool's icon
at rest meets 3:1 on a fine pointer ([decision](docs/decisions/2026-10-section-chrome-is-quiet-at-rest.md)).
The Move grip uses Up/Down in Flow and Grid. Revealing controls does not shift content, and
insertion overlays and the sibling add action are hidden and inert while a drag is in progress.

The canvas provides insertion points before placements and a labelled add action at the end; Grid also exposes
insertion targets in available gaps, but only when a supported width fits. A gap is an
opportunity in the existing ordered layout, not a reserved cell. Selecting one opens the
creation dialog at that location. The dialog provides section types permitted on the current
page, a name field, Create and Cancel; a blank name uses the type's default. Cancel or Escape
creates nothing, and a pending submission cannot create duplicates. A failed write preserves
the entered values and displays an error. A canonical canvas — a root's Home or a workstream's
Work canvas — additionally offers the eligible-source picker for **Add shortcut**; a root's optional
pages do not (*amended in Slice 65*, which reversed "subproject work canvases do not"). A shortcut's source remains
read-only and is edited through **Open source** (§27). Its source line explicitly says Read-only;
its toolbar contains Collapse, Move and unlink Remove, with no Rename.

*Slice 82.3 (2026-12-02), correcting line 2257.* The picker opens from the dialog's **Shortcut** choice (§27).

*Slice 76.* Insertion marks are small pluses at rest, with the line and full-size plus shown
on the target's hover or focus. The button covers the entire painted plus in both states.

Widths snap to the supported 4, 6, 8 or 12 column spans in Flow and Grid. Dragging previews the
new arrangement and releasing saves it; Escape cancels. Order remains stable through resize, and
placements reflow without overlap or canvas overflow. Keyboard users can move a placement and
preview resize steps, commit a resize with Enter or blur, and cancel with Escape. Resize saves
are optimistic: a failure restores only the previous column span, preserving unrelated placement
changes. On narrow screens that render placements full-width, resize handles are hidden while
the saved desktop spans remain unchanged.

*Slice 76.* The end resize handle is visible at rest, reaching half `--space-4` outward into
the gap and one `--space-4` inward over padding. Start keeps its original straddle and appears
on item hover/focus, including on coarse-pointer tablets. Narrow layouts hide grid gap marks too.

*Landed in Slice 27.* The separate Edit Layout Mode and its toggle are removed. Canvas controls
are available in place, and accessible keyboard and touch interactions cover the same movement,
resize, creation and removal operations. Rename and dialog callbacks return write results so the
visible control can preserve input and report an error rather than losing a failed action
([why](docs/decisions/2026-09-canvas-chrome-is-revealed-not-moded.md)).

The **Archive** dialog is *not* canvas chrome and stays reachable: it is recovery. Archive Restore
remains the durable recovery path for retained content; the removal's Undo is also available,
from the project header and the acting removal toast (§26, *since Slice 74*). *Since Slice 37* a section Restore is itself one of
the actor's actions, reversible from the same history — durability and reversibility are not in
tension, because Restore still needs no receipt to invoke and still survives every expiry. The canvas's **Open Archive** action lets a
person check saved content without promising that a deleted disposable view will appear there.
Gating recovery behind Edit Layout Mode would hide it exactly when someone needs it — right
after a removal they did not mean. The per-row **Delete** action in §34 is likewise a row
affordance that uses the reversible archive operation, rather than a layout one. The same reasoning carries to the project controls that
open the page even when its tab is disabled.

Shortcut placements (§27) are layout. Adding and removing one uses the same contextual
insertion and removal controls as sections; the source content a placement renders remains
read-only.

*Landed in Slice 25.4: **Add shortcut** and **Remove shortcut** operate on a placement, while
collapse, span and the combined CDK order belong to that placement. The embedded source stays
read-only; removing the placement does not archive its source.*

*Landed in Slice 27.* Root Home's contextual creation dialog adds eligible shortcuts at the
selected position; the shortcut frame exposes remove in place. Neither action is gated by an
editing mode, and subproject work canvases do not offer shortcut creation. *Reversed in Slice 65:*
a workstream's Work canvas offers the same dialog, picker and frame ([why](docs/decisions/2026-10-work-canvas-shortcut-destinations.md)).

Angular CDK should be used for reorderable drag/drop interactions rather than implementing pointer sorting from scratch.

---

# 33. Task Model — Prototype

Start flexible.

```ts
interface Task {
  id: TaskId;
  projectId: ProjectId;

  parentTaskId?: TaskId;

  title: string;
  description?: string;

  status: TaskStatus;
  priority: TaskPriority;

  startAt?: string;
  dueAt?: string;
  completedAt?: string;

  createdAt: string;
  updatedAt: string;
}
```

Initial statuses:

```text
todo
in_progress
blocked
done
cancelled
```

One of the prototype's explicit goals is determining whether all five are useful.

---

# 34. Task Interactions

**Slice 89.** A Todos section spans the project tree. A base page contributes tasks but becomes a work item only after promotion.

Support:

```text
quick create

inline completion

title editing in the detail drawer

detail drawer

drag ordering

move project

priority

start date

due date

subtasks

archive

restore
```

Archiving a task takes its subtasks with it, and restoring it brings back exactly those — a
subtask archived on its own beforehand stays archived. A subtask cannot be restored on its own
while its parent or its section is archived; restore the one that took it down instead.
Archived rows are reached through §31's Archive page.

The task-row action is labelled **Delete** in Task Lists and Todos. It uses this same reversible
archive operation, including for finished tasks; there is no hard-delete task action.
*Corrected 2026-12-04 (Slice 84, R6.1):* the action is labelled **Remove task**, as a section's is,
and its toast says `Removed “{title}”.`; the activity feed, a failed removal ("Couldn’t remove “X”.") and
the header's Undo and Redo ("Undone: Removed “X”.") say Remove too. The operation, its stored
action (`task.archived`), its stored history label (`Archived "X"`) and Archive recovery are unchanged
([decision](docs/decisions/2026-09-one-step-section-removal-and-task-delete.md)).
After commit, both surfaces announce the archived task and existing recovery routes outside
the row list, including when its last row disappears. An optimistic Todos removal does not
announce success before commit; a refused write restores the row and leaves the failure
visible. New attempts and navigation clear stale success.

Detailed task editing uses a non-modal side lift on desktop, with workspace width reserved.
Below 48rem it uses a viewport-filling modal sheet. Both escape section containment through the
browser top layer; the desktop lift stays fixed below the top bar. Crossing the breakpoint
closes details and clears selection. A shell-scoped coordinator permits one selected list, and
the shared lift stack closes details when another lift opens
([decision](docs/decisions/2026-10-lifts-use-the-top-layer.md)).

*Amended 2026-10-01, Slice 61:* Clicking a Task List row background or its title selects the task
and opens details; the title button supports Enter and Space. Since Slice 73, opening focuses
the drawer heading and the next Tab reaches Title. Selection is idempotent and the
separate Details button is removed. A mouse/pen drag or a background text-selection gesture does
not select. Checkbox and Delete retain their own intents. A done task's checkbox reopens it to
`todo`, and the domain clears `completedAt`; completion time is never invented in the browser.
Title editing lives in the drawer, where a blank draft is refused and Escape discards a dirty draft
before it closes the drawer. Close and closing Escape return focus to the selected row title,
or quick-add if the row vanished, while preserving focus moved outside. Quick-add preserves any
existing selection and keeps keyboard focus in the add field; it never opens details.

*Amended 2026-10-20, Slice 75:* Quick-add paints an "Adding…" row (`aria-busy`) synchronously,
clears the field and keeps focus there, and refuses a second submit while one is pending, keeping
its draft. The add button reads "Adding…" with `aria-disabled`. No toast confirms a create: the
real row replaces the pending one, a polite region says "Added “X”.", and on a long list the
row scrolls into view under the add form, which is sticky while its list is on screen. A failed
add owes one read (§63). If the task is absent, its title returns to an empty field with "Couldn’t
add “X”. Try again." and the reason beside the form; if the read fails too, it says the add could
not be confirmed. An empty title is refused beside the field with "Enter a task title.". Complete,
reopen and Delete failures are said on their row, linked from the control; the section banner
is for load and drag-receive failures. On Todos, complete and reopen failures sit on the row and
Delete failures stay page-level. The drawer says "Changes save automatically." and shows Saving…,
Saved or "Not saved. Try again." beside each field ([why](docs/decisions/2026-10-feedback-stays-on-the-object.md)).

*Amended 2026-10-30, Slice 78:* the sentences keep their place, and the reason a failed add, row write or field save carried beside them moves under a collapsed Details. A section's task-list read failure replaces its empty line with "Couldn’t load this task list." and Try again; a successful write after a failed read re-reads the whole list ([decision](docs/decisions/2026-10-failures-speak-product-words.md), [why](docs/decisions/2026-10-feedback-stays-on-the-object.md)).

*Amended 2026-11-30, Slice 82.1:* a typed Due date saves once. A picker choice still saves at once; a date typed part by part saves when the person leaves the field, presses Enter, or the drawer closes or changes task, so one gesture is one write and one Undo step (§26, §31, §63). A partial entry or a year outside 1000–9999 is not sent: the field says "Enter a full date, such as 2026-09-04." until the next keystroke, and Escape restores the saved date and keeps the drawer open ([decision](docs/decisions/2026-11-a-typed-date-saves-once.md)).

*Amended 2026-12-10, Slice 85.2 R19 and R22 (§34).* The drawer's Status and Description are fields, in that order
under the title, with the field-save rule above. Status is a select of To do, In progress, Blocked and Done (a
cancelled task shows Cancelled, disabled); Done through it is a completion, one Undo step, as the checkbox's, and the
row is busy while it saves. Overdue sits beside Status. The description commits on blur once, says "Add a
description" when empty, and Escape on a dirty one restores it; a failed save keeps what was typed, and a close or a
task switch that does not blur it still saves it. Due date is a text field that reads "18 Sep 2026" and reads a typed
date day first ("18 Sep 2026", "18 9 2026", "18/9/2026"), with a "Choose due date" button for the calendar; typing
commits on blur, Enter or Tab, and the partial-entry sentence reads "Enter a full date, such as 4 Sep 2026."
([decision](docs/decisions/2026-12-dates-read-one-way.md)).

## The Todos page

A root's optional **Todos** page answers one question: *what is coming up, across everything
under this project?* It is a derived chronological projection, not another owner of rows.

It contains the root's own tasks plus every descendant subproject and every descendant task.
Subprojects appear because a unit of work with a due date is a thing to do, and a list that
omitted them would be lying about the week.

```text
sort   due date ascending
then   undated last
then   deterministic tie-break by kind, then ID
```

A subproject's date-only due date and a task's due date compare under the existing calendar
convention (§45, `docs/decisions/2026-08-task-date-only-due-time.md`), which timezone tests
pin rather than assume.

Rows show their completion state and **stay on the list once finished** — completed *and*
cancelled, since a task that was dropped is part of the week's record too, and a chronology
that erases what happened is a worse record than one that shows it. Archived entities, and
anything beneath an archived ancestor, are excluded. Every row carries an origin breadcrumb
and links to its canonical owner. Work items display status without a Complete button. A task
completed here is the same canonical task as on its own page. A task row also offers **Delete**, including when finished; this archives
the canonical task and removes it from the projection until it is restored.
For a descendant-owned task or unit of work, a separate named link opens that owner's
existing header history (§26); it does not change the canonical row link. Since Slice 74 a
committed Delete opens a toast with its own receipt Undo and Open archive.

There is no drag ordering on Todos. The order is the chronology.

*Landed in Slice 25.5.* `ProjectTodosService.derive` is the one query behind the page,
`GET /api/projects/:id/todos` and `get_project_todos`; it returns the canonical `Task` and
`Subproject` records rather than copies, and requires both `projects.read` and `tasks.read` (§54).
Two instants are compared as **text** — a fixed-width whole-second prefix plus right-padded
fractional digits — because §11's `IsoDateTimeSchema` admits omitted seconds and arbitrary
fractional precision that `Date.parse` would collapse; ties then use kind (a unit of work before a
task) and the ordinal id. Reading the chronology does not require the Todos tab to be switched on:
enabling a page is navigation state, not a content permission. *Amended 2026-10-01, Slice 61:*
task completion is reversible through a checkbox on Todos as well as the Task List. Done tasks
can be unchecked to reopen to `todo`; cancelled tasks have no toggle. Workstream completion
is changed from its own project page, not from Todos. Rows still link to their canonical canvas,
at the owning container for a task
([entry](docs/decisions/2026-09-todos-chronology-and-canonical-navigation.md)). *Amended
2026-11-04, Slice 79:* for an archived root the query answers `items: []` plus `hiddenItemCount`,
the number of rows it would list once the root is restored, counted by the same derivation over an
in-memory view in which the root is live (§31).

*The 25.8 showcase deliberately inserted a dated work/task tie, completed and cancelled rows, and
an undated work unit in scrambled order. The browser and MCP journeys observed the deterministic
chronology, retained finished states, and followed a nested row to its canonical work container;
the source rows remained singly owned.*


*Slice 82.2 (2026-12-01).* The drawer speaks "Saving &lt;field&gt;…" and "Not saved yet" for a typed date before its commit point. A row's failed write keeps its own Try again, which repeats that write. A cancelled task is finished in a Task List as in Todos, and both keep a "Complete &lt;title&gt;" checkbox. A list whose read failed but holds new rows says "Your new tasks are saved. The rest of this list didn’t load."

---

*Slice 77 (§34).* Task List, Todos and dashboard rows share one object-row anatomy, with
independent checkbox, title, metadata, context and tools. Todos retains its own write behavior;
its title opens the owner while a Task List title selects. Sorting within a Task List is disabled
and the drag hint explains cross-list movement; reordering remains Slice 20.

*Slice 79 (§34).* A Task List's frame header says how many tasks it holds, "12 tasks", open and
done, as muted text after the name, on canonical and shortcut frames alike. It says nothing while
loading, after a failed read, at zero or while collapsed; the list's own sentence speaks there. A
long name truncates before the header wraps. The drag hint covers the quick-add row while a drag
lasts, instead of taking a line above the list, so the rows do not move
([decision](docs/decisions/2026-11-task-list-shows-its-count.md)).

*Amended 2026-11-30, Slice 82.1 (§34).* A Todos, Timeline, shortcut or dashboard title that opens the owner now lands on the task's own row in the owner Task List: the row is marked "Linked" and its title focused, and the mark clears on the next click, Tab out of the row or selection. The drawer does not open. A failed read focuses the heading, and the row is marked when a retry or live refresh finds it; if the person has scrolled or moved focus meanwhile, nothing moves ([decision](docs/decisions/2026-10-rows-open-their-canonical-owner.md)).

*Amended 2026-12-10, Slice 85.2 C2 (§34).* The mark reads "Opened from link" (its hidden prefix "Opened from
link:"), not "Linked"; it clears as before ([decision](docs/decisions/2026-10-rows-open-their-canonical-owner.md)).

# 35. Milestones

Milestones remain distinct from tasks initially.

Properties:

```text
title
description
targetDate
status
```

Prototype question:

> Does a milestone actually need its own model, or should it eventually become a special task?

Do not answer this prematurely.

---

# 36. Reflections

Reflections should feel closer to a lightweight project journal than a task.

Support:

```text
write reflection

timestamp

optional title

edit

view chronology
```

Prototype possible prompts:

```text
What changed?

What went well?

What's blocked?

What should happen next?
```

Prompting should remain optional.

## Reflecting on completed work

A reflection may optionally name what it is *about*:

```text
subject?: { kind: 'task' | 'subproject'; id }
```

When it is assigned, the subject must exist as completed, visible work in the same root tree. It
is **separate from ownership**: the reflection still belongs to the reflections container it was
written into, and attaching a subject moves nothing. The stored link carries ids only; the
journal resolves current subject facts separately. If later reparenting takes the subject out of
the root tree, the historical link remains but its resolved view is omitted.

The completed-work composer requires a subject that is currently completed — the point is to
reflect on finished work while it is fresh. General journal entries with no subject remain
first-class and are not a legacy shape.

What happens afterwards matters more than what happens at creation. If the subject is later
reopened or archived, the reflection **survives**, keeps its association, and displays the
subject's current state. A journal that quietly discarded entries when their subject changed
status would be worthless as a record.

## The Reflections page

A root's optional **Reflections** page shows the journal: newest reflection first, aggregated
from Home, from the page's own container and from descendant work canvases — aggregated, not
moved. Alongside it sits a picker of completed work to reflect on. The page's composer names
the container it writes into rather than resolving one invisibly. The feed is read-only and links
back to each canonical owner; a canvas shows only a neutral linked marker, so it does not need a
whole-tree subject read.

*Landed in Slice 25.7. The page, root journal projection and completed-work picker are backed by
the same contracts and domain read rules over HTTP; the root journal is also available through
MCP.* *Amended 2026-11-04, Slice 79:* an archived root's journal answers no entries and
`hiddenItemCount`, how many a restore would bring back (§31); the completed-work picker still
answers no candidates.

*The 25.8 showcase combined general, task-linked and subproject-linked entries, then reopened one
subject. The root feed retained the entry and displayed the subject's current state, while the
page composer continued writing to its one canonical container. A real HTTP MCP write appeared in
the open browser surface, confirming the aggregate is a projection rather than a second owner.*

*Amended in Slice 36:* reflection history captures the subject before and after an edit. Undo/Redo
may restore a historical task or subproject subject that is now reopened or archived, but it still
refuses a missing or foreign-workspace subject. This preserves history without weakening eligibility
for a fresh assignment
([decision](docs/decisions/2026-09-reflection-subjects-and-the-journal-feed.md)).


*Slice 82.2 (2026-12-01).* On the Reflections page the Subject select is part of the "Write a reflection" form, above Add reflection, rather than a card of its own (C82-L1-005).

*Amended 2026-12-09, Slice 85.2 R13 and RCL (§36).* The journal's origin names an entry's page: "Reflections page",
"Home renovation · Reflections" on the root's first page (named by its project, never "Home", §23; corrected
2026-12-10 at step 11's review), or "Kitchen · Notes" on a workstream. An empty
Reflections section on a root's first page says "No reflections here yet." and links "3 more on the Reflections page"
when that page is on. The page reads "Reflections", "All of this project’s reflections, newest first.", "3
reflections" and "Write a reflection on this page", with no gutter of its own. With more than one Reflections
container the composer still names the one it writes into ("Writing into Launch notes"); with one, the heading does
([decision](docs/decisions/2026-09-reflection-subjects-and-the-journal-feed.md)).

---

# 37. Calendar

The calendar derives content from:

```text
task start dates

task due dates

milestones

project deadlines
```

Initial views:

```text
month

agenda
```

Week view is optional during prototyping.

Do not duplicate these records into separate calendar-event rows.

---

# 38. Timeline

Timeline derives from the same underlying entities.

Display:

```text
project range

sub-projects

tasks with ranges

milestones
```

Prototype focus:

- information density
- usefulness
- interactions

Not advanced scheduling.

---

*Slice 77 (§38).* Timeline uses shared columns. Task titles link to their owner section and
workstream titles to their project. Project and milestone rows are static. Selection and expanded
detail are removed; a reversed-range warning appears inline.

*Amended 2026-11-30, Slice 82.1 (§38).* Timeline's task titles land on the task's row, marked and focused, rather than on the section heading ([decision](docs/decisions/2026-10-rows-open-their-canonical-owner.md)).

*Amended 2026-12-04, Slice 84 (§38).* Each row's status is a word in its kind's set (a task "In progress", a
project or workstream "Active", a milestone "Upcoming"); a workstream's own Timeline calls it Workstream; dates read
"1 Sep → 5 Sep 2026" ([decision](docs/decisions/2026-12-dates-read-one-way.md)).

# 39. Progress

Prototype several formulas behind a feature setting.

### Count Based

```text
completed tasks / total tasks
```

### Weighted

Task estimates influence progress.

### Manual

User enters progress.

This is exactly the kind of decision the prototype should test rather than resolve in the initial specification.

*Amended in Slice 39:* the chosen formula and a manual value are an ordinary project write, so
changing them records one project action that Undo and Redo reverse exactly. A reversal that would
leave the manual formula without a value refuses rather than invent one
([why](docs/decisions/2026-09-project-update-operation-history.md)).

---

*Amended 2026-12-04, Slice 84 (§39).* The formula controls say what each measures: **Tasks done** (count),
**Estimate points** (weighted), a **Percentage** field with "%" and **Use percentage** (manual). The stored formula
values are unchanged.

*Amended 2026-12-09, Slice 85.2 R15 (§39).* At rest the Progress section shows the figure, its explanation and one
line, "Measured by tasks done · Change" ("Measured by estimate points", "Entered by hand"). **Change** discloses a
choice group of Tasks done, Estimate points and Percentage, the current one pressed with a check: the first two write
at once and close; Percentage shows its field, prefilled with the current figure, with its own Save. Escape closes
the choice onto Change ([decision](docs/decisions/2026-08-progress-formula-experiment.md)).

*Amended 2026-12-09, Slice 85.2 R14 (§39).* One project, one number: the header, the Progress section and Home's
Active Projects all quote the same arithmetic over the project's live tasks, so no screen measures a project by a
formula other than its own ([decision](docs/decisions/2026-08-progress-formula-experiment.md)).

# 40. Search

Prototype global search across:

```text
projects

tasks

milestones

reflections
```

Use simple in-memory matching.

No search infrastructure.

Potential prototype ranking:

```text
exact title

title contains

description/content contains
```

No vectors.

---

# 41. Command Palette

Add:

```text
Ctrl/Cmd + K
```

early.

The command palette can become an important product interaction.

Potential actions:

```text
Open project

Create task

Create project

Search

Go to calendar

Add reflection

Toggle project editing
```

This also provides useful insight into what operations deserve MCP tools.

---

# 42. AI Feature Architecture

Define:

```ts
interface AIProvider {
  generateDailyDigest(
    context: DailyDigestContext
  ): Promise<GeneratedContent>;

  generateProjectSummary(
    context: ProjectSummaryContext
  ): Promise<GeneratedContent>;
}
```

Prototype implementation:

```text
PrototypeAIProvider
```

Future:

```text
OpenAIProvider
```

---

# 43. Prototype AI

Do not require API keys.

Generate deterministic or fixture-based responses.

Example:

```text
You have 5 tasks scheduled today.

The Portfolio project has the closest deadline.

2 tasks became overdue yesterday.

You completed 6 tasks during the last seven days.
```

The content should *feel* AI generated even though it is locally composed.

This allows UI testing without:

- cost
- latency variability
- prompt engineering
- network dependency

*Amended 2026-12-16, Slice 88.* Still true with no agent connected. A real model's digest comes from the person's own agent through `write_daily_digest`, not from a key the host holds ([decision](docs/decisions/2026-12-agents-write-the-daily-digest.md)).

---

# 44. Optional Real AI Mode

Keep an optional developer-only adapter:

```text
RealAIProvider
```

behind an environment variable.

Example:

```text
PROTOTYPE_AI_PROVIDER=mock
```

or:

```text
PROTOTYPE_AI_PROVIDER=real
```

Real AI must never be required to run the prototype.

*Slice 78.* When the real provider fails, only the digest is lost: the dashboard answers with `dailyDigest: null` and logs the provider's reason on the host's console, never in an API or MCP response (§24; [decision](docs/decisions/2026-10-failures-speak-product-words.md)).

*Amended 2026-12-16, Slice 88.* The hosted workspace sets no key: an agent's written digest stands in for the real provider ([decision](docs/decisions/2026-12-agents-write-the-daily-digest.md)).

---

# 45. Time Abstraction

Do not directly call:

```ts
new Date()
```

throughout domain logic.

Define:

```ts
interface Clock {
  now(): Date;
}
```

Prototype:

```text
PrototypeClock
```

Allow the developer to simulate:

```text
Monday morning

Friday afternoon

end of month

deadline tomorrow
```

This makes dashboard and calendar testing dramatically easier.

*Amended 2026-12-10, Slice 85.2 R22 (§45).* Dates a person types read day first too: the drawer's Due date and
Project details' date are one text field that shows "18 Sep 2026" and reads "18 Sep 2026", "18 9 2026", "18/9/2026"
or "2026-09-18" whatever the browser's locale, with a calendar button. Only the dev panel's simulated day stays a
native date input (§71) ([decision](docs/decisions/2026-12-dates-read-one-way.md)).

---

# 46. Prototype Development Panel

Create a development-only panel.

Since Slice 62, its keyboard handler and modal chrome load eagerly; shared controls load
when the panel opens. Close and the focus trap remain immediately available. A loading
line and an explicit page reload after chunk failure keep the panel usable.

Suggested shortcut:

```text
Ctrl/Cmd + Shift + D
```

Controls:

```text
Persona

Seed

Current Date

Theme

Layout Mode

AI Provider

Network Delay

Failure Rate

Agent Connection

Feature Flags
```

Example:

```text
Latency
○ none
● 300 ms
○ 1 second
○ 3 seconds
```

This allows loading states to actually be evaluated.

**Amended, 2026-12-15 (Slice 87).** The hosted build has no development panel, and the hosted host mounts no `/prototype/*`
route except `/prototype/health` and `/prototype/events`. The panel stays a local-mode tool.

---

# 47. Feature Flags

Define prototype flags centrally.

Example:

```ts
interface PrototypeFlags {
  gridProjectLayout: boolean;
  nestedProjects: boolean;
  subtasks: boolean;
  manualProgress: boolean;
  aiSummarySections: boolean;
  agentConfirmations: boolean;
}
```

Never scatter:

```ts
if (prototypeMode)
```

through random components.

---

# 48. MCP Prototype Goals

The MCP prototype should be treated as a **real product experiment**.

We want to learn:

- which tools agents understand
- how many tools are too many
- appropriate tool granularity
- result size
- search behavior
- permission behavior
- confirmations
- agent activity UX
- how project context should be represented

The underlying cloud authentication system is not the experiment.

---

# 49. MCP Prototype Architecture

```text
Claude / Cursor / MCP Client
            │
            │
            ▼
localhost:4310/mcp
            │
            ▼
MCP Adapter
            │
            ▼
Agent Authorization
            │
            ▼
Domain Services
            │
            ▼
JSON Repositories
            │
            ▼
.prototype/data.json
```

The same domain layer serves the web application.

---

# 50. MCP Protocol

Prototype against the real current MCP protocol.

Target:

```text
2026-07-28
```

Use the official TypeScript SDK v2.

The v2 SDK is the stable TypeScript implementation for the current 2026-07-28 protocol.

HTTP endpoint:

```text
http://localhost:4310/mcp
```

Use the SDK's modern HTTP serving mechanism rather than inventing an MCP protocol implementation.

The SDK's `createMcpHandler()` supports the current per-request HTTP model and can also support stateless legacy clients where desired.

**Amended, 2026-12-15 (Slice 87).** When hosted, each agent connection has its own Streamable HTTP endpoint at
`/mcp/c/<connectionId>`, using the same SDK and the same thirty-nine tools. An unauthenticated
call answers 401 with a `resource_metadata` link to RFC 9728 protected-resource metadata, which
names AuthKit as the authorization server. stdio is local-only ([decision](docs/decisions/2026-12-agents-connect-to-a-per-connection-url.md)).

---

# 51. Prototype MCP Authentication

Do **not** build production OAuth during the first prototype.

Use:

```text
PrototypeAgentAuthenticator
```

with local development credentials.

Conceptually:

```text
Authorization: Bearer prototype-user-a-readwrite
```

The authenticator resolves:

```ts
{
  userId: "user-a",
  connectionId: "agent-claude",
  permissions: ["projects.read", "tasks.read", "tasks.write"]
}
```

These tokens have no production security value.

They must only function on localhost.

*Amended in Slice 83 (2026-12-03).* The three tokens above stay as written. A connection made in Settings › AI & Agents has the token `prototype-` followed by its id (`prototype-agent-1a2b3c4d`): still a pointer to the live record, readable by its owner on the product API's setup answer and on `/prototype/state` ([decision](docs/decisions/2026-08-agent-tokens-are-fixtures-not-records.md)).

**Amended, 2026-12-15 (Slice 87).** The fixture tokens above are local-only, and the hosted host never builds their
authenticator. When hosted, an agent presents an AuthKit OAuth access token. It must verify against
AuthKit's keys, `iss` and `exp`, with `aud` equal to the connection's URL. Its `sub` must be the
signed-in owner, and the connection must be live and the owner's. The token then resolves to that
`AgentConnection`, whose permissions decide each call. Every failure is the same 401
([decision](docs/decisions/2026-12-agents-connect-to-a-per-connection-url.md)).

---

# 52. Prototype Agent Connections

Still model connections realistically.

```text
agent_connections
```

Example:

```json
{
  "id": "agent-1",
  "userId": "user-a",
  "name": "Claude",
  "permissions": [
    "projects.read",
    "tasks.read",
    "tasks.write"
  ],
  "revoked": false
}
```

This allows the actual **permission model** to be tested without implementing OAuth.

---

# 53. Prototype Permission UI

Settings:

```text
Settings
→ AI & Agents
```

Display:

```text
Claude

Read projects       ✓
Modify projects     ✗
Read tasks          ✓
Modify tasks        ✓
Write reflections   ✗

Last used: 4 minutes ago

[Revoke]
```

Changes should immediately affect subsequent MCP tool calls.

*Corrected at Slice 70 Gate 1 (2026-10-14).* AI & Agents also lets a person connect a new agent: name it, choose its permissions, and see how to point an MCP client at the prototype. It stays inside the prototype fake auth, with no production OAuth (§80) ([decision](docs/decisions/2026-10-agent-connections-are-a-product-surface.md)).

*Landed in Slice 83 (2026-12-03).* The page header's **Connect agent** opens a dialog: a name and the permission groups, with the four reads preset. Connect turns it into a setup step with the token, the HTTP settings and the stdio line, each with Copy. Each live card's **Connection setup** shows the same step again.
Revoke asks first and says it can’t be undone; a revoked card says it can’t make calls and draws no grant. The grants are drawn as four groups (Projects, Tasks, Reflections, Workspace overview), and a change says “Saving…”, then “Saved”, in its own card, while other cards stay usable.

---

*Slice 77 (§53).* workspace.read includes aggregate task/project content and each returned
task’s canonical page/section identity and root-first breadcrumb for dashboard and upcoming work.
It does not newly require projects.read or tasks.read.

*Amended 2026-12-10, Slice 85.2 C3 (§53).* Agent setup speaks to the person: the stdio note reads "Stdio clients
start the app themselves. Stop the running app first, or use the HTTP settings above."; long setup values wrap rather
than clip; a revoked card says "It can’t make calls, and none of its permissions apply." once; Reflections' write is
"Modify reflections"; and with Modify tasks but not Read tasks the card says "Without Read tasks it can add tasks
and change one whose id it has, but it can’t list or look up tasks."
([decision](docs/decisions/2026-10-agent-connections-are-a-product-surface.md)).

*Amended 2026-12-16, Slice 88 (§53).* An eighth grant, **Write daily digest** (`digest.write`), in its own fifth group, unticked by default ([decision](docs/decisions/2026-12-agents-write-the-daily-digest.md)).

# 54. Initial MCP Tools

Start intentionally small.

*Slice 82.3 (2026-12-02).* Refusal messages, which callers read verbatim, say "restore it first" for an archived
project, "still has live workstreams" for an archive that does not name its whole live subtree (a Completed
workstream is live), and name both projects by name and id when a marked workstream's restore is refused
(C82-CL-12, C82-CL-13). History labels say `Restored "X"`; the operation type stays `project.reactivate`.

## Projects

```text
list_projects

get_project

create_project

update_project
```

## Tasks

```text
list_tasks

get_task

create_task

update_task

complete_task
```

## Reflections

```text
list_reflections

add_reflection
```

## Workspace

```text
search_workspace

get_upcoming_work

get_dashboard_context
```

## Roots, work units and pages

*Terminology correction, Slice 60 (2026-09-30).* Agent descriptions call `kind "subproject"`
a **workstream**; `create_project` and `get_project` define the mapping explicitly. Tool and
field names are unchanged, including the legacy `sub-projects` section identifier.

*Slice 66:* `list_sections` describes Progress, Timeline and Recent Activity as computed views,
alongside Markdown and the Task List/Reflections containers. `create_section` refuses the retired
hierarchy view through the domain; nested work is created with `create_project` and a parent.
Tool names, grants and input shapes stay unchanged. The legacy identifier above remains the
stored name of a retired type.

Once projects split into roots and subprojects (§26), an agent must be able to say which it
means. Creating a root and creating a unit of work are **distinct, discoverable operations**,
not one call whose meaning depends on whether a parent happened to be passed. A call whose
kind and parent contradict each other is rejected rather than reinterpreted.

Pages get their own small surface — listing a root's pages, toggling an optional one, and
querying the derived Todos, Archive and Reflections projections:

```text
list_project_pages

set_project_page_enabled

get_project_todos

get_project_archive

get_project_journal

list_archived_projects
```

Shortcuts (§27) are created and removed through their own tools, and archive/restore are
canonical tools on projects, sections, tasks and reflections. An agent undoes and redoes its own
section, task and reflection operations through its own history with `get_operation_history`, `undo_operation` and
`redo_operation`; it can never reach a person's history, or another connection's.
History conflict messages give text-only agents the typed repair in plain words beside each displayed
problem, title and id. A retiring action describes current blockers and points to the refreshed
history without promising another try of that action
([why](docs/decisions/2026-09-mcp-history-conflict-guidance.md)).

**A page is never a permission bypass.** Resolving a shortcut's source content requires the
read permission for the *content*, not merely permission to see the layout that references it:
discovering that a placement exists is `projects.read`, and loading the tasks behind it is
`tasks.read`. A derived page that combines categories requires the grant for each category it
returns, and denies rather than returning a partial answer. Everything stays inside the
actor's own workspace and the root tree it asked about.

*`list_project_pages` and `set_project_page_enabled` landed in Slice 25.2, under
`projects.read` and `projects.write`; `create_project` and `create_section` now say in their
descriptions which kind of project takes pages and which pages take which sections.
Slice 25.5 adds `get_project_todos`, the first tool to need more than one grant: it declares
`projects.read` **and** `tasks.read`, and the domain denies outright without either rather than
answering with the half it was allowed to read. `WorkManagerTool` carries the extra grants in an
optional `additionalPermissions`, and the transports publish the complete list under
`_meta["local.canvas-work-manager/requiredPermissions"]` beside the unchanged singular key.
`get_project_archive` and the Archive page landed in Slice 25.6. The query requires
`projects.read`, `tasks.read` and `reflections.read` together, returns only currently
restorable archived work with origin and cause metadata, and does not depend on the legacy Archive
page record. Since Slice 29 its section entries are the recoverable-content projection of §31, each
with `recovery` metadata (`owned-content` with `contentCount` and `separateRestoreCount`, `config`, or `unknown`) beside the
exact `cascadeCount`; the tool's shape is otherwise unchanged. Slice 25.4 adds `list_section_shortcuts` under `projects.read` and
`add_section_shortcut` / `remove_section_shortcut` under `projects.write`; the list returns
placement and source identity only, never source rows. *Amended in Slice 65:* the three tools and
`undo_operation` describe a destination as a project's canonical page — a root's Home or a
workstream's Work canvas — recorded in that destination project's history. There is no new tool
and no grant change. Canonical archive/restore tools remain
the same operations used by the UI: `archive_project` / `restore_project`, `remove_section` /
`restore_section`, `archive_task` / `restore_task`, and `archive_reflection` /
`restore_reflection`. Project restoration requires an explicit non-archived status. Slice 25.7
adds `get_project_journal` with the same three read grants: it aggregates live journal entries
from the root tree, resolves current linked-subject state (including an archived subject), and
does not depend on the Reflections tab being enabled.*

*Landed in Slice 44.* `list_archived_projects` is a workspace read under `projects.read` alone.
It lists archived roots and archived subprojects with live ancestors across the actor's workspace.
The 38-tool registry delegates to the domain projection; `restore_project` remains the write
with an explicit non-archived status and its existing write grant.

*Amended in Slice 43:* `remove_section` takes only `{ sectionId }` and archives every live task or
reflection owned by that section in one operation. It rejects the retired `policy` and
`reassignToSectionId` inputs. Previously stored version-1 reassign actions remain readable and
executable by operation history; new task moves use `update_task` as their own reversible write.

*Landed in Slices 30–32, amended in Slice 35: `create_section` and `remove_section` return
`{ section, operation }` (removal adds `archiveListed`), while `move_section` and `update_section`
return `{ section, operation }` with `operation: null` for a normalized no-op. The receipt names the
`historyId`, `actionId` and the history's `revision`, typed `section.add`, `section.move`,
`section.update` or `section.remove`; update actions carry only changed title/config/collapse/span
fields, move actions carry before/after placement anchors for the page's combined order, and add
actions carry the placement Redo returns to. A disposable section can be absent from storage even
though the removal response snapshot carries `archivedAt`. `get_operation_history`
(`projects.read`, input `{ projectId }`) returns the connection's own summary — the next Undo and
Redo, the revision and any archived blocker. *Since Slice 41* each of the two entries carries its own
`blockedBy` — the archived project a transition of **that step** would refuse for, or `null` — while
the top-level `blockedBy` describes the project; history labels name what changed ("Collapsed the
Tasks shortcut", `Renamed "Old" to "New"`); since Slice 69 an untitled source's shortcut name
includes its owner (§27). `undo_operation` and `redo_operation`
(`projects.write`, input `{ historyId, actionId, expectedRevision }`) run exactly the next action in
their direction for the exact actor whose history it is.
MCP errors carry no structured details, so refusal text starts with its reason. Repeating a
removal recovers only that actor's applied, unexpired removal receipt in `section_already_removed:`;
it remains a refusal with no second write. Conflicts include current names and ids plus typed next
steps, capped at five; blocked refusals name the blocking project. The history refusal prefixes are
`history_not_next:`, `history_revision_stale:`, `history_expired:`, `history_blocked:`,
`history_conflict:`, `history_unavailable:` and `history_retired:`. The registry held
thirty-seven tools at this stage
([removal footprint](docs/decisions/2026-09-section-removal-undo-records.md),
[Slice 31 decision](docs/decisions/2026-09-disposable-removal-and-immediate-undo.md),
[Slice 32 decision](docs/decisions/2026-09-section-edit-undo-boundaries.md),
[Slice 35 scope](docs/decisions/2026-09-operation-history-scope.md),
[Slice 35 route and tool shapes](docs/decisions/2026-09-history-stage-a-deferrals.md)).*

*Amended in Slice 36:* task writes return `{ task, operation }` and reflection writes return
`{ reflection, operation }`; normalized no-ops carry `operation: null`. Add may own an implicitly
created container and reverse/replay it with the row and stable ids. `undo_operation` and
`redo_operation` publish `requiredPermissionsByOperationFamily` and require only the stored
action family's `projects.write`, `tasks.write` or `reflections.write`. A write-only agent can
chain from receipts and returned summaries without reading history
([row history](docs/decisions/2026-09-row-operation-history.md),
[permission map](docs/decisions/2026-09-operation-family-permissions.md)).*

*Amended in Slice 38:* `set_project_page_enabled` returns `{ page, operation }` — a `page.add`
receipt when the call created the record, `page.update` when it moved an existing switch, and
`operation: null` when the page was already where the call asked it to go. Both are reversed through
`undo_operation` under `projects.write` alone, and the grant map discovery publishes gains a fifth
family, `page`, for them. The tool's name, input and permission are unchanged.*

*Amended in Slice 39:* `update_project`, `archive_project` and `restore_project` return
`{ project, operation }` — a `project.archive` receipt when the status entered `archived`,
`project.reactivate` when it left it, `project.update` otherwise, and `operation: null` when nothing
changed (archiving an archived project included). All three are reversed through `undo_operation`
under `projects.write` alone, and the grant map discovery publishes gains a sixth family, `project`.
Names, inputs and permissions are unchanged
([why](docs/decisions/2026-09-project-update-operation-history.md)).*

*Amended in Slice 80:* `archive_project` and `update_project` take an optional `archiveWorkstreamIds`,
which must name a project's whole live subtree; without it a project with live workstreams refuses,
naming each one and its id. `archive_project`, `update_project` and `restore_project` answer `cascaded`, the workstreams that moved, absent when none.
`list_archived_projects` and `get_project_archive` carry `cascadeCount`. Permissions and the tool count
are unchanged. Naming ids is an API precondition, not §58's confirmation, which stays Slice 22's
([why](docs/decisions/2026-11-cascading-project-archive.md)).

*Amended in Slice 42:* `create_project` now returns `{ project, operation }` with its always-present
`project.add` receipt. Creation is the first action in the created project's own history; its Undo
and Redo follow the same project-family grant map. The history tools describe its preflight,
permanent retirement case and creator-only summary while the project is absent. The registry still
had thirty-seven tools at this stage ([why](docs/decisions/2026-09-project-creation-history.md)).*

*Amended in Slice 37:* `restore_section` returns `{ section, operation }`, with `operation: null`
for a repeat on a live section, and `add_section_shortcut` returns `{ shortcut, operation }` while
`remove_section_shortcut` returns `{ shortcutId, projectId, pageId, operation }` in place of the
bare placement and `undefined` it answered before. A fourth operation family, `shortcut`, joins the
family map both history tools publish; it needs `projects.write`, the same grant `section` does,
and is named separately so a later split is a value change rather than a breaking one. The registry
held thirty-seven tools at this stage: duplication and shortcut resize, collapse and move remain
HTTP-and-domain operations with no tool of their own ([why](docs/decisions/2026-09-section-restore-and-shortcut-history.md)).*

*The 25.8 HTTP acceptance exercised the combined Todos, Archive and Journal reads with the declared
grant matrix, including no-partial-result denials and a read-only connection's write refusal. The
Settings path was also used to remove `tasks.read` from Claude; the denied call named the exact
missing grant (`connection "agent-claude" is missing permission "tasks.read"`) before the grant
was restored. Successful writes were visible in the connection/project activity with Claude
attribution.*

*Amended 2026-12-16, Slice 88 (§54).* `write_daily_digest` takes one to six lines and replaces the workspace's digest; it needs `digest.write`. The registry holds thirty-nine tools ([decision](docs/decisions/2026-12-agents-write-the-daily-digest.md)).

---

# 55. MCP Experimental Tool Registry

Each MCP tool should be registered from a reusable definition.

Conceptually:

```ts
interface WorkManagerTool {
  name: string;
  description: string;

  permission: AgentPermission;

  inputSchema: ZodSchema;

  execute(
    input: ParsedInput,
    context: ToolContext
  ): Promise<unknown>;
}
```

The MCP transport only exposes these definitions.

This allows tool semantics to change independently from MCP plumbing.

Two corrections the Slice 14 build made to this section:

- The context is `{ actor: ActorContext; services: WorkManagerServices }`. The actor half
  **is** `ActorContext` — the type the domain already defines and every service already
  takes; there is no separate `AgentContext`, because §11 allows one definition of a shape.
  The services half is what a tool calls: domain services only, closed over per registry.
- `execute` receives **parsed** input, not `unknown`. The registry validates against the
  tool's own `inputSchema` before delegating, so `unknown` would only force every tool to
  parse its input a second time.

See docs/decisions/2026-08-tool-registry-is-transport-free.md.

*Amended in Slice 36:* a third correction. `permission: AgentPermission` is no longer a single
field. A tool declares **either** a static `permission` **or** `permissionsByFamily: true`, and
the two are mutually exclusive. `undo_operation` and `redo_operation` take the second shape,
because the grant a transition needs depends on the family of the action stored in the history —
`projects.write` for a section, `tasks.write` for a task, `reflections.write` for a reflection —
and a state-dependent grant cannot be written as a static field without stating something false.
The one mapping is shared by discovery, the coverage tests and domain enforcement; enforcement
stays in `OperationHistoryService`, never in the transport
([decision](docs/decisions/2026-09-operation-family-permissions.md)).

---

# 56. MCP Tool Experiments

The prototype should make tool variants easy to test.

Example:

### Variant A

```text
complete_task(taskId)
```

### Variant B

```text
update_task(
  taskId,
  status
)
```

Measure which approach agents use more reliably.

Another example:

### Separate

```text
find_project
find_task
```

versus:

### Combined

```text
search_workspace
```

The prototype exists to answer these questions experimentally.

---

# 57. MCP Activity Events

Every MCP mutation should produce an event.

Example:

```text
Claude

Completed:
"Configure deployment"

Project:
Work Manager

11:32 AM
```

The UI should clearly distinguish:

```text
user action

agent action

system action
```

*Landed in Slices 30–32, extended in Slices 35–36: a history transition records one
operation-specific event against the project — `project.section_removal_undone`,
`project.section_addition_undone`, `project.section_move_undone` or
`project.section_update_undone` for Undo, and the matching `project.section_removal_redone`,
`project.section_addition_redone`, `project.section_move_redone` or
`project.section_update_redone` for Redo, with equivalent `task.*` and `reflection.*` transition
events targeted at the row — attributed like any other write. A retirement executes nothing and
records no event. The action it ran is stored in its history, never on the event. Activity captures
the project/root scope and task title or reflection label it displayed, so Undo of a row Add may
remove the row without erasing the audit entry's identity
([decision](docs/decisions/2026-09-historical-activity-identity.md)).*

*Extended in Slice 37:* `project.section_restoration_undone` / `_redone` and
`project.shortcut_addition_undone` / `_redone`, `project.shortcut_update_undone` / `_redone`,
`project.shortcut_move_undone` / `_redone` and `project.shortcut_removal_undone` / `_redone`. Each
targets the **destination project**, exactly as the ordinary `project.shortcut_*` events do, so no
new missing-target case arises and the same projections refresh for a write and for its reversal.*

*Extended in Slice 38:* `project.page_addition_undone` / `_redone` and
`project.page_update_undone` / `_redone`. Each targets the owning **project**, exactly as the
ordinary `project.page_enabled` and `project.page_disabled` events do — `ActivityEntityType` gains no
`page` member, so a removed page does not take its audit history with it — and each successful step
publishes one event and one root-scoped live frame after commit.*

*Extended in Slice 39:* `project.update_undone` / `_redone`, `project.archive_undone` / `_redone`
and `project.reactivation_undone` / `_redone`. Each targets the **subject project**, exactly as the
ordinary `project.updated` and `project.archived` do, and each successful step publishes one event
and one live frame after commit. A write and its transition both record one event; a refusal records
none.*

*Extended in Slice 42:* `project.creation_undone` and `project.creation_redone` keep the creation
audit line readable across project removal and restoration. The Undo event captures the project
label while its target still resolves. Activity may name an absent project only when its workspace's
document-order lifecycle ends with `project.creation_undone`; the creator's retained history is a
separate anchor for the history record. A refusal or permanent retirement records no event
([decision](docs/decisions/2026-09-project-creation-history.md)).*

---

*Amended 2026-12-04, Slice 84 (§57).* A section, page-toggle or shortcut event's line is its write-time summary
("Added the Lighting jobs section", "Enabled the Reflections page"), not the project quoted as its target; a task removal says Removed, and its Undo and Redo "Task removal undone" and "redone"; the time reads "24 Aug 2026, 15:32"
([feed decision](docs/decisions/2026-08-activity-feed-composes-from-parts.md)).

# 58. Agent Confirmation Experiments

Introduce an optional confirmation layer.

Feature flag:

```text
agentConfirmations
```

Possible prototype rules:

```text
create task
→ no confirmation

complete task
→ no confirmation

archive task
→ confirmation

archive project
→ confirmation

bulk changes
→ confirmation
```

Modern MCP supports multi-round-trip/input-required patterns, so confirmation behavior can eventually be tested against real protocol behavior rather than inventing a proprietary mechanism.

---

# 59. MCP HTTP and Stdio Modes

Primary prototype mode:

```text
Streamable HTTP
```

because it most closely matches production.

Also provide an optional local stdio entry:

```text
pnpm mcp:stdio
```

Both should register the exact same MCP tools.

```text
                MCP Tool Registry
                /               \
               /                 \
       HTTP Adapter          Stdio Adapter
```

This allows testing with clients that make local stdio integrations easier.

The official SDK provides both HTTP and stdio serving paths.

---

# 60. MCP Tests Without Running a Server

MCP contract tests should call the SDK handler in-process.

```text
test
 ↓
MCP client
 ↓
in-process fetch
 ↓
MCP handler
 ↓
domain service
 ↓
in-memory repository
```

The official v2 SDK specifically documents this pattern for testing modern `2026-07-28` behavior without opening sockets.

This should make MCP tests fast and deterministic.

---

# 61. Prototype API

The Prototype Host may expose REST-style endpoints.

Examples:

```text
GET    /api/projects

POST   /api/projects

GET    /api/projects/:id

PATCH  /api/projects/:id

GET    /api/tasks

POST   /api/tasks

PATCH  /api/tasks/:id

DELETE /api/sections/:id

GET    /api/dashboard

GET    /api/search
```

These do not need to be considered final production routes.

Their main purpose is to exercise the Angular gateway boundary realistically.

*Landed in Slices 30–32: `POST /api/projects/:projectId/sections` answers with a section and
creation receipt; `PATCH /api/sections/:id` answers with a field-aware update result;
`POST /api/sections/:id/move` answers with a placement-aware move result; and
`DELETE /api/sections/:id` answers 200 with the final
archived-shaped section snapshot and its operation receipt; a disposable section may already be
absent from storage. *Amended in Slices 35–36:* `GET /api/projects/:id/history` answers the caller's
own history summary under `projects.read`, and `POST /api/history/:historyId/transition` runs one
step from a strict `{ actionId, direction, expectedRevision }` body under the stored action family's
write grant. Task and reflection mutation routes answer strict `{ task|reflection, operation }`
envelopes rather than bare rows.
History refusals are 409s whose `details` carry a typed reason — `history_not_next`,
`history_revision_stale`, `history_expired`, `history_blocked`, `history_conflict`,
`history_unavailable` or `history_retired` — and the current summary; a stale revision stays a 409,
another actor's or an unknown history is 404, and a missing write grant is a 403 naming it. The same
strict inputs and semantics apply over HTTP and MCP. Repeating a removal remains 409 but returns
`section_already_removed` details with the exact actor's applied, unexpired removal receipt and no
new write or event. The API still forwards only contracts, never inverse payloads.*
*Extended in Slice 41:* each summary entry carries its own nullable `blockedBy`
([why](docs/decisions/2026-09-project-header-history-controls.md)).

*Amended in Slice 37:* `POST /api/sections/:id/duplicate` answers the same `{ section, operation }`
envelope a create does; `POST /api/sections/:id/restore` answers `{ section, operation }`, with
`operation: null` for a retry on a live section; `POST /api/projects/:projectId/shortcuts`,
`PATCH /api/shortcuts/:id` and `POST /api/shortcuts/:id/move` answer `{ shortcut, operation }`,
the last two with `operation: null` for a no-op; and `DELETE /api/shortcuts/:id` answers **200**
with `{ shortcutId, projectId, pageId, operation }` rather than 204, because a body-less status
cannot carry a receipt. Route names and inputs are unchanged, and no route in the API table answers
204 any more; the router's CORS preflight still does.*

*Amended in Slice 38:* `PATCH /api/projects/:projectId/pages/:kind` answers
`{ page, operation }` rather than the bare page, with `operation: null` for a toggle that changed
nothing. The route, its path-wins kind resolution and its statuses are unchanged, and the API still
forwards only contracts — never a captured page snapshot.*

*Amended in Slice 39:* `PATCH /api/projects/:id` answers `{ project, operation }` rather than the
bare project, with `operation: null` for a write that changed nothing. `POST /api/projects` still
answers the bare project. Statuses and inputs are unchanged, and no captured field footprint is ever
returned.*

*Amended in Slice 42:* `POST /api/projects` answers `{ project, operation }`, where creation always
records and returns `project.add`. `GET /api/projects/:id/history` remains caller-scoped; at an
absent id it answers the creator's retained summary only, while other actors receive not-found.
The host does not return the captured inverse payload
([decision](docs/decisions/2026-09-project-creation-history.md)).*

*Landed in Slice 44.* `GET /api/archived-projects` forwards the workspace-scoped domain result
under `projects.read`. A project is restored through the existing `PATCH /api/projects/:id` with
an explicit non-archived status; the route rechecks current ancestry and refuses a blocker
without a partial write.

*Landed in Slice 83.* `POST /api/agent-connections` makes a connection for the person and answers
`AgentConnectionSetup`: the connection, its token and the host's own `mcpUrl`. An agent bearer is
refused with 403. `GET /api/agent-connections/:id/setup` answers the same for one of the person's
live connections, and 409 for a revoked one.

**Amended, 2026-12-15 (Slice 87).** The setup answer is `{ connection, mcpUrl, auth }`. `auth` is `{ kind: 'bearer', token }`
locally, or `{ kind: 'oauth' }` when hosted, where `mcpUrl` is `<origin>/mcp/c/<id>` and no token
exists. When hosted, `/api/*` reads only the session cookie (401 without it) and ignores
`x-prototype-user` and `Authorization`. A write must carry the host's own `Origin`, and no CORS
headers are sent.

---

# 62. Live Updates

When MCP changes something, the open browser should reflect it.

Prototype options:

```text
Server-Sent Events
```

or:

```text
simple periodic refresh
```

Recommended prototype:

**Server-Sent Events.**

Endpoint:

```text
GET /prototype/events
```

Event:

```json
{
  "type": "task.updated",
  "entityId": "task-123"
}
```

The frontend then refreshes relevant state.

Do not build full real-time synchronization infrastructure.

*Slices 30–32 and 35–36: each successful section, task or reflection write, Undo and Redo publishes
only its one activity frame after commit, and nothing on rollback or retirement. A deleted disposable removal emits `project.section_removed`;
a retained removal emits `project.section_archived`; add, move and update use the corresponding
section-added, section-moved and section-updated actions. Row transitions publish `task.*` or
`reflection.*` frames targeted at the row; compound Add frames also cause open browser surfaces to
re-resolve implicit container existence. No frame carries history payload data,
and any normalized no-op or repeated-removal refusal emits no frame.*

*Extended in Slice 37:* a duplication, an Archive Restore and each shortcut placement write publish
one frame apiece, and so does each of their transitions. Placement frames target the **destination
project**, which is what makes an open Home canvas — in this tab and in another — re-read both its
combined order and its shortcuts' source identity after a transition it did not make itself.*

*Extended in Slice 65:* HTTP routes are unchanged. A workstream's Work canvas refreshes its
shortcuts the way Home does: on a live frame anywhere in its project's root tree, matched by the
frame's `rootProjectId` and not by the canvas's own project, and on reconnect
([why](docs/decisions/2026-10-work-canvas-shortcut-destinations.md)).*

*Extended in Slice 38:* each optional-page toggle that changes something, and each of its Undo
and Redo steps, publishes one frame targeted at the page's **root project**; a no-op toggle
publishes none. An open project context re-reads its pages, so a tab removed or disabled by a
transition leaves the navigation and a viewer of it falls back to Home, while a recreated or
re-enabled tab reappears without forcing navigation.*

*Extended in Slice 39:* an existing-project write and each of its Undo and Redo steps publish one
frame targeted at the subject project, whose `rootProjectId` is the root it is under **after** the
step. A cross-root move therefore names only one of the two roots it touched, so an open root's
Todos, Archive, Reflections and work tree re-read on any project-record frame in the workspace — a
project's update or archive, or the Undo or Redo of one — while content frames from other roots still
leave them alone, and the Archive list stays on screen while it re-reads. No second frame is
published.*

*Extended in Slice 41:* the header's history store re-reads its summary — coalesced, one read in
flight and one queued — on a frame naming the displayed project, on any project-record frame (an
ancestor's archive changes a step's blocker), on `prototype.reloaded` and on reconnect. Content after
a header Undo or Redo is reconciled by the transition's own frame, which every open surface already
re-reads on; the header holds no rows.

*Extended in Slice 42:* creation Undo and Redo each publish `project.creation_undone` or
`project.creation_redone` with one frame addressed to the root the project belonged to before the
step. Creation lifecycle frames are not project-record events; root work trees refresh from their
`rootProjectId`, including the former root after a subproject is removed. Refusals and retirement
publish no frame. A dropped frame is repaired by the current route's history summary and one
project-context reload ([decision](docs/decisions/2026-09-project-creation-history.md)).*

*Extended in Slice 44:* the Settings archived-project list refreshes on project-record frames
throughout the workspace, as do open root projections and the shell tree. It reads the current
projection again after a Restore or refusal, so a moved or newly blocked subproject is shown
according to its current ancestry.

**Amended, 2026-12-15 (Slice 87).** When hosted, `/prototype/events` answers 401 without a session, before any stream byte.
It ignores `?user=`, scopes to the owner's workspace, and ends when the session expires. The hosted
web adapter then checks `/api/me` and goes to sign-in on a 401
([decision](docs/decisions/2026-12-browser-session-is-a-signed-cookie.md)).

---

# 63. Optimistic UI

Prototype important interactions optimistically.

Example:

```text
click task complete

↓ immediately

task appears complete

↓ asynchronously

gateway mutation
```

If the mocked gateway fails:

```text
revert
+
show error
```

The development panel's failure injection should test these flows.

*Slice 76.* Section and shortcut collapse paint immediately. The frame carries `aria-busy`
while saving, without an extra pending cue. The last toggle wins; pending collapse and width
fields are reapplied on every whole-record replace. A refusal restores only the last confirmed
field and shows “Couldn't collapse [or expand] “{name}”. Try again.” with its reason under the
frame header, as an alert describing Collapse. Gateway codes `unreachable`, `internal_error`
and `invalid_response` may have committed and owe one quiet read after rollback. The read's
answer wins; an error clears only when the read confirms the requested value, on a new toggle,
navigation or generation change. History reporting stays unchanged.

Settings recovery keeps a selected non-archived status and disables repeat Restore while its
write is pending. A successful project write remains acknowledged even if the following list read
fails; Retry repeats only the read. A concurrent archive blocker refuses the write and refreshes
the list without claiming a Restore.

For section removal, the canvas reports success only after it receives the server receipt. It
reports the receipt to the header's history before refreshing so a failed refresh cannot hide the
committed mutation; **Retry refresh** repeats only the read. If a remove response is uncertain, **Retry remove** is an explicit
repeat of the exact original action; it is never triggered by a live refresh. Navigation and
generation guards prevent stale receipts or responses from affecting another canvas
([decision](docs/decisions/2026-09-disposable-removal-and-immediate-undo.md)).

The same receipt-before-refresh rule applies to section add, move and update.

*Landed in Slice 41.* **Pending covers the whole write, including the summary read it owes.** Each
browser writer marks its request in flight and reports the committed receipt; the header's controls
stay unavailable from that moment until a summary read **requested after** the report has landed at
the receipt's revision or later — without that, the window between the response and the re-read
would offer the pre-write step. A write that fails at the transport level or with a 5xx may still
have committed, so it also owes a read. A transition sends the held entry's action and the held
revision, one at a time; its result's summary, or a refusal's, replaces the held one, and a transport
failure re-reads rather than guessing. A slow read of an older revision never rolls the controls back
([why](docs/decisions/2026-09-project-header-history-controls.md)).

*Landed in Slice 37.* Placement writes carry receipts through the gateway, and the canvas unwraps
them where it already inserted, replaced or optimistically resized a placement: generation guards,
pending-write counting, the complete-combined-order guard, resize rollback and the read-only refresh
retry are all unchanged. Archive Restore still reports success when the write committed and only the
follow-up projection read failed. *Since Slice 41* these receipts are reported to the header's
history like every other. *Since Slice 74* the removal toast also offers Undo of its own receipt.

*Landed in Slice 38.* The optional-page toggle answers a receipt, and the page manager deliberately
ignores it: §26's confirmed page is still painted only after the write and a fresh context read both
settle, and the write/read separation, the project and generation guards and the read-only retry are
unchanged. A page action or transition frame is an ordinary project frame, so it reaches project
context and page resolution with no new case — undoing the enable that created a displayed page,
or disabling it, returns to Home with the existing explanation and, because there is no record left to
switch on, without the re-enable offer, while enabling or recreating one restores its tab and forces
no navigation. Since Slice 101, the Archive dialog is independent of the legacy optional-page toggle.
*Since Slice 41* the toggle reports its receipt to the header's history, which is
where its Undo lives.

*Landed in Slice 39.* Project writes answer a receipt, and every browser caller — the header's
rename, status, date and archive, Todos completion, the progress setting and the layout controls —
reads the confirmed `project` from it and ignores the receipt. Their optimistic paint, rollback,
write guards and error messages are unchanged, and a committed response is never re-sent. *Since
Slice 41* every one of them reports its receipt to the header's history, and a header archive applies
the returned record and stays on the page.

*Landed in Slice 42.* Project creation callers unwrap the same `{ project, operation }` envelope and
report the receipt with the returned project's id and name. A missing-project read sets explicit
route state; when the actor's summary offers Redo of `project.add`, the shell keeps the URL and shows
the creation recovery controls. The route reloads project context once per history revision when a
creation transition response lands without its live frame, without reloading the summary that proved
which transition completed. A cold recovery URL does not retry itself, and ordinary not-found
routes remain unavailable ([decision](docs/decisions/2026-09-project-creation-history.md)).

*Slice 75.* Task drawer field edits are optimistic. The field and its row paint at call time, and
a failure restores the last value the server confirmed, never an older optimistic one, so the
row and the drawer never disagree while a write is pending. A failed quick-add's owed read counts
the write as committed only for a same-title task whose id was absent at submit.

*Slice 78.* A store keeps its read failure apart from its write failures: a write failure never replaces the read's, and a failed read never clears a write's. Try again repeats only the failed read and keeps the failure on screen, busy, until it answers. A failed quiet re-read over content still on screen is the polite "may be out of date" notice rather than an alert; a committed write whose follow-up read failed says Retry refresh ([decision](docs/decisions/2026-10-failures-speak-product-words.md)).


*Slice 82.2 (2026-12-01).* Only invalid input sets `aria-invalid`: a connection failure is a failure, not a wrong value (`invalidInput()` in `shared/feedback`).

*Amended 2026-12-10, Slice 85.2 R20, R21, C5 and K1 (§63).* A refusal says it was refused, and why, in the sentence
itself: after the caller's "Couldn’t …", `rule_violation` reads "The project’s rules don’t allow it, so trying
again won’t change it." (or the rule the caller knows from its own state, such as "“Kitchen” is archived, so nothing
can be added to it." or "The Reflections page is turned off, so nothing can be added to it."), `not_found` "It’s
no longer there, …" (or its subject: "The Kitchen workstream is no longer there, …"), `permission_denied` and
`unauthorized` "You don’t have permission for this, …", and `invalid_request` "Something in it wasn’t accepted, …";
a refusal offers no retry. `conflict` is transient, a duplicate id a retry mints anew, and ends "Try again." as every
other failure does. The host's message never enters the sentence. A failed project read names the project (R20,
§23). A removal's Undo says the thing is back ("The Notes section is back.", "“Tile” is back.", "A shortcut is
back."); any other Undo says "Undid:" and its label, Redo "Redone:". A keyboard press (a `click` with `detail` 0)
right after a tap outside closes a lift goes through; only the pointer's own click is swallowed
([decision](docs/decisions/2026-10-failures-speak-product-words.md),
[toasts](docs/decisions/2026-11-toasts-say-it-short-with-view-details.md)).

---

# 64. Repository Structure

Recommended:

```text
/
├── apps/
│   │
│   ├── web/
│   │   ├── src/
│   │   └── ...
│   │
│   └── prototype-host/
│       ├── api/
│       ├── mcp/
│       ├── auth/
│       ├── persistence/
│       └── main.ts
│
├── packages/
│   │
│   ├── contracts/
│   │
│   ├── domain/
│   │
│   ├── repositories/
│   │
│   ├── mcp-tools/
│   │
│   └── prototype-data/
│
├── prototype/
│   └── seeds/
│
├── docs/
│
├── .prototype/
│   └── data.json
│
└── package.json
```

---

# 65. Frontend Feature Structure

Inside Angular:

```text
src/app/
│
├── core/
│   ├── gateway/
│   ├── identity/
│   ├── config/
│   └── shell/
│
├── shared/
│   ├── components/
│   └── utilities/
│
├── features/
│   ├── dashboard/
│   ├── projects/
│   ├── tasks/
│   ├── calendar/
│   ├── search/
│   ├── reflections/
│   ├── activity/
│   └── settings/
│
└── prototype/
    ├── dev-panel/
    └── design-lab/
```

Feature code should own feature-specific components.

Avoid a giant generic:

```text
components/
```

folder.

---

# 66. Section Feature Structure

Example:

```text
features/projects/sections/
│
├── section-frame/
│
├── markdown/
│
├── tasks/
│
├── timeline/
│
├── reflections/
│
├── progress/
│
└── registry.ts
```

A section should be removable without destabilizing unrelated project-page code.

---

# 67. Design Lab

Create route:

```text
/prototype/design
```

Development only.

Show:

```text
buttons

inputs

task rows

cards

project cards

widgets

section frames

navigation

drawers

menus

empty states

loading states

errors
```

This supplements Storybook with a full-app design environment.

*Slice 76.* The Lab has a live section-chrome rest-opacity knob and section-frame specimens
at rest and focus. Frame stories also cover hover, renaming, collapse pending and refused;
canvas stories show the persistent add and resting insertion marks in both themes.

*Corrected through Slice 73 (2026-10-16).* The Lab shows the three planes and real lift-class
specimens (side drawer, dialog, menu and page-settings popover) over a busy backing, in contained
mode. Its live Drawer panel renders the real TaskDetailDrawer without fixed positioning or
the top layer. Four Storybook lift stories exercise native opening, Escape and opener return.
*Slice 74* adds the real toast specimen over the busy backing in both themes. *Slice 75* adds the
failed and Adding task-row specimens to the live task-row panel, and a `.field-status` specimen
(saving, saved, failed) to the primitive panels. The Lab has live knobs for tints, blur and motion, and a Solid planes toggle covering both reduced transparency and the identical no-filter fallback, plus a Reduced motion toggle ([decision](docs/decisions/2026-10-frosted-glass-depth-direction.md)).

*Corrected through Slice 85.4 (2026-12-12).* "Development only" still holds, but the Lab reads at phone width: below
48rem its rail and catalogue stack, the rail first and not sticky, with a "Go to specimens" link at the rail's top that
moves to the catalogue; every specimen fits the phone column and nothing scrolls sideways. At desk width the rail stays
beside the specimens. The 2026-10 choice to leave the Lab's phone layout unbuilt is superseded for it by the owner's
2026-12-12 answer ([decision](docs/decisions/2026-10-prototype-scaffolding-stays-for-now.md)).

*Corrected at slice 72 (2026-10-15).* Buttons and inputs are the shared primitives, rendered as they are, and a Controls panel shows every primitive in every variant, size and state over a pane and a sheet. Its forced hover, focus and pressed specimens include the same state mixins the real states use. Cards, project cards, the primitive-panel menu examples and states remain representative markup
labelled not yet a shared component; the plane panel uses the real lift/menu classes.

---

# 68. Prototype Route Map

```text
/

→ redirect /app


/app

dashboard


/projects/:projectId

project workspace
— a root resolves to its Home,
  a subproject to its sole work canvas


/projects/:projectId/pages/:pageKind

a root's page: home | todos | reflections
- legacy root archive redirects to /pages/home and opens the root recovery dialog once
— rejected on a subproject, which has no pages;
  unknown or disabled kinds fall back to Home
  with an explanation (§26)


/calendar

global calendar


/search

workspace search


/settings

settings


/settings/agents

MCP / agent connections


/settings/archived-projects

workspace-scoped recovery of archived roots and ready subprojects


/prototype/design

design lab


/prototype/state

seed/state inspector
```

*Both project routes landed in Slice 25.3, resolving to one `ProjectWorkspaceShell` — Angular
re-uses the instance across a parameter change, so moving between a root's pages keeps its
context loaded once. `/projects/:projectId` **stays valid** rather than redirecting: it is what
the sidebar and project creation link to. Resolution is a positive
rule — the project is a root, the kind is navigable, the root has it enabled, and this build can
render it — so `/pages/work` on a root falls back like any other kind that is not a tab. A
fallback replaces the URL and carries its reason in navigation state, which is what lets the
explanation survive the sub-project case, where the redirect crosses route configurations and
destroys the component.*

*Slice 82.3 (2026-12-02).* Every fallback says why, including one that lands on the page already shown: the
notice is read once per navigation that carries one, and a focus the redirect drops to the page body lands on the
heading. A workstream's `/pages/archive` still redirects to its canvas, and its notice adds "Archive is
&lt;root&gt;’s: choose Open archive under More." (`note-2026-11-26-001`).

*The 25.8 page-manager path now makes the disabled-page re-enable promise executable: a disabled
optional route carries its exact kind to an **Enable …** action, and navigation waits for persisted
state plus fresh page context. The manager is root-scoped and remains visible from descendant work
routes; `/pages/work` and subproject page requests carry no enable action.*

*Slice 42 makes creation Undo recoverable at the original `/projects/:projectId` URL. When the
creator's history says its project is absent and Redo is the next `project.add`, the workspace
shows a recovery state with the normal Undo/Redo controls and captured project label. That
creator's history summary may name the absent project; another actor still receives not-found.
Landing an Undo or Redo live update causes the workspace context to reload once for that history
revision, so a root tree reflects restored descendants without a page reload.*

*Slice 78: a project that is missing or not shared, and an unknown address, share one layout.* `/projects/:projectId` for such a project says "This project isn’t available" (no id) and `**` says "This page doesn’t exist"; both offer Go to Home and land focus on their heading. Any other project read failure is headed "Couldn’t load this project" with Try again ([decision](docs/decisions/2026-10-failures-speak-product-words.md)).

---

# 69. Testing Strategy

Testing exists mainly to protect reusable behavior while designs change.

## Domain Unit Tests

Test:

```text
task transitions

project hierarchy

progress

upcoming-work calculation

section ordering

permission checks
```

---

## Component Tests

Test important reusable interactions:

```text
TaskRow completion, reopen, selection and Delete

ProjectSection collapse

Section configuration

Dashboard widget states
```

---

## Storybook Interaction Tests

Focus on visual behavior.

---

## MCP Contract Tests

Test:

```text
tools/list

input schemas

tool results

permissions

errors

activity logging

agent revocation
```

---

## End-to-End Tests

Keep only a few.

### Web

```text
load nested-projects showcase
→ create root and manage optional pages
→ navigate nested work and canonical shortcut sources
→ verify Todos, Reflections and Archive projections
→ inject a failed task/page write and switch persona
→ reload and confirm ownership/recovery
```

### MCP

```text
open browser aggregate
→ real Streamable HTTP client mutates nested task/page/shortcut/reflection state
→ browser receives the committed event without reload
→ canonical HTTP reads and activity attribution agree
→ missing-grant, read-only and foreign-root calls are refused without partial results
```

*Slice 42 adds a creation-history journey: create a root in the sidebar, Undo it, reload at its
same URL into creator-only recovery, Redo the same project and Home page ids, then create a child
through **Add workstream** and repeat Undo, cross-owner not-found and recovery
(the original Sub-Projects creation surface was retired in Slice 66). The parent tree
receives the child's committed Undo/Redo frames. Domain and HTTP/MCP checks also refuse Undo when
the project gained content, children, references, changed fields or another actor's history, with
no partial mutation; a retired creation remains absent after reload and history expiry.*

*Slice 44 adds a parent-first recovery journey:* verify exact Archive IDs before and after each
owner Restore, restore an archived root and then an independently archived subproject from
Settings with chosen statuses, and repeat while the optional Archive page is disabled. Domain,
route, gateway and MCP tests pin ready-only projections, workspace isolation, read/write grants
and race refusals; browser checks cover retry, focus, narrow layout and both themes.

*Slice 45 closed Slice 34's Undo/Redo and Archive direction the same way:* every coverage-matrix row
has a named domain assertion plus browser or MCP evidence. The additions are a task Delete over
live and independently archived descendants, and Undo of a task Restore. Canonical Restore refused
under an archived owner, parent or ancestor leaves business rows, history, Activity, disk bytes and
live frames unchanged, over HTTP and the MCP tool registry at the host's commit boundary, and over
both transports for a row under an archived container. Recorder and persist faults are injected at
that shared boundary, not inside a transport. Both transports cover the task chain, reflection and
layout/progress history, and a two-transition race. Over Streamable HTTP, whose host has a
simulated clock, Archive Restore still works after a removal's history expires. The pass found
two defects. The header Undo was unreachable at 375 px, and §26's narrow header now wraps. Stdio
MCP let two concurrent transitions at one revision both land, and it now runs one call at a time.

The web and MCP journeys are kept isolated from the offline `pnpm test` suite and use their own
data file. Focused aggregate journeys remain separate so the integrated pass can prove composition
without duplicating every fixture. Slice 25.8 ran the integrated browser/MCP checks and the
workbench states against the nested showcase; the remaining product questions are about sustained
use, not whether these paths can be exercised.

*Slice 33 closed the Archive, removal and Undo refactor the same way.* Each Refactor §26
criterion is traced to a named assertion at the lowest layer that can observe it — domain
preconditions and pruning, commit-before-publish against the bytes on disk, seed-file persistence and reopen
over fresh nested-projects seed files — and then joined through the browser (nested pointer
move and resize Undo, an injected client failure with retry, an agent's overlapping edit, Archive
Restore appending where Undo returns between neighbours) and both MCP transports (retired reassign
inputs refused without writes, independent task update Undo/Redo, exact row ids through cascade, a foreign connection, a removed `projects.write` grant and a revoked
connection, each refused without changing the file's business data). The shared seeds and their
snapshots did not change.

---

# 70. What Should Be Reusable for the MVP

The goal is to preserve:

```text
Angular visual components

design tokens

section registry

section components

feature stores

gateway interfaces

domain models

domain services

runtime schemas

task behavior

project behavior

dashboard calculations

MCP tool definitions

MCP schemas

MCP execution logic

permission concepts

activity model

tests
```

---

# 71. What Should Be Expected to Be Replaced

Intentionally disposable:

```text
Prototype Host HTTP implementation

JSON repositories

prototype authentication

fake users

prototype tokens

mock AI provider

fixture fun facts

prototype event stream

development panel

seed loader
```

These are scaffolding.

---

# 72. MVP Migration

Prototype:

```text
Angular
    ↓
Gateway
    ↓
Prototype Host
    ↓
JSON
```

MVP:

```text
Angular
    ↓
Gateway
    ↓
Production Fastify API
    ↓
Postgres
```

Domain:

```text
Prototype MCP
      ↓
MCP Tools
      ↓
Domain Services


Production MCP
      ↓
same MCP Tools
      ↓
same Domain Services
```

---

# 73. Authentication Migration

Prototype:

```text
PrototypeIdentityProvider
```

becomes:

```text
SupabaseIdentityProvider
```

Prototype MCP:

```text
PrototypeAgentAuthenticator
```

becomes:

```text
OAuthMcpAuthenticator
```

Everything beneath:

```text
ActorContext
```

should remain largely unchanged.

---

# 74. Repository Migration

Prototype:

```text
JsonTaskRepository
JsonProjectRepository
```

MVP:

```text
PostgresTaskRepository
PostgresProjectRepository
```

The corresponding interfaces remain.

---

# 75. Prototype Development Workflow

Normal development, in two terminals:

```text
pnpm install

pnpm dev:web

pnpm dev:host
```

Starts:

```text
Angular

Prototype Host
```

Optional:

```text
pnpm storybook
```

for isolated component work.

Optional:

```text
pnpm mcp:stdio
```

for local stdio MCP integration.

Tests:

```text
pnpm test
```

End-to-end:

```text
pnpm e2e
```

---

# 76. Prototype Reset

Support:

```text
pnpm prototype:reset
```

Default:

```text
personal-workspace
```

Also:

```text
pnpm prototype:seed busy-week

pnpm prototype:seed empty

pnpm prototype:seed agent-heavy
```

This makes destructive experimentation cheap.

---

# 77. Design-First Development Loop

The intended workflow is:

```text
1. Identify product question.

2. Build smallest interactive version.

3. Add realistic seed data.

4. Use it.

5. Try it through MCP where applicable.

6. Identify friction.

7. Change design/behavior.

8. Update prototype specification.

9. Repeat.
```

Do not treat prototype code as immutable because tests exist.

Tests protect *intentional behavior*.

When intent changes:

```text
change test
+
change implementation
```

---

# 78. Decision Log

Maintain:

```text
docs/decisions/
```

Small entries.

Example:

```text
2026-09-project-layout.md
```

Contents:

```text
Question

Options tested

What we learned

Current decision

Confidence

Revisit when
```

Example:

```text
Question:
Should project pages use absolute-positioned
canvas widgets?

Tested:
- flow
- 12-column grid

Finding:
Absolute placement added complexity without
meaningfully improving project organization.

Decision:
Use grid.

Confidence:
Medium.
```

This becomes extremely valuable when writing the MVP specification.

---

# 79. Prototype Feedback Notes

Add a development-only button:

```text
Add Prototype Note
```

This should quickly record:

```text
current route

current project

timestamp

note
```

Example:

```text
"Task drawer feels too heavy for quick edits."
```

Store these in:

```text
.prototype/notes.json
```

The goal is to capture observations while actually using the prototype.

---

# 80. Explicit Non-Goals

Do not spend prototype time implementing:

```text
PostgreSQL

Supabase

production RLS

production OAuth

cloud file uploads

email verification

password resets

team invitations

billing

deployment scaling

Redis

message queues

production logging stack

production analytics

production secret management
```

unless one becomes necessary to answer a product-design question.

**Amended, 2026-12-15 (Slice 87).** Production OAuth is lifted **for the one hosted origin**. The owner signs in and agents
connect through a hosted provider, WorkOS AuthKit, not an OAuth server of our own, and its secrets
live in the hosting platform's settings. Everything else here stays out, including multiple
accounts, invitations, Postgres and scaling ([decision](docs/decisions/2026-12-hosted-mode-lifts-production-oauth.md)).

---

# 81. First Prototype Milestone

The first genuinely useful prototype should support:

### Workspace

- fake account/persona
- sidebar
- dashboard

### Projects

- create project
- open project
- nested project
- edit project
- archive project

### Project Canvas

- add section
- remove section
- reorder section
- collapse section
- change section size
- switch Flow/Grid mode

### Sections

- tasks
- markdown
- sub-projects (retired in Slice 66; Work list and Add workstream replace it)
- progress
- reflections
- timeline

### Tasks

- create
- complete
- edit
- due date
- priority

### Dashboard

- today
- upcoming
- projects
- AI digest
- fun fact

### MCP

- real MCP endpoint
- tool discovery
- project search
- task search
- task creation
- task update
- task completion
- agent permissions
- agent activity history

### Prototype Tools

- seeds
- fake date
- fake latency
- persona switcher
- feature flags

### Multi-page integration

The 25.8 closure pass now exercises the user-requested multi-page direction as one coherent
milestone path: a root workspace with persisted Home/Todos/Archive/Reflections pages; nested
subproject work canvases; read-only cross-page and nested shortcuts; chronological Todos with
canonical owner links; root-wide Archive recovery; retained subject-linked reflections; page
management and disabled-route re-enable; MCP live updates, grants and activity attribution; and
the same data ownership through reload. This is an exercised prototype path, not a claim that
each optional page or shortcut has earned MVP status.

---

# 82. Second Prototype Milestone

After using the first version:

Add only features justified by observed questions.

Likely candidates:

```text
calendar

milestones

subtasks

command palette

agent confirmations

dashboard configuration

AI project summaries

additional project layouts
```

Do not automatically implement everything in the original product idea.

One direction has been raised by the user that takes priority over that list: a single canvas
per project conflates *a place to work* with *a piece of work*. The multi-page root and the
subproject work unit described in §23, §26–27, §30–32, §34, §36 and §54 are the answer being
tested, staged as Slices 25.0–25.8 in `docs/roadmap/` (see `docs/roadmap/progress.md`). The candidates above wait behind it.

It is worth being honest about which kind of input this was. It is a **user-requested
direction**, not a finding the prototype produced by being used — the distinction §77 and §79
exist to keep. Use is what will judge it.

The 25.8 closure pass is the first coherent browser/MCP use of that direction: it made the root
workspace, nested work units, optional pages, shortcuts, Todos, Archive and Reflections usable
together. It is evidence that the model is evaluable and that the ownership seams hold; it is not
yet evidence from sustained use that the full set belongs in the MVP.

---

# 83. Questions the Prototype Must Answer Before MVP

The MVP specification should not be finalized until these have answers.

## Project model

- Are nested projects worth keeping?
  *Still open, and still a question for use. A decision has been taken on what a nested
  project **is** — a unit of work, structurally distinct from a root (§26,
  `docs/decisions/2026-09-project-workspaces-and-subproject-work-units.md`) — from code and
  user direction, not from observed use. Whether nesting earns its place, and at what depth,
  is what use still has to answer.*
- Is a root project with pages better than one long canvas?
- Do subprojects need any root capability we removed from them?
- What defines project progress?
- What project statuses exist?

## Project layout

- Flow or grid?
- Are resizable sections useful?
- Are columns useful?
- Does the application actually need a freeform canvas?
- Which optional pages do people actually enable, and do any get disabled again?
- Do shortcuts to sections elsewhere earn their ambiguity, or is read-only embedding a
  half-measure people work around?
- Should a shortcut's source be editable in place?

## Tasks

- Required statuses?
- Start dates?
- Subtasks?
- Estimates?
- Ordering behavior?

## Calendar

- How important is scheduling versus deadlines?
- Should manual events exist?

## Reflections

- Are they freeform?
- Prompted?
- Daily?
- Project-specific?
- Do reflections attached to completed work get written, or is the journal enough?

The 25.8 pass proved that completed task and subproject subjects can be reflected on, retained
through reopening, and found in the root journal. Whether that is valuable often enough to keep is
still open.

## Archive

- Is a whole-tree Archive page used, or only the undo immediately after a mistake? **Answered in
  Slice 25.6:** the root-wide Archive page is the canonical discovery and recovery surface;
  project controls can enable it and open it even when its tab is disabled.
- Is permanent deletion needed once archived work is easy to find?

## Dashboard

- Which widgets survive actual daily use?
- How configurable should it be?

## AI

- Which generated information is useful rather than decorative?
- When should summaries update?

## MCP

- Which tools should exist?
- Which writes are safe without confirmation?
- What should agents see by default?
- How should permissions work?
- Should tools return compact or rich context?
- Are MCP resources necessary?
- Which operations should produce visible notifications?

---

# 84. Final Prototype Principle

The prototype should optimize for:

```text
time to change an idea
```

not:

```text
time to production
```

But reusable boundaries should ensure that good ideas survive.

The architecture therefore deliberately separates:

```text
PRODUCT BEHAVIOR
        from
INFRASTRUCTURE IMPLEMENTATION
```

The frontend, domain behavior, schemas, and MCP semantics should evolve until they feel correct.

Only then should the production MVP infrastructure be locked down.
