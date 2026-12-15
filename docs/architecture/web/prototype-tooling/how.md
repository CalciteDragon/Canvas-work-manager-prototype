# How the prototype tooling works

## Runtime flow

1. `App` mounts `<app-dev-panel />` once; `DevPanel` listens for Ctrl/Cmd+Shift+D and
   toggles the eager modal shell. Inside its open branch, `@defer (on immediate)` loads
   `DevPanelControls`; a polite placeholder appears while loading. Close, backdrop, chord
   and focus trap remain available. A chunk error exposes an explicit Reload page control.
   Closing destroys the block; reopening creates a fresh controls view over the existing
   root-provided store. `/prototype/state` lazily loads
   `StateInspectorPage`, which renders the same controls plus the layout list.
2. `DevPanelStore` loads `/prototype/state` through `PROTOTYPE_CONTROL` and reads the
   client-side settings from `PrototypeSettings` (hydrated from `sessionStorage`).
3. A host-side control posts to the host and, on success, reloads the tab; a client-side
   control writes `PrototypeSettings` (persisted to `sessionStorage`) or the
   `ThemeService` (explicit browser choice or Match device). The inspector's layout list writes `projectLayoutMode`
   through the ordinary gateway and reads the confirmed project from its `{ project, operation }` answer (Slice 39);
   the write lands in the person's history like any other project edit. The inspector is outside
   `ProjectWorkspaceShell`, so it gets core's inert history reporter: an open project header catches up from the
   write's live frame rather than from a report (Slice 41) — acceptable for prototype tooling. The panel has no layout
   switch since Slice 85.5: the canvas's own picker is the switch
   ([decision](../../../decisions/2026-12-layout-picker-on-the-canvas.md)); the panel keeps the `gridProjectLayout`
   flag.
4. **Add Prototype Note** posts the text with the current route, project and
   `CURRENT_SLICE`; the host stamps real time.
