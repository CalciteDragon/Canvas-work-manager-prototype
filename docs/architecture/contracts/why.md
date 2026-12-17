# Why contracts exist

## The problem it solves

Five consumers need the same shapes — Angular forms, the host's routes, the MCP tool
schemas, the seeds and the tests — and the prototype's whole purpose is to change those
shapes often (§1: "alter data shapes"). Five hand-maintained copies would drift on the
first change and the drift would surface as a 500 in a browser. One schema, parsed at
every boundary, is what makes a shape change a type-error hunt rather than a debugging
session (§11).

## Forces

- **Runtime validation, not only types.** A data file, a seed and an MCP input all
  arrive as untyped JSON; a TypeScript interface protects none of them. Zod gives one
  definition that is both the type and the parser.
- **MCP publishes the input schemas** (§55), so every input must have a JSON Schema
  representation. This is why `CreateProjectInput` is a `z.strictObject` union rather
  than a schema using `z.undefined()`, which has no JSON Schema form.
- **The document is one file** (§14), so the document schema is the migration boundary:
  a version mismatch must be fatal at load, and a bump must be deliberate.
- **The contracts are MVP-reusable** (§70) and must never learn about the prototype's
  fakes: no token field on `AgentConnection`, no seed names as an enum.

## The shape, and the alternatives rejected

**Entities and inputs are separate schemas.** An input carries only what a caller may
set. Rejected: `Entity.partial()` as the update input — it would let a caller write
`createdAt` and would make "clear this field" indistinguishable from "leave it alone".

**Section and shortcut creation carry an optional insertion position.** Both write inputs use
the shared `PositionSchema`, so a browser request and an MCP call can ask for the same place
without a transport-specific field or a second move operation. The existing combined canvas
order for sections and shortcuts on a canonical page remains the ordering base
([decision](../../decisions/2026-09-home-orders-sections-and-shortcuts-together.md)); the
optional insertion behavior follows the approved direct-editing direction
([decision](../../decisions/2026-09-direct-canvas-editing-direction.md)), with the create-position
rule recorded in [contextual insertion names its position](../../decisions/2026-09-contextual-insertion-names-its-position.md).
The domain applies it as part of creation.

**`Project` is a discriminated union on `kind`** (`root` | `subproject`) since 25.1, so a
workspace and a unit of work differ by what the parser enforces rather than by what each
call site remembers ([decision](../../decisions/2026-09-project-workspaces-and-subproject-work-units.md)).

**Section capabilities are one map in contracts, not a registry entry in the web app.**
Which section types own rows is needed by the domain (cascade on removal) and by the UI
(registry `kind`), and what removing a type could leave worth recovering is needed by the
Archive projection, so `SECTION_CAPABILITIES` sits below all of them and `SECTION_OWNERSHIP`
is derived from it ([ownership](../../decisions/2026-09-sections-own-their-data.md),
[recovery](../../decisions/2026-09-content-oriented-archive-policy.md)). The cost: every
registered type declares a capability, which `registry.spec.ts` enforces. An undeclared type
is *unknown*, never disposable. The capability is a declaration, not a verdict — the domain
combines it with the content that actually remains. Config recovery declares a non-empty
`proseKey`: `markdown` for Markdown, the only config-recovery type. Recovery and history labels need
that name, and the registry checks it against the folder's default config
([Markdown decision](../../decisions/2026-10-markdown-source-and-rendering.md)).

**Section names are derived, with an optional stored override.** `nameOf` over the
`type` string plus a one-entry display-name table; `title` is optional
([decision](../../decisions/2026-09-a-section-has-a-name.md)).

**An untitled shortcut names its source's owner.** `shortcutNameOf` supplies the same pure
rule to web and domain: a chosen title stays alone, while an untitled source adds its owning
project in parentheses. It derives text from existing identity, with no shape or stored-name
change ([decision](../../decisions/2026-10-untitled-shortcut-sources-name-their-owner.md)).

**Section config is an object replaced whole, opaque unless its type declares a schema.** Only
Markdown declares one, because agents write it: `SECTION_CONFIG_SCHEMAS` lets the domain refuse a
malformed config for every caller rather than store a section no one can edit. Other types' configs
stay opaque to everything but their own folder
([ownership](../../decisions/2026-08-section-config-ownership.md),
[validation](../../decisions/2026-10-section-config-validated-on-write.md)).

