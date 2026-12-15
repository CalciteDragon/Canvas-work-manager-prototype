# What the prototype tooling is made of

## Structure

```mermaid
flowchart TB
  app["App (composition root)"] --> panel["DevPanel<br/>Ctrl/Cmd+Shift+D overlay"]
  route["/prototype/state"] --> inspector["StateInspectorPage<br/>+ per-project layout list"]
  panel -. "deferred on opening" .-> controls["DevPanelControls<br/>the one implementation of every control"]
  inspector --> controls
  controls --> dstore["DevPanelStore<br/>sessionStorage; notes; CURRENT_SLICE; reload"]
  inspector --> istore["StateInspectorStore"]
  dstore --> port["PrototypeControlPort<br/>PROTOTYPE_CONTROL"]
  port -. implements .-> http["PrototypeHttpControl<br/>/prototype/state · seed · reset · clock · ai-provider · notes"]
  dstore --> settings["PrototypeSettings (core)<br/>delay · failure · flags"]
  dstore --> theme["ThemeService (core)"]
  istore --> gw["WorkManagerGateway.projects<br/>projectLayoutMode"]
  route2["/prototype/design"] --> lab["DesignLabPage<br/>rail beside catalogue; one column with Go to specimens below 48rem"]
  lab --> lstore["DesignLabStore (root)<br/>inline design properties and two fallback toggles"]
  lab --> live["LivePanels<br/>real components over design-lab-fixtures; contained task drawer; failed and Adding task rows"]
  lab --> container["ContainerLayoutLab (Slice 85.5 step 2)<br/>the reviewed picker, add-section and resize design; live canvas, state boards, Width submenu, move board, motion"]
  lab --> prim["PrimitivePanels<br/>shared buttons, inputs, object rows, field-status and state messages; cards, menus not yet"]
  lab --> controls["ControlPanels<br/>every control primitive and state"]
  lab --> planes["PlanePanels<br/>busy ground, pane, sheets, real contained lift classes, motion"]
  lab --> export["design-lab-export<br/>Copy CSS"]
  lstore --> tokens["design-lab-tokens.ts<br/>nineteen controls, including section-chrome rest opacity"]
```

## The controls

| Control | Where it takes effect | Reloads the tab? |
|---|---|---|
| Persona | host header via `PrototypeIdentityProvider`; a new session | yes |
| Seed | host `/prototype/seed` through the unit-of-work lock | yes |
| Current Date | host `/prototype/clock` (`SimulatedClock.setNow`) | yes |
| AI Provider | host `/prototype/ai-provider` | yes |
| Theme / Match device | `ThemeService`; explicit choice in guarded `localStorage`, Match device clears it | no |
| Layout Mode | a real project field through the gateway | no |
| Network Delay, Failure Rate | `PrototypeSettings` → the gateway adapter; `sessionStorage` | no |
| Feature Flags | `PrototypeSettings`; `sessionStorage`; two of six gate something today | no |
| Agent Connection | read-only roster with copyable tokens, from `/prototype/state`; lists connections made in Settings too (Slice 83) | no |
| Add Prototype Note | host `/prototype/notes` with route, project, `CURRENT_SLICE` | no |

## Inventory

| Part | Path | Role |
|---|---|---|
| `PrototypeControlPort`, `PROTOTYPE_CONTROL` | `control/prototype-control.ts` | The interface and token |
| `PrototypeHttpControl` | `control/prototype-http-control.ts` | The adapter over `/prototype/*` |
| Fake | `control/testing/` | What specs inject |
| `DevPanel`, `DevPanelControls` | `dev-panel/dev-panel.ts`, `dev-panel-controls.ts` | Eager modal shell and deferred shared controls |
| `DevPanelStore`, `CURRENT_SLICE`, `StoredSettings` | `dev-panel/dev-panel-store.ts` | Panel state, notes, reload rule |
| `StateInspectorPage`, `StateInspectorStore` | `dev-panel/state-inspector-page.ts`, `state-inspector-store.ts` | §68's inspector and its per-project layout list (rigging; the product switch is the canvas's picker, Slice 85.5) |
| `DesignLabPage`, `DesignLabStore`, `DesignLabToken`, `DesignLabExport` | `design-lab/` | §67 |
| `LivePanels`, `PrimitivePanels`, `ControlPanels`, `PlanePanels`, `SectionCanvasFrame`, `StubSectionContent` | `design-lab/panels/`, `design-lab/section-canvas-frame.ts` | The catalogue (the Controls panel shows the F2 `.choice-group`, Slice 85.2); `SectionCanvasFrame` mirrors the canvas wrapper's reveal properties so shared section controls appear correctly, and its full-width spans below 48rem (Slice 85.4) |
| `ContainerLayoutLab`, `LabLayoutPicker`, `LabInsertion`, `LabResizeHandle`, `LabWidthMenu`, `LabMoveBoard` | `design-lab/container-layout/` | Slice 85.5's container layout design for design review (round 1 chose it among three alternatives; step 2 deleted the others): the canvas's layout picker, the add-section controls and the resize handle over a live canvas of real section frames that resizes, switches and moves locally (`LabResizeHandle` extends the product's `SectionResizeHandle` and, since step 4, uses its stylesheet, end edge only; the guide is the product's `ResizeGuide`), every change animated by `lab-motion.ts`'s token-timed FLIP (the motion spec's stand-in for step 5's `CanvasMotion`); state boards (rest, hover, focus, pressed, read-only, dragging, the touch target); the column guide beneath the cards and the span badge; the Section menu's Width submenu (`menuitemradio`) and Move items; the move board (lifted card, drop slot, sibling slide, drop settle, the grid grip's hint); a full-width stage on the product's ground and glass. Nothing writes |
| Fixtures | `design-lab/design-lab-fixtures.ts` | The data the live panels render |
