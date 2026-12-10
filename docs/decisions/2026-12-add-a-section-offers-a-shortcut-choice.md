# Add a section offers Section or Shortcut as a visible choice

**Question**

The only way to a shortcut was a ghost "Add shortcut" in the corner of **Add a section**, and in shortcut mode
the same corner read "Add a section", so a mode switch looked like an action (Gate 1 W4-016; §27). How should
the dialog offer a shortcut? (Slice 82.3, R6.)

**Options tested**

- *Keep the corner button and rename it*: rejected; it still reads as an action, and its label flips.
- *A "What to add" pair of pressed buttons, Section and Shortcut, with one help line*: chosen. It uses the
  shared pressed primitive and 82.2's selected edge, so the current mode is shown, not implied.
- *A "Show elsewhere…" entry on each source section*: left out; new chrome on every frame for a rare act.

**What we learned**

The pair keeps the heading's job ("Add a section" or "Add a shortcut") and says what a shortcut is before it is
chosen. Moving focus away on a press (to the other corner button, or to the type select) made the switch feel
like a navigation; keeping focus on the pressed button makes it a choice.

**Current decision**

- Where shortcuts are allowed, the dialog's header holds a `role="group"` named "What to add" with **Section** and
  **Shortcut**, the current one `aria-pressed="true"`. They keep `data-create-section-mode` and
  `data-create-shortcut-mode`.
- Under it: "A shortcut shows a section from elsewhere in &lt;root&gt; here, without copying it."
- Pressing either keeps focus on it. The shortcut footer's **Back** stays (82.2's footer rule) and lands on
  the section form's type select.
- While a create is pending the pair is `aria-disabled` and stays focusable.
- Where shortcuts are not allowed there is no pair and no help line.

**Confidence**

Medium: unit specs and J15; Gate 2 judges whether the help line earns its place.

**Revisit when**

A person still misses shortcuts at Gate 2, or a third thing to add joins the dialog.

**Amended, 2026-12-02 — Slice 82.3 Gate 2 and real use.** The user passed Gate 2 and confirmed that this choice
closes Gate 1 W4-016; the help line stays. Real use found the help line squeezed to nothing in shortcut mode,
because the dialog's grid rows predated it and its shrinking row went to the help line. In shortcut mode the dialog
is now a column in which only the source list shrinks and scrolls, so the header, the help line and the footer keep
their height; J15 checks the help line at 1440 and 375
([Slice 82.3](../roadmap/completed/82.3-comb-fixes-links-and-names.md), `note-2026-12-02-004`).

**Amended, 2026-12-09 — the help line follows the choice (Slice 85.2 C1).** The second comb found the help line
describing shortcuts while Section was chosen (C85-W1-006, L1-022, L3-014, L4-004, L6-015). It now reads "A section
adds new content to this page." in Section mode and keeps the shortcut sentence in Shortcut mode; the pair is the
shared F2 choice group, its pressed segment checked
([Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md)).