5. `/prototype/design` lazily loads `DesignLabPage`. Its rail binds each of the nineteen
   `design-lab-tokens.ts` controls to `DesignLabStore`, which sets inline custom
   properties on `documentElement`; Reset removes them; Copy CSS exports the current
   values. The catalogue renders live components over `design-lab-fixtures.ts`, the
   shared Buttons and Inputs primitives, the Object rows panel (six specimens of the global
   `.object-row` with independent controls and title links), the Controls panel (every primitive and state over a pane
   and a sheet, with forced hover, focus and pressed through the shared state mixins), the State
   messages panel (slice 78's loading and `FailureMessage` forms, and slice 79's empty variant,
   alone and with its one action, and archived variant holding the real
   `RestoreStatusChoice`), the other primitive panels' markup, plus a busy-ground plane/lift panel and a transform-only motion demo.
   The plane panel uses the shared `.lift` classes for the side drawer, dialog, menu and page
   popover; the live Drawer panel renders `TaskDetailDrawer` with `contained`, so it remains in
   the catalogue without opening a native top-layer surface. `shared/lifts/lifts.stories.ts`
   exercises native open/Escape/focus-return behaviour separately in a real browser.
   Solid planes writes the same solid backgrounds and disabled filters as the stylesheet fallback;
   reduced motion caps duration tokens at 80 ms. Sheet blur is an opt-in experiment through
   an intermediate property, so real fallback media retain control of the final filter.
   The section-chrome rest-opacity knob exports with Copy CSS; the live section-frame panel
   shows rest and focus specimens, and the header count beside a short and a truncating name
   (Slice 79; the stub content reports its config's `summary` under a `summary: true` definition).
   Its wrapper follows the canvas's quiet defaults on a fine pointer; on touch it keeps the
   labelled tool row at full opacity, while the product draws one Section menu (Slice 85.1 R8; a §67
   divergence). `CURRENT_SLICE` is 85.4 for captured friction notes.
   Below 48rem (`breakpoints.$shell-narrow`, the shell's phone breakpoint; Slice 85.4 RL) the Lab is one column: the
   rail first and static, then the catalogue, with no padding of the Lab's own (the workspace's is the one gutter, so
   the column is 327 px at 375 and 272 px at 320). The rail's header shows **Go to specimens**, `routerLink="." fragment="design-lab-specimens"`, so its `href` is
   `/prototype/design#design-lab-specimens` for a new tab or a copied link (a bare `#fragment` would resolve against
   the app's `<base href="/">`, the root); a plain click scrolls the catalogue to the top and focuses it
   (`tabindex="-1"`), and the URL takes the fragment. Two specimens were made to
   fit the phone column: `SectionCanvasFrame` (now `section-canvas-frame.scss`) gives every span the full width below
   48rem, as `project-canvas.scss` does, and the Controls panel's list rows (`.button--row`) wrap their meta under the
   pill and title. At 48rem and up nothing changes and the link is not shown. `close-out-fixes.spec.ts` JL pins it.

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `PrototypeControlPort`, `PROTOTYPE_CONTROL` | interface / token | The rig port | [API](../../../api/interfaces/PrototypeControlPort.html) |
| `PrototypeHttpControl` | injectable | The adapter | [API](../../../api/injectables/PrototypeHttpControl.html) |
| `DevPanel`, `DevPanelControls` | components | Overlay; shared controls | [API](../../../api/components/DevPanelControls.html) |
| `DevPanelStore` | injectable | Panel state, notes, reload rule | [API](../../../api/injectables/DevPanelStore.html) |
| `CURRENT_SLICE` | const | The slice notes are filed under — bump when a slice starts | [API](../../../api/miscellaneous/variables.html#CURRENT_SLICE) |
| `StateInspectorPage`, `StateInspectorStore` | component / injectable | §68's inspector and its per-project layout list | [API](../../../api/components/StateInspectorPage.html) |
| `DesignLabPage`, `DesignLabStore` | component / injectable | §67 | [API](../../../api/injectables/DesignLabStore.html) |
| `DesignLabToken`, `DesignLabExport` | interfaces | A knob as data; the export shape | [API](../../../api/interfaces/DesignLabToken.html) |
| `LivePanels`, `PrimitivePanels`, `ControlPanels`, `PlanePanels`, `SectionCanvasFrame`, `StubSectionContent` | components | The catalogue | [API](../../../api/components/LivePanels.html) |
| `ContainerLayoutLab`, `LabLayoutPicker`, `LabInsertion`, `LabResizeHandle`, `LabWidthMenu`, `LabMoveBoard` | components | Slice 85.5's container layout design (design review round 2); since step 4 `LabResizeHandle` takes the product handle's stylesheet and the guide is the product's `ResizeGuide` | [API](../../../api/components/ContainerLayoutLab.html) |

## Dependencies

**Depends on**

- [core](../core/overview.md) — `PrototypeSettings`, `ThemeService`, `IDENTITY_PROVIDER`,
  `WORK_MANAGER_GATEWAY.projects` (the inspector's layout list). Never the other way round.
- [projects](../projects/overview.md) and [tasks](../tasks/overview.md) — the live
  panels render `ProjectSectionFrame`, section contents and `TaskRow` from fixtures.
- [prototype-runtime](../../prototype-host/prototype-runtime/overview.md) — over HTTP.
- [contracts](../../contracts/overview.md) — `prototype.ts` shapes.

**Depended on by**

- `App` (the composition root) — the only place that references `DevPanel`.
- [testing](../../testing/overview.md) — the e2e specs seed through the same
  `/prototype/*` routes; the milestone walkthrough uses the panel throughout.

## Invariants and lints

- **No control exists twice** — `DevPanelControls` is the one implementation; both
  hosts' specs render it.
- **The panel is reachable while the gateway fails** — `PROTOTYPE_CONTROL` is a separate
  port; asserted by the panel's spec with the gateway at 100 % failure.
- **Explicit themes persist in guarded `localStorage`.** Match device removes the choice;
  persona switching preserves it. Delay, failure and flags use `sessionStorage`.
- **`design-lab-tokens.ts` holds no design literals** — the token lint inspects `.ts`
  `styles`/`template` initialisers, and this file's controls read their starting values
  from the stylesheet at runtime.
- **`CURRENT_SLICE` is a named constant**, so a forgotten bump is a one-line diff rather
  than a literal hidden inside `addNote`.

## Commands

```bash
pnpm dev:web                              # then Ctrl/Cmd+Shift+D, or http://localhost:4200/prototype/state
open http://localhost:4200/prototype/design
pnpm --filter web test -- prototype
```

## Changing it

- **A new control:** its shape in `packages/contracts/src/prototype.ts` if host-side;
  the host route; `PrototypeControlPort` and `PrototypeHttpControl`; the control in
  `DevPanelControls` once; the store method. Decide whether it reloads: it does if it
  changes derived reads everywhere.
- **A new Design Lab knob:** an entry in `design-lab-tokens.ts` naming the custom
  property, with the default read from the stylesheet if it is a design value; the
  knob layer in `_tokens.scss` so both themes move.
- **Starting a slice:** bump `CURRENT_SLICE`.
- **The trap:** a `location.reload()` where a signal would do. Layout mode once
  reloaded; it is a computed now (and the switch is the canvas's picker since Slice 85.5). Reload only for host-state
  changes.
