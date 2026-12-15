# A toast says one short message; a longer reason opens from "View details"

**Question**

Slice 79's after sheet found the undo-refusal toast taller than its cap: the sentence ("Could not
undo “Reactivated “Legacy attic””: something it changed has changed since.") and its repair line
each scrolled on their own with nothing focusable in them (axe `scrollable-region-focusable`).
Slice 79 Open question 9 offered (a) focusable overflow, (b) one scrolling toast with sticky
actions, (c) a shorter line or a taller cap. Scrolling the toast as one broke
`feedback.spec.ts`'s pinned "Undo and Dismiss stay inside the phone toast" and was reverted.
§26, §31.

**Options tested**

- *(a) Focusable overflow*: fixes the axe rule but keeps a paragraph-sized toast to read and scroll.
- *(b) The toast scrolls as one*: tried in `baa78a2`, reverted in `f1eb835`.
- *(c) Make this toast fit*: fixes one case; any longer reason fails again.
- *The user's own answer (2026-11-04), chosen over all four*: "i think it would be more user
  friendly to show a simple undo failure on the toast, with a clickable view details option to
  open a view with the full reason. i think toasts should only contain short simple messages".

**What we learned**

A toast is glanced at, not read. The refusal's useful content (who changed what, and the repair)
is a list a person may want to keep open while acting, which a timed, capped popover is the wrong
place for.

**Current decision**

**Toasts carry only short, simple messages.** When there is a longer reason, the toast offers a
**View details** action that opens a view with the full text.

- The shared `Toast` takes the short `message`, and optionally a full `reason` sentence, `lines`
  (one per repair) and a failure's raw `detail`. With any of the three, the toast shows only the
  message, its owner's actions, **View details** and Dismiss; the three render in a modal
  `<dialog class="lift lift--dialog">` headed by the message, with a Close button. Focus moves
  to Close on open and returns to View details on close; Escape closes the view only, never the
  toast or anything under it. The toast holds open while its view is open, and closing the toast
  closes the view.
- The toast's live region still announces the message, the reason and the lines, so nothing is
  lost to a screen reader; the raw `detail` is still never announced (Slice 78).
- Undo and Redo refusals over conflicts say "Couldn’t undo." / "Couldn’t redo."; the reason
  ("“Label” can’t be undone: something it changed has changed since.") and each conflict's
  repair line are in the view.
- A failed write's raw reason, which Slice 78 put under a collapsed Details inside the toast, now
  opens from View details too, so no toast grows past its message.
- Auto-dismiss is unchanged: alerts (every refusal and failure) wait for Dismiss; a status
  toast keeps the eight-second timer, held by hover, focus and the open view.

**Confidence**

Medium-high: the user's rule, applied to every toast that has a longer reason today. Whether other
long messages (a status naming a long user title) should be shortened is left to the §8 comb.

**Revisit when**

A toast message itself (not its reason) needs more than a line or two, or Gate 2 finds the extra
step in the way of a refusal's repair.

**Amended, 2026-12-02 (Slice 82.3, R3.1; C82-CL-02, C82-CL-07, C82-CL-08).** Refusal details quote a label once
and name no record ids. The label comes first as a sentence of its own, since some labels are quoted and some are
not: "Restored “Legacy attic”. It can’t be undone: something it changed has changed since." A conflict line names
its entity by title, an untitled one by its kind ("Untitled section") and a missing one as "A section that no
longer exists". A take-down (an Undo of a restore, a Redo of an archive) refused by a live workstream added since
says the repair that works: "Legacy shelving is live inside it, so it can’t go back to archived. Archive or move
Legacy shelving, then try Undo again." A retired or expired step now keeps a one-sentence message ("Couldn’t
undo.") with its labelled sentence behind View details.

**Amended, 2026-12-02 (Slice 82.3, R3.4; C82-CL-04, C82-CL-08).** A project restore's toast says the headline
alone, "Restored Kitchen as Active.", and the count, "1 workstream came back as it was.", opens from View
details. A refusal for want of a page keeps its first sentence ("No page can currently receive this section.")
and puts the repair and the Archive hint behind View details. A removal's Undo that lands elsewhere names no page
id: "It landed on another page." or "It is on a page that is switched off. Turn that page on to see it."

**Amended, 2026-12-07 — Slice 85.1 C4 (C85-L1-026, L3-020, L4-011).** The toast stays out of the way. At 48rem and up it sits at the track's bottom-end corner, at most `--layout-drawer-width` wide, rather than centred over mid-canvas controls. Below 48rem it is one row: the message, with View details inside it as a link, then Undo, then an icon Dismiss named "Dismiss", so at 320 it is one row of at most 72 px rather than three buttons on two rows. Timing and focus rules are unchanged ([one toast with Undo](2026-10-feedback-is-one-toast-with-undo.md)). See [Slice 85.1](../roadmap/completed/85.1-comb-fixes-2.md).

**Amended, 2026-12-09 — Slice 85.2 C5 (W1-011, W4-003).** Undo says what is true now. A removal's Undo says the thing is back: "The Notes section is back.", "“Tile” is back.", "The Tasks shortcut is back.", with the placement sentence after it where one applies. Any other Undo says "Undid:" and the label; Redo keeps "Redone: …". See [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).

**Amended, 2026-12-12 — Slice 85.4 RT (CO85-001, C85-L4-011).** Below 48rem the toast's actions wrap under a body that would be narrower than its minimum. The body's flex basis is `--toast-message-min-inline-size` (7rem), so a toast with three actions (Undo, Open archive, Dismiss) puts them on a second row, at the end, under a whole-word message; at 320 a removal's toast is 98 px tall where its message had been a column of one syllable per line, 202 px tall. A toast with Undo and Dismiss stays one row of 70 px at 320 (the 72 px bound holds), and View details stays a link inside the message. `overflow-wrap: anywhere` now breaks only a string wider than the toast. On their own row the actions stay inside the toast's cap: the body's block size is capped above them and scrolls. Nothing moves into or out of the message, and actions, order, timing and focus are unchanged. See [Slice 85.4](../roadmap/completed/85.4-close-out-fixes.md).

**Amended, 2026-12-12 — Slice 85.4 step 6 (review).** A message long enough to scroll inside the toast's cap (Slice 74's rule; for example a task name of about 330 characters in a 320 or 375 px mouse window, where the cap is 12rem) was a scroll area holding nothing focusable, out of a keyboard's reach (axe `scrollable-region-focusable`, serious). While the message overflows it is now a tab stop (`tabindex="0"`), so a keyboard can scroll it; a message that fits is not. The actions stay inside the toast, as before. JT in `close-out-fixes.spec.ts` pins it at 320 and 375, touch and mouse. See [Slice 85.4](../roadmap/completed/85.4-close-out-fixes.md).
