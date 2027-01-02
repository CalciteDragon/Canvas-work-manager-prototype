<!-- plan id="103" status="active" summary="Choose or clear existing project icons from the details dialog" -->
# Slice 103 - Calva chunk 2: project and page emoji picker

## Goal

Give users a searchable emoji picker in the existing Edit details dialog for a project, a user-created page or work item, with explicit Save and normal Undo.

## Spec sections

§26 project identity/header and Details, §21 control primitives, §23 navigation, §24/§63 failure feedback, §78 user decision. Calva Development Backlog note explicitly asks "emoji picker for pages and projects." Current app's Add page creates a basePage project record; it already carries the existing optional icon string as do roots and work items. Built-in Home/Todos/Reflections pages are fixed app navigation, not user-created named pages. No new stored or wire field.

## Build / Done when

- Add an Icon row to the existing details form for root, base page and work item. Show current emoji and the existing kind-specific fallback when unset. Open one inline picker within that native modal, not a second modal. A small local catalogue of common emoji is categorized and searchable by names/aliases/emoji text; accept a pasted or native-keyboard emoji outside the set only when it is one RGI-standard emoji sequence (including flags, ZWJ sequences and keycaps; older engines accept listed choices only). Nothing is fetched from a third-party service and no dependency is added. Keep existing custom icon values visible even if not in the catalogue.
- Palette controls are native labelled buttons with selected state, shared control classes, 44px touch targets, responsive grid, bounded vertical scroll, explicit empty-search note. Search has accessible label, Escape closes only the picker and returns focus to its opener; selection/default also restores focus. Enter in search does not submit Details; Enter in custom field chooses its valid value only. Scrolling can reveal the last item on a phone; no off-screen horizontal overflow or accidental form submit.
- Choosing or clearing only changes the details draft. Existing Save sends one changed-only patch (icon string or null clear) through existing gateway and history. Cancel/Discard confirmation includes changed icon; unchanged save writes nothing; failure keeps icon draft and reverts optimistic project paint. Untouched icon follows external live updates; dirty icon remains intentional draft. No change to other details fields or ownership/grants.
- Persisted icon updates existing project header and sidebar for the exact project/base page/work item and survives reload; normal history icon edit and undo/redo restore previous/default. Use existing decorative glyph treatment outside picker. Archived/readonly behavior unchanged; don't create an alternate write path.

## Acceptance check

1. Desktop and 375×812 touch: open More > Edit details > Choose emoji, search and select; icon preview changes but server stays unchanged until Save. Save renders chosen emoji in header and sidebar after reload, history step normal; Undo restores original and Redo restores selection. Default clears stored field and reuses exact existing fallback.
2. User-created page and work item use same picker and their own icon, no parent or built-in navigation write. Same-value selection is no-op. Cancel/discard and save error do not silently persist; failed patch draft stays in modal and retry succeeds.
3. Search/categories/custom single-grapheme validation, Escape and focus, keyboard Enter, touch scrolling last option and buttons, desktop and phone bounds. No added work on font/style, built-in page schema or create dialogs.
4. TDD, full unit/lint/docs and affected browser regression, independently review diff. Before/after actual desktop/phone screenshots in private PDF. New dev branch only; no PR, main merge or deploy until owner report pass.

## File-level change list

- apps/web/src/app/features/projects/project-emoji-picker.{ts,html,scss,spec.ts}: local palette, search/custom selection, native controls, focus and responsive layout. No gateway or persistence.
- apps/web/src/app/features/projects/project-details-dialog.{ts,html,scss,spec.ts}: icon draft, existing partial patch, live refresh, no-op/close/failure, label.
- apps/web/src/app/features/projects/project-header.ts, project-workspace-shell.ts, project-workspace-store.ts and store spec: extend awaited Details patch to existing icon field; optimistic paint/clear and icon-only failure wording.
- apps/e2e/project-emoji-picker.spec.ts: normal user journeys, actual touch/keyboard/history/failure. Existing affected specs only if necessary, do not weaken unrelated behavior.
- spec §26, docs/architecture/web/projects files, existing app-icon decision append dated amendment, active roadmap/progress. No contracts/domain/schema/deps.

