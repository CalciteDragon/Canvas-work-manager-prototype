# Dialog actions end with the commit

**Question**

Which order do a dialog's buttons take? Two dialogs put Cancel first and two put the committing action first
(C82-L2-001, C82-CL-11), and no decision covered it.

**Options tested**

(a) Cancel, then the committing action at the end. (b) The committing action first, then Cancel.

**What we learned**

The two creation dialogs (Add workstream, Add a section) are used most and already put Cancel first. Putting the
commit last keeps a destructive commit such as "Archive all" at the far edge, away from Cancel. The archive
confirmation's buttons also touched, with no gap between them.

**Current decision**

[Slice 82.2](../roadmap/completed/82.2-comb-fixes-continued.md) Open question 4, its recommended default (a), which
the plan proceeds on unless the user says otherwise; Gate 2 reviews it. 2026-12-01.

Every dialog's buttons sit in one shared footer, `.lift__actions` in `styles/_lifts.scss`: flex, wrapping,
end-aligned, with a `--space-3` gap. Cancel comes first and the committing action sits last and rightmost. That
covers Project details, Add workstream, Add a section, its shortcut mode (where Back keeps the start edge with
`.lift__actions-start`) and the archive confirmation. Focus at open does not change: the archive confirmation still
starts on Cancel. Inline forms, such as the Markdown editor and a reflection's edit, are not dialogs and keep their
own order.

**Confidence**

Medium. It matches the platform convention on macOS and the web's most-used dialogs here. Gate 2 is the check.

**Revisit when**

A dialog needs a third action that is neither Cancel nor the commit, or the user picks (b).