**Edit Undo records a field footprint, not a whole snapshot.** Title, config, collapse and span
are the only explicit settings fields; config is still one structural replacement. A move stores
combined neighbours, and an add stores only the created section needed for a safe non-cascading
delete, plus the placement Redo returns it to. The public receipt exposes only ids, the operation
and the history's revision, so transport clients cannot steer an inverse
([decision](../../decisions/2026-09-section-edit-undo-boundaries.md)).

**A history's cursor is an order value, and every shape a client sees is snapshot-free.** The cursor
cannot dangle when an action is pruned, the summary is strict all the way down, and a refusal
always carries the current summary so a stale caller reconciles without a second read
([scope](../../decisions/2026-09-operation-history-scope.md),
[retention](../../decisions/2026-09-operation-history-retention.md)).

**Task and reflection history uses typed footprints and transport-light result modules.** Row
creates capture their complete entity and any implicit container; updates capture only changed
fields and structural effects; archive and restore capture their exact affected rows. Public write
envelopes and history cursor shapes are kept in `row-write-result.ts` and
`operation-history-public.ts`, apart from executable payloads, so a browser type import does not
drag the inverse graph into its bundle
([decision](../../decisions/2026-09-row-operation-history.md)).

**A Restore payload is an exact footprint, and a shortcut payload holds no source.** `section.restore`
captures the markers, generation, old position and committed placement of one Restore plus only the
rows it revived, so an inverse can never recompute a cascade and absorb someone else's work. Each of the four
shortcut payloads names the **destination** project, which is both where the action belongs and what
`operationProjectOf` has to answer without a repository read; add and remove also capture the whole
placement record their inverses must recreate, while update and move name it by id. Nothing of the
source appears in any of them, so a source edit is not a placement conflict. `shortcut-write-result.ts` keeps the
transport envelopes out of that module for the same reason `row-write-result.ts` does
([decision](../../decisions/2026-09-section-restore-and-shortcut-history.md)).

**An optional-page payload is confined to the three kinds a toggle can name.** `page.add` captures
the created record whole because its Redo recreates the same id and `createdAt`; `page.update` carries
two distinct booleans, so a payload cannot describe a toggle that changed nothing. Home and a work
canvas are refused by both, because `validateDocumentIntegrity` requires them and no service can
create or disable one — a payload that could name one would describe an inverse that leaves the
document invalid. `page-write-result.ts` keeps the transport envelope out of that module for the same
reason `shortcut-write-result.ts` does
([decision](../../decisions/2026-09-optional-page-operation-history.md)).

**An existing project's payload is its changed fields, owned by the subject.** One service commit
writes every project field, so one shape covers update, archive and reactivation; the `type` only
records which way the status crossed the archive boundary, because the label and the history
executor's archived-subject exception depend on it. `projectId` is the subject and never its root, so
a reparent that changes the root never moves the action between histories. A payload records only
what moved — a no-op records nothing — and records `status` and `completedAt` independently:
the service derives the time from the status but its own normalization does not always move them
together, and a payload rule that assumed it did threw inside ordinary writes.
`archivedThroughout` is the single fact the footprint cannot otherwise carry: the status did not
change, so it is not recorded, yet it decides whether the step may run while the project is archived
([decision](../../decisions/2026-09-project-update-operation-history.md)).

**Activity owns historical display identity.** A task or reflection Add can be undone safely
without keeping a canonical tombstone: its earlier events retain a validated target label and
owning project/root context, but no executable inverse
([decision](../../decisions/2026-09-historical-activity-identity.md)).

**`ActivityAction` is an open `entity.verb` string**, not an enum: §57 names no action
list and every slice adds verbs. `LiveEvent.type` reuses it so a frame is the
announcement of the activity record that was just written, not a parallel type.

**Local data is disposable.** `SCHEMA_VERSION` is 6; older versions and retired types are
refused with reset/reseed guidance. Seed builders follow the current contracts. The earlier
conversion pipeline has been deleted rather than extended
([decision](../../decisions/2026-10-prototype-data-is-disposable.md)).

**A retired type is a named exception, not a closed set.** `RETIRED_SECTION_TYPES` names the two
types nothing may create or store any more, so the domain and the store refuse it with the same
list while `type` stays open for new types
([decision](../../decisions/2026-10-schema-version-6-markdown-conversion.md)).

**A setup says how to authenticate; the client never infers a mode.** `AgentConnectionSetup.auth`
is `bearer` (with the token) or `oauth` (no token to show), so the connect dialog renders what it
is given and no client reads a host mode (Slice 87,
[decision](../../decisions/2026-12-agents-connect-to-a-per-connection-url.md)).

