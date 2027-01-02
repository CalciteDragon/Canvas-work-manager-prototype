<!-- plan id="102" status="active" summary="Save Markdown after an editing pause with guarded writes, status and retained drafts" -->
# Slice 102 - Calva chunk 2: Markdown autosave

## Goal

An actively edited Markdown section saves after an idle pause, without closing the editor, silently replacing external edits, or dropping a later draft.

## Spec sections

§30 (Markdown source and authoring), §31 (section frame), §26 (project history), §11 (shared contracts), §12 (domain rules), §24/§63 (feedback), §45 (domain clock). Owner's current Calva Backlog minor UI/UX note explicitly asks for auto save markdown edits; this supersedes the earlier no-autosave authoring choice but not draft recovery, explicit Save, scope/permission or history rules.

## Build / Done when

- After 1,000 ms without a new input, a changed and writable Markdown draft attempts one guarded save. No write for unchanged content, reopened draft until edited, read-only/unreadable section, stale identity, or detected external change. A composition session (IME) restarts debounce only after it ends, never while the user is composing. Auto save remains in editor, keeps source/preview focus, shows truthful Unsaved changes, Saving, Saved, or failure/conflict state.
- Use existing configuration update path with an optional strict guard: captured section identity (id, owner/page, creation timestamp, removal generation) and exact observed config. Domain checks guard inside the existing serialized unit of work before applying write or history; a guard without config is refused. Unrelated title/width/collapse changes do not invalidate a guard. Reject stale config/identity, archived/unauthorized writes. No stored schema change; existing unguarded callers unchanged.
- Keep at most one write per editor in flight; typing during auto save is allowed. Acknowledgement advances only the saved snapshot/base; a newer draft remains dirty and queues one later idle save, not a stale overwrite. Explicit Save closes on success and waits for that action, retaining existing replacement notice when another editor is observed. It also uses a guarded current snapshot, so unseen competing changes refuse rather than silently overwrite.
- A refusal or transient failure pauses autosave, shows inline failure, and leaves text intact; explicit Save is the retry, requiring visible replacement notice before overriding observed conflicting text. A guarded stale response produces a clear conflict message rather than retrying in a loop. No racing save retry without user's edit/decision.
- Rename Cancel's visible button to Close; it preserves only an unsaved draft in the existing session-only store, never rolls back acknowledged autosaves. Explicit Save commits immediately and closes. Navigation, collapse/removal, Close before the idle timer cancel any *unsent* write; session draft returns on Edit (Discard draft stays available), not across reload/reseed/persona change. In-flight writes may finish; an acknowledgement must remove just the identical kept draft, or rebase a later kept draft, never erase later text or another generation's draft. A unique editor session token (separate from the seed generation) guards the kept draft ownership; response from an older session cannot mutate a newer session's kept text even if strings match. No new write after component destruction. While an automatic write is in flight, typing and Preview remain available, but Save and Close wait for settlement; navigating can still unmount and retain newer text. The guard cannot distinguish an already-sent request arriving after a synthetic reseed that recreated the identical identity/config; the session generation prevents new timers and old acknowledgements, not a server-side seed epoch. Ready/preview focus and keyboard behavior unchanged.
- Successful autosaves use normal undo history (one step per distinct committed idle snapshot, no history for no-op/failure). No change to MCP permissions or existing explicit unguarded update semantics. No fonts/style picker, emoji, new page icon, or other backlog work.

## Acceptance check

1. Desktop and phone synthetic seed: open editor, type a draft, wait for Saved without clicking Save, edit while a slow save runs, wait for latest Saved, reload and verify only the latest text. Explicit Save commits instantly and closes. Close before timer retains draft only; Close after save doesn't undo it. Verify Preview and keyboard focus.
2. Simulate concurrent external write (including write arriving between client observation and server mutation). Refuse stale guard and preserve external source. Draft remains, visible conflict/inline error, no extra or false undo action. User can manually save explicitly once the observed replacement is shown, or keep/discard unsaved draft.
3. Network failure/permission/read-only/unreadable/archive, navigation/collapse/reseed/stale identity, and in-flight save then destruction do not lose draft or run a silent stale write. Retained draft is session-only as before; user must wait for Saved before reload to guarantee persistence.
4. Tests first: focused contract/domain/UI and real browser flows, pnpm test/lint/docs check, affected browser regression, before/after visual evidence. Publish reviewed-candidate branch only, no main/Render changes.

## File-level change list

