<!-- completed-record id="91" closed="2026-12-17" summary="Move history, layout, and archive into the page pane footer" -->
# Slice 91 — Page pane controls

## Goal

Move archive to the Home pane's lower start corner and history and layout controls to each page pane's lower end.

## Spec sections

§23, §26–28: the project pane owns project tools; preserve layout, history, and archive behavior.

## Build

Add a footer to the shared pane. The shell puts history there and projects the active canvas's layout template alongside it. The archive shortcut stays on project Home only.

## Done when

Desktop controls sit inside the pane at opposite corners. Mobile shows history with no layout picker where unsupported. Existing controls still operate the same stores and dialogs.

## Do not

Change the layout model, history, or permissions.

## Acceptance check

Browser: open a project Home, switch Grid/Flow, Undo and Redo, open and close archive, compare a work-item page, and verify narrow layout. Unit: shell and header placement and callbacks.

## File-level change list

- Project header template and SCSS: footer.
- Workspace shell template and component: route the existing controls into the footer.
- Project canvas template and component: provide a reusable picker template and preserve resize/focus behavior.
- Layout picker SCSS: keep the tip clear of history.
- Header and shell specs; projects architecture.

## Test plan - tests first

Assert archive is part of the Home footer and the shell mounts one set of active controls in the footer; verify the layout choice reaches the canvas.

## Boundaries touched

Presentation only. Picker state stays with the canvas, and the shell keeps all writes.

## Explicit non-goals

No extra picker on flow-only viewports or non-canvas pages.

## Open questions

None.

## Outcome

**Deliverables** — History and the existing canvas picker share the page pane footer. Project Home alone offers the direct archive button on the opposite side.

**Verification** — Real Chromium: checked the footer corners, opened the archive and returned focus, switched a work-item canvas layout, used Undo and Redo and restored the original layout, and confirmed narrow history without a picker.

**Documentation updated** — Project workspace architecture.
