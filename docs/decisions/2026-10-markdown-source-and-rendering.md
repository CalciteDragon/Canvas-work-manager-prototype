# Markdown stores source and renders safely

## Question

How should Markdown coexist with Rich Text in Stage C1 without persisting generated HTML or silently overwriting unreadable content?

## Options tested

markdown-it 15 with HTML disabled versus a parser requiring a separate sanitizer; a deferred body versus eager parser loading; scoped unencapsulated styles versus emulated styles that cannot reach innerHTML. Renderer, config, capability and callback tests ran. The full editor remains pending at the active plan’s mandatory budget gate.

## What we learned

The renderer escapes raw HTML, disables images and keeps unsafe-link validation, with Angular sanitization as a second layer. Headings shift beneath the frame title, links open with noopener/noreferrer and table alignment becomes classes. Contracts can declare a prose key without owning its editor schema; domain recovery and history labels use that key without parsing Markdown. The early production build measured 1,052.60 kB against the unchanged 1,050 kB ceiling, despite placing the parser/body in a 117.80 kB lazy chunk.

## Current decision

Source lives in config.markdown. The folder distinguishes empty, exact string source and unreadable config; unknown content stays recoverable. ViewEncapsulation.None is scoped under .markdown-renderer rather than using ::ng-deep. Rich Text remains registered and schema version 5 remains. Markdown-only history updates say Edited Markdown; existing Rich Text wording stays.

Implementation is paused at the bundle gate; Save/Cancel/Preview authoring and its draft/focus guarantees are still requirements in [Slice 62](../roadmap/completed/62-markdown-section.md), not delivered behavior. No ceiling increase is approved. The shell’s escaped source placeholder accepts a small loading layout shift.

## Confidence

High for the tested renderer and domain policy; pending integrated checks and real use for authoring and the final bundle strategy.

## Revisit when

The user resolves the bundle gate, the remaining editor is delivered, or real use identifies dialect or draft friction. C2 separately converts Rich Text content and history.


**Amended, 2026-10-02 — approved bundle remedy and authoring.** The user approved deferring
DevPanelControls inside its existing eager dialog. The early build now totals 1,032,388
initial bytes, with controls/store/layout and Markdown parser/body lazy; the 1,050,000-byte
ceiling stays unchanged. Authoring now has a fresh draft per Edit, Source/Preview, explicit
Save/Cancel and awaited whole-config replacement. Unchanged Save and Cancel write nothing;
refused Save retains the draft. Pending blocks repeated actions and source edits. Live updates
keep the draft and announce replacement; unreadable config blocks Save even mid-session.
The shell accepts a brief escaped source placeholder on first load. C2 still owns migration.

The dialect is markdown-it’s default block/inline syntax, tables and strikethrough, with
HTML, images, linkification and typography disabled. Markdown-it was chosen over marked
for its built-in HTML escaping and unsafe-link validation; Angular still sanitizes output.
Save replaces the latest source rather than merging concurrent edits. There is no autosave
or Escape dismissal. Navigation, reload, frame collapse and removal destroy an unsaved
session; section.updated keeps it. A mid-session read-only change also blocks Save and
keeps the draft available to copy or Cancel.

**Amended, 2026-10-02 — Slice 63 delivers C2.** Rich Text content and history are converted to Markdown at schema version 6 and Rich Text is retired; see [Schema version 6 converts Rich Text to Markdown and retires it](2026-10-schema-version-6-markdown-conversion.md). Converted prose is escaped source, so the shell placeholder strips backslash escapes and the space, tab and CR references before the body renders, and an unreadable config that still holds a `markdown` string renders it read-only above the guidance note.

**Amended, 2026-10-02 — Slice 64.** The unreadable state no longer carries or renders prose beside
an extra key. Every write refuses such a config and the converter drops extras, so only a hand edit
or history replaying pre-Slice-64 state reaches it, and it shows the guidance note alone
([decision](2026-10-section-config-validated-on-write.md)). Save stays blocked.

**Amended, 2026-11-04 — Slice 79 step 10: the draft is kept (L3-012, W4-031).** The user chose to
keep drafts. Navigation, frame collapse and removal no longer destroy an unsaved session, and
Cancel no longer drops a changed draft: an in-memory store keeps `{ draft, base }` per section for
the app session, and the next Edit opens with it, saying "Your unsaved draft is back." with
**Discard draft**, which returns the editor to the saved text. `base` is the source the draft
started from, so a draft reopened over an agent's change still shows the "changed elsewhere"
notice. A successful Save forgets the draft. A reload, reseed or persona switch forgets every
draft; there is no `sessionStorage`, no autosave and no navigation guard. A read-only change
mid-session still blocks Save, and its Cancel now keeps the draft. Preview gains a visible
"Unsaved preview" caption. §30 is corrected to match.

**Amended, 2026-12-04 — Slice 81.1: opening the editor brings it into view (Gate 1 W2-022).** Edit replaces the
rendered body with the editor in place, and focusing a textarea that is already partly visible scrolls nothing, so
on a 375×600 phone Save opened below the fold (y=654–698). The editor's `ready` now calls `reveal()`: it focuses the
source without the browser's own scroll, then asks the editor's host to `scrollIntoView({ block: 'nearest' })`, so
the whole editor (any note, the textarea and its actions) comes into the scrollport by the least movement and nothing
moves when it is already in view. With no `behavior` the jump is instant, so reduced motion needs nothing more.
Preview's return to the source only focuses it. An on-screen keyboard's height is not accounted for. §30 notes it.

**Amended, 2026-12-05 (Slice 81.1 Gate 2).** The user passed Gate 2, which confirms the reveal on open and closes Gate 1 W2-022. Real use at 375×600 and 320×568 touch: Save ends on the viewport's bottom edge after the tap, and a typed paragraph saves ([Slice 81.1](../roadmap/completed/81.1-dashboard-and-archive-layouts.md), `note-2026-12-05-002`).

**Amended, 2027-01-01 — Slice 102: idle autosave.** The owner's later Calva Backlog note explicitly asks
for automatic saving of Markdown edits. Keep the source editor and the prior session draft safety:
typing starts a one-second idle debounce (after IME composition), not a write on every keypress.
Each config save is conditional on observed section identity and source; domain checks inside its
existing serialized unit, so conflicting or archived source refuses without history. Autosave
pauses if the source changed or the write failed, shows inline feedback and keeps text. Explicit
Save remains an immediate commit/close, including an intentional replacement of the currently
observed external source, guarded against a further unseen change. During automatic saves
typing/Preview remain available; Save and Close wait. Acknowledging one snapshot does not
overwrite later text; newer draft is queued separately. Each committed snapshot records the
existing undo action. Close (formerly Cancel) retains only unsaved text in this session; previously
acknowledged edits remain saved, not discarded. Navigation and collapse cancel unsent timers
and keep draft; late acknowledgement only acts on the same owner and seed generation. Reload
before Saved may forget unacknowledged text, as the earlier session-only decision still applies.
No new browser storage, schema migration or font/style/emoji feature. The prototype's coincidental
identical seed recreation is not distinguished by a server epoch from an already-sent request;
hosted mode exposes no reseed route.
