# Slice 85.5 — design review

The plan's V phase ([85.5](../../active/85.5-container-layout-pass.md), Design, "Design review rounds"): each round's
inputs, the reviewers' scores per criterion, their findings (blocking or not) and the answers. At least two fresh
reviewers per round (visual design; accessibility and interaction), at most four rounds before the open findings go to
the owner.

## Criteria (every round)

Each reviewer scores each criterion **pass** or **fail**, with a one-line reason and the screenshot it read.

| Id | Criterion |
|---|---|
| C1 | Aligned to the frame's edges and the spacing scale (tokens only, no literal lengths). |
| C2 | One stroke weight and size with the icon set: 24-unit grid, `currentColor`, the set's 1.8 stroke. |
| C3 | At-rest controls quiet but at least 3:1 against their background; text at least 4.5:1. |
| C4 | The focus ring is visible in both themes. |
| C5 | Hit areas at least 24 px on a fine pointer and 44 px on touch. |
| C6 | Nothing overlaps content, a neighbour or the card's border. |
| C7 | Revealing a control shifts nothing. |
| C8 | The states (rest, hover, focus, active or pressed, dragging, disabled or read-only) are distinct. |
| C9 | Consistent with the frosted-glass direction and the rest of the canvas chrome. |
| C10 | Works at every span (4, 6, 8, 12) and on a collapsed section. |
| C11 | Under forced colours the picker's pressed segment, the handles, the guide and the slots stay distinguishable (a border or a system colour, not fill alone). |
| C12 | The drag preview and its drop slot read clearly in the dark theme. |

The question: **"Which alternative, what to change, and is anything not yet professional?"**, with findings rated
blocking or not.

## Round 1 (step 1, 2026-12-14): the alternatives

**Inputs.** The Design Lab's Container layout specimen (`/prototype/design`, `[data-panel="container-layout"]`,
`apps/web/src/app/prototype/design-lab/container-layout/`), captured by `apps/e2e/ux/container-layout-verification.ts`
(`CL_PART=lab`) on the slice's rig at 1440, 1024 mouse, 1024 touch and 375 touch, dark and light, plus forced colours;
the product's current controls (`CL_PART=product`) captured at `e56c93a` as the "before". The review package (images and
an index naming each image's alternative, state, width and theme) is handed to the reviewers by the main session; the
captures themselves are under `apps/e2e/ux-output/<commit>/container-layout/` (git-ignored).

**The alternatives.** Each control has three, chosen independently in the Lab:

| Control | A | B | C |
|---|---|---|---|
| Layout picker (two `aria-pressed` icon buttons in a "Layout" group, quiet at rest, a visible name on hover and focus) | an inset track with the pressed segment as a raised thumb | an outlined pair with a hairline between; the pressed segment takes the pressed fill | bare icons; the pressed one carries a short bar under it |
| Add section, between placements | nothing at rest; a hairline along the cards' straight edge and a 24 px plus chip fade in on hover or focus | a short centred dash at rest that grows into the hairline, with the chip | today's small plus, softened; on hover a labelled "Add section" pill with the hairline |
| Add section, grid gap | a dashed ghost cell over the free columns with the chip, on hover or focus | the same | the same, with the labelled pill |
| Add section, end | the ghost "Add a section" button, as today | a full-width dashed tile | a quiet text button |
| Add section, touch (between) | a hairline-bordered pill with the word | a hairline across with a plus chip | today's muted "+ Add section" row |
| Resize handle (24 px target, half the gap outward and one padding inward; the start edge mirrors the end on hover) | a slim bar in the gap a quarter-gap outside the edge, widening and taking the accent on hover, focus and drag | a bar just inside the edge, shown only while the card is hovered or focused | a raised pill inside the card's padding with a two-line splitter mark |

Shared by every resize alternative while a resize runs: the column guide (12 columns in grid, the four stops in flow,
the previewed stop in the accent), a span badge ("8 of 12") on the card's top edge, and an accent outline on the card.
The move preview (lifted card with the lift shadow) and its drop slot (flow: an outlined slot; grid: a dashed slot at
the span) are one proposal, shown for C12.

**Known before review** (the builder's own reading, for the reviewers to confirm or overrule):
- C5 on touch: every resize alternative keeps a 24 px wide target on touch, since 44 px would reach into the content
  box beside the edge; the handle is the card's full height.
- Resize B hides at rest, which the canvas-chrome decision's "quiet at rest, 3:1" (Open question 5 (a)) does not
  allow; it is shown as the quietest option.
- Add-section A shows nothing between placements at rest on a fine pointer; the end control and the hover or focus
  reveal carry discovery.

**Scores and findings.** (Filled in by the main session from the reviewers' reports.)