## Consequences

- A shape change is one edit plus the type errors it produces; nothing can be forgotten
  silently. A malformed seed fails its test before it can surprise a session.
- The MCP registry's input schemas are exactly the inputs the host validates — an agent
  and a person cannot be told different rules.
- Everything else in the repository depends on this package, so it must stay free of
  everything else: zod is its only dependency, and it stays that way.

## Decisions that shape this system

- [The Sub-Projects section is retired; Work is the hierarchy surface](../../decisions/2026-10-retiring-the-sub-projects-section.md)

- [Markdown stores source and declares its prose key](../../decisions/2026-10-markdown-source-and-rendering.md) — capability metadata names the source key while its shape stays in the section folder.

- [A Markdown section's config is validated on every write](../../decisions/2026-10-section-config-validated-on-write.md) — `MarkdownConfigSchema`, `SECTION_CONFIG_SCHEMAS`, `sectionConfigRefusal`.

- [Schema version 6 converts Rich Text to Markdown and retires it](../../decisions/2026-10-schema-version-6-markdown-conversion.md) — `SCHEMA_VERSION = 6`, `RETIRED_SECTION_TYPES`, no Rich Text capability.

- [Actionable Archive and archived-project recovery](../../decisions/2026-09-actionable-archive-and-archived-projects.md) — parsed read results distinguish current structural readiness from meaningful section content.

- [Persona contract fields](../../decisions/2026-08-persona-contract-fields.md)
- [Project statuses, milestone statuses, task priorities](../../decisions/2026-08-status-and-priority-value-sets.md)
- [A date-only task due date is stored at UTC end-of-day](../../decisions/2026-08-task-date-only-due-time.md)
- [A section config is an object at rest, replaced whole on write](../../decisions/2026-08-section-config-ownership.md)
- [What an `Identity` is, and where it comes from](../../decisions/2026-08-identity-contract-and-me-route.md)
- [Agents connect to a per-connection URL](../../decisions/2026-12-agents-connect-to-a-per-connection-url.md) — `AgentConnectionSetup.auth`
- [What `ActivityEvent.summary` is for, and what it is not](../../decisions/2026-08-activity-summary-ownership.md)
- [Container sections own their rows; view sections own nothing](../../decisions/2026-09-sections-own-their-data.md) — `sectionId`, `SECTION_OWNERSHIP`
- [A section has a name, and the default is derived rather than stored](../../decisions/2026-09-a-section-has-a-name.md) — `nameOf`, `title`
- [Home orders sections and shortcuts together](../../decisions/2026-09-home-orders-sections-and-shortcuts-together.md) — one combined index space for sections and shortcuts
- [A workstream's Work canvas takes shortcuts the way a root's Home does](../../decisions/2026-10-work-canvas-shortcut-destinations.md) — `SectionShortcut.pageId` names a canonical page, Home or Work; no schema change
- [Direct canvas editing is the next development direction](../../decisions/2026-09-direct-canvas-editing-direction.md) — accepted contextual insertion
- [A root project is a workspace with pages; a subproject is a unit of work](../../decisions/2026-09-project-workspaces-and-subproject-work-units.md) — `kind`, `ProjectPage`, schema v3
- [A section removal commits one scoped, expiring Undo record](../../decisions/2026-09-section-removal-undo-records.md) — `undo.ts` removal payload (records became history actions in Slice 35)
- [Undo and Redo follow one history per exact actor, per owning project](../../decisions/2026-09-operation-history-scope.md) — `operation-history.ts`
- [One explicit write is one history action, kept for 24 hours and at most 50 per history](../../decisions/2026-09-operation-history-retention.md) — cursor, revision and state shapes
- [Applied-state checks and an archive generation replace supersession; unrepairable actions retire](../../decisions/2026-09-operation-history-retired-actions.md) — `ProjectSection.archiveGeneration`, `retired`, the conflict vocabulary
- [Schema version 4 converted explicitly and froze the v3 → v4 step](../../decisions/2026-09-schema-version-4-conversion.md) — historical cutover; converter removed in Slice 66
- [Task and reflection writes join operation history](../../decisions/2026-09-row-operation-history.md) — typed row payloads and `{ task|reflection, operation }` results
- [Activity identity survives removal of its task or reflection](../../decisions/2026-09-historical-activity-identity.md) — required captured context
- [Schema version 5 converts Activity identity explicitly](../../decisions/2026-09-schema-version-5-conversion.md) — historical cutover; converter removed in Slice 66
- [Undo and Redo advertise their stored operation family's grant](../../decisions/2026-09-operation-family-permissions.md) — the shared static/family declaration
- [Disposable removal and immediate canvas Undo](../../decisions/2026-09-disposable-removal-and-immediate-undo.md) — compatible removal disposition, exact-owner repeat receipt, typed repair steps
- [A recorded Restore is a new action, and a shortcut action owns only its placement](../../decisions/2026-09-section-restore-and-shortcut-history.md) — `section-restore-history.ts`, `shortcut-history.ts`, `shortcut-write-result.ts` and the fourth operation family
- [Undoing a first enable deletes the page it created; undoing a toggle moves one boolean](../../decisions/2026-09-optional-page-operation-history.md) — `page-history.ts`, `page-write-result.ts`, the `page` conflict entity kind and the fifth operation family
- [An existing project's writes are one action family](../../decisions/2026-09-project-update-operation-history.md) — `project-history.ts`, `project-write-result.ts`, the `project` conflict entity kind and the sixth operation family
- [Project creation belongs to the created project's history and can be recovered at its URL](../../decisions/2026-09-project-creation-history.md) — `project.add`, its canonical page and absence anchors
- [The project header offers Undo and Redo of the displayed project's history](../../decisions/2026-09-project-header-history-controls.md) — each summary entry carries its own `blockedBy`
- [On-demand loading: what may leave the initial bundle, and how it is prefetched](../../decisions/2026-11-on-demand-loading-and-prefetch.md) — the schemas import Zod as a namespace, so the web bundle drops its locales

## Spec sections

§11 shared contracts · §14 local storage and the document · §25 widget model · §26–§27
pages and ownership · §33 task model · §35 milestones · §36 reflections · §52 agent
connections · §57 activity events · §62 the live frame.

**Archive section entries carry recovery metadata, optionally.** `ProjectArchiveSectionItem.recovery`
is a discriminated union (`owned-content` with a positive `contentCount` and a `separateRestoreCount` no larger than it, `config`, `unknown`),
beside the unchanged exact `cascadeCount`. Optional so older fixtures parse; the domain emits it
on every section entry. Stored sections and `SCHEMA_VERSION` are untouched
([decision](../../decisions/2026-09-content-oriented-archive-policy.md)).

**A removal result can describe a deleted section.** `SectionRemovalResult.section` is the final archived-shaped operation result, not a guarantee that the row remains stored. The removal payload records the disposition so Undo recreates only a section that this operation deleted, and Redo deletes it again.

**A removal also states whether Archive will list it.** `SectionRemovalResult.archiveListed` is the domain's own `sectionRecoveryOf` verdict, required on every result. It is deliberately not `disposition`: a section kept only because a shortcut or an archived row still names it is retained *and* absent from Archive, so a surface offering an Archive route on the disposition sends someone to a page with no entry for their section ([decision](../../decisions/2026-09-recovery-routes-name-what-is-actually-there.md)).

**New removal requests do not choose a row policy.** A strict empty input prevents callers from silently sending retired fields; the stored version-1 union keeps its policy field only to execute already-recorded reassign actions ([decision](../../decisions/2026-09-one-step-section-removal-and-task-delete.md)).

**A conflict only ever describes a change outside the caller's history.** Under a cursor the caller's own later change is reached by undoing it first (`history_not_next`), so Slice 35 removed the `superseded` problem, `supersededBy` and the "use the later receipt" steps; a changed value someone else wrote gets `change-by-hand` or `change-by-hand-or-archive`, and a permanently unsatisfiable action retires ([decision](../../decisions/2026-09-operation-history-retired-actions.md)).


Slice 77 keeps navigation identity in contracts and routes in the web, following [rows open their canonical owner](../../decisions/2026-10-rows-open-their-canonical-owner.md).

Slice 78 makes the dashboard context's `dailyDigest` nullable, so a failed provider loses only the digest and carries no reason over the wire, following [a failure speaks product words](../../decisions/2026-10-failures-speak-product-words.md).

Slice 88 adds the agent-written digest as data, not as a provider: `DailyDigestSchema`, a `digest.write` grant and a `dailyDigests` collection that defaults to empty, so no `SCHEMA_VERSION` bump, following [agents write the daily digest](../../decisions/2026-12-agents-write-the-daily-digest.md).

Slice 89 — [Named pages in one project tree](../../decisions/2026-12-named-project-pages.md).