## Test plan (first)

- Picker: open/close focus, filter by label/alias/glyph, empty case, selection/default output only, custom flags/ZWJ/keycap accepted; invalid/multiple graphemes refused, Enter prevents outer form, pending blocks, Escape doesn't close parent.
- Details: icon-only patch, unchanged no write, null clear, combined patch, dirty Cancel confirmation, failure retention, live untouched/dirty refresh, existing page/work item fallback.
- Store: optimistic icon write and null clear, correct failure wording/rollback, normal existing receipt.
- Browser: desktop and mobile actual root selection, no write pre-Save, reload and Undo/Redo; keyboard and Cancel/failure retry; base page and work item; touch scroll, responsive containment, default and custom icon.

## Boundaries touched

Components only use existing callback/gateway. Domain, API, MCP and project history contracts already support optional icon and null clearing; no new writes outside normal Details path. Existing design tokens and shared primitives. User emoji remain content; structural navigation marks remain monochrome.

## Explicit non-goals

Actual font/typeface/Markdown toolbar decision, new project/page creation forms, built-in Home/Todos/Reflections icon field, user font/skin tone preference persistence, complete Unicode catalogue dependency/remote fetch, production data and deployment.

## Open questions

Existing Details form is the explicit, discoverable commit path. A curated searchable common emoji list plus native/pasted single emoji supports other RGI-standard emoji on current engines without introducing a provider or framework. Built-in navigation page icon customization is outside the user-created-page scope unless separately requested.

## Revisions

- Round 1: no scope blocker. Explicitly avoid LiftStack/nested modal; Escape closes picker first even after focus leaves it. Validate full standardized emoji sequences and reject lone components/malformed ZWJ; preserve legacy values. Pending UI and failure retain draft, live header/sidebar update before reload, actual touch scroll and focus included.

- Round 2: independent implementation review found composing Enter/Escape could submit or dismiss and custom icons lacked distinguishable accessible names. Added regression tests (two expected failures, then green) and guarded composing events, exposed custom accessible name, documented compatibility.

## Outcome

Candidate implemented; pending owner visual review and approval. No main merge or deployment.

- 4,493 workspace Vitest tests passed; scripts 8 passed / 1 existing skipped. Focused picker/Details/store: 128/128. Full lint/type/design-token/docs checks passed (417 documents, 19 system folders). Hosted build passed with existing initial bundle/project-canvas size warnings.
- Four new real browser journeys passed twice. Chromium 151.0.7922.34; desktop and 375×812 touch, root/page/work item isolation, search/custom/default, draft-only selection, persistence, immediate header and sidebar, reload, undo/redo, Cancel, 503 rollback and retry, keyboard and actual touch swipe. Phone palette scrolled 0→702px (260px viewport / 962px content) to a hit-tested 53×44px last tile; choosing it closed the picker, Save persisted the icon, reload retained it.
- Affected browser run: 138/146 passed initially. All eight failures reproduced independently on exact released main `42a85e2498edf2e9b6b6456ab6367f7b40f94087`. Four were stale Archive focus expectations left by Slice 101; a test-only correction in `lifts.spec.ts` now checks the modal's focused Close, archived row, same URL and restored toast focus (4/4 corrected variants passed). Across the original run and corrected variants, 142/146 pass. The remaining four inherited failures are three archived-sidebar contrast checks and one task-drawer draft-discard check; dark archived contrast was intermittent on main (2 failures in 5 repeats). These are not fixed or weakened in this candidate; separate repair tasks recommended.
- Before/after captured against exact released main and the candidate using identical synthetic workspace setup; report covers actual UI. Other Chunk 2 items including Markdown formatting/typeface choices remain out of scope.