- packages/contracts/src/inputs.ts + tests: optional checked SectionConfigWriteGuardSchema and refusal-details discriminator; shared identity/config type and capture helper, exported through contracts index. Existing stored shapes unchanged.
- packages/domain/src/section-service.ts + section-service.test.ts, as needed: validate snapshot identity/config before any guarded patch, with typed details. Use existing sameValue equality and unit of work. No persisted guard or change in history records.
- packages/mcp-tools/src/tools/sections.ts and contract test if necessary: shared optional guard accepted, old callers unchanged; describe optional behavior.
- apps/web/src/app/features/projects/sections/section-contract.ts, section-frame/project-section-frame.ts, project-canvas.ts, project-page-store.ts and existing spec as applicable: thread optional guard through stable callback; translate specific domain refusal to UI failure without swallowing unrelated errors.
- apps/web/src/app/core/gateway/testing/fake-gateway.ts: model guarded input and never mix guard into section record.
- apps/web/src/app/features/projects/sections/markdown/markdown-section-body.ts/.html/.spec.ts; markdown-source-editor.ts/.html/.scss/.spec.ts; markdown-draft-store.ts/.spec.ts: idle timer, serial save snapshots, typed guard/failure, status and editable in-flight draft, Close/recovery/acknowledgement, keyboard and focus.
- apps/e2e/markdown-autosave.spec.ts, existing Markdown/browser spec assertions only where behavior changes (no weakened safety checks).
- docs architecture web/projects, domain, contracts, mcp-tools; spec §30 and decision 2026-10-markdown-source-and-rendering.md append dated note; docs roadmap active plan/progress. Update only implemented behavior.

## Test plan (first)

- Guard accept; stale config, mismatch identity/generation, archived/permission refusal; same config no-op and history unchanged; unguarded explicit updates unchanged.
- Editor idle timer exactly one per burst, no-op/reverted before timer, status accurate, not closed; typing while inflight, latest snapshot after old ack, no overlap; failure no retry loop and explicit retry; external update before debounce and stale guard after debounce; read-only/unreadable/reseed/nav/collapse; Close/Save focus and draft retained after destruction.
- Reopen before earlier save completion; kept draft acknowledgement removes/rebases only the saved session's own snapshot, never another session (including same text ABA); test composition pauses, Preview caption after acknowledged save, delayed own echo vs true external update, blocked Save/Close while auto-save pending.
- E2E normal root Markdown desktop/phone save + reload, typing while delayed PATCH, failure case, synthetic concurrent update before guarded PATCH, Close/recover, keyboard action and history observations.

## Boundaries touched

Components depend on gateway interface callbacks; no HTTP in component. Domain uses existing unit of work/checked contracts, no persistence or transport coupling. Use optional write input; data schema version and history unchanged. Design tokens only. No production, deployment or approval mutation.

## Explicit non-goals

No font or toolbar decision, emoji/page icon, rich text, collaborative merging, browser persistent storage, new undo grouping, automatic write after component is destroyed, production data or deploy.

## Open questions

None blocking: the existing explicit Save and kept-draft semantics guide the behavior; user can review visual candidate. Debounce 1 second and close retains only unsaved draft (rather than claiming that already persisted edits are discarded).

## Revisions

- Round 1: review found IME partial composition, late acknowledgement ownership, synthetic reseed identity collision, and delayed live refresh/acknowledgement status issues. Added composition handling, session ownership token, explicit no-server-epoch limitation, real delayed/competing write tests, and precise pending controls.

- Round 2: review found no substantive blocker. Explicit manual replacement is itself guarded against the exact observed source, and unrelated metadata does not invalidate the guard.

- Implementation review reproduced two lost-revert variants after acknowledgement but before the canvas's own echo, in addition to the earlier in-flight revert: use the acknowledged base/guard for unchanged Save and draft recovery until the canvas catches up. Latched observed conflicts until explicit Save/Discard rather than resuming after an external ABA. A guard refusal disproves an awaited echo, so retry observes and guards the current source; even matching stale text is conditionally confirmed before closing.

## Outcome

**Deliverables:** Guarded one-second idle Markdown saves with visible status, uninterrupted typing/Preview, immediate explicit Save and session-only Close/navigation draft recovery. Host comparison includes observed identity, removal generation, and exact config inside existing transaction; guard refusal pauses autosave and refreshes the canvas. Normal history remains one step per changed committed snapshot. No persisted schema or permissions changed.

**Verification:** Contract/domain tests were written first and reproduced the stale-config overwrite; editor tests reproduced absent autosave, in-flight revert loss, acknowledgement-before-echo revert loss and stale-echo retry. All fixed. Independent implementation review iterated to no remaining substantive blocker. Full workspace final unit suite 4,462 Vitest tests passed; script test 8 passed/1 skipped; lint and 416-doc check (19 folders) passed. Affected actual Chromium suite 103/103 passed across eight specs: six new autosave journeys including desktop/375×812 phone and reload, slow save/continued typing, concurrent external replacement refusal, failure/retry, immediate in-app navigation; plus existing editor/undo, narrow/phone, archive and MCP paths. Full browser suite and a physical phone were not run.

**Deliberate limits:** The current app session keeps unsent edits, not browser-durable storage. An unacknowledged draft can be lost on reload or closing the tab. No new automatic write on destruction. Already-sent synthetic writes cannot distinguish an identical reseed incarnation without a server epoch. Close never advertises undoing acknowledged saves. External conflicts remain paused until explicit action; no retry loop. Fonts/formatting and emoji/page icons remain outside this slice.

**Review and release:** Candidate only on dev/chunk-2-markdown-autosave, based on main 26b1e77074d9f73cf35c9fd0cf42d2df2353817d. User visual acceptance required before any main merge. No production data, PR, merge or deployment from this slice. The plan remains active until review/merge.

**Documentation:** Updated §30 and the existing Markdown authoring decision, web projects architecture, shared contract/domain and MCP update descriptions; regenerated board. No unrelated roadmap records changed.
