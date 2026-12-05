# Revoking an agent is confirmed, and said to be permanent

**Question**

Gate 1 L3-023 found that Revoke in Settings › AI & Agents takes one click, shows nothing, and offers no
way back. It asks that Revoke be "confirmed, and either reversible or stated to be permanent". Which?

**Options tested**

- *Confirm, and say it is permanent.* Adopted (Slice 83, Open question 4 (a)).
- *Undo in a toast.* Rejected: it needs a domain `restore`, a route and an activity verb, and it reverses
  the domain's meaning, where Revoke is the end of a connection (`AgentConnectionService` refuses to
  widen a revoked one for the same reason). It would let a person bring back a credential they meant
  to cut off.
- *Both.* Rejected for the same reason.

**What we learned**

Reconnecting is one dialog away since Slice 83 (Connect agent), so a permanent Revoke costs little to
recover from, and a revoked card that still drew a checked, disabled grant (C82-L6-008) read as a
grant in force.

**Current decision**

- Revoke opens a danger dialog: "Revoke “Cursor”?" and "Cursor’s next call is refused, and none of its
  permissions apply. This can’t be undone: to let it back in, connect it again as a new agent." Cancel,
  then Revoke last. While it writes, Revoke reads "Revoking…" with `aria-disabled`.
- A failure stays in the dialog as a `Failure` ("Couldn’t revoke Cursor. Try again.", the reason under
  Details), and Revoke becomes Try again. The page's raw Revoke alert is gone, which ends Slice 78's one
  named raw-text exception.
- On success the card becomes the revoked card and its heading takes focus; its status line says
  "Revoked. Cursor can’t make calls any more." No toast and no Undo.
- A revoked card keeps its heading, the Revoked pill and "Last used", and says "Revoked. It can’t make
  calls, and none of its permissions apply." It draws no checkbox, no Revoke and no Connection setup.
  The record keeps its `permissions` (§52's shape is unchanged).

**Confidence**

High. It matches the domain and the archive confirmation's pattern.

**Revisit when**

A person needs to bring back a revoked connection with its history, rather than connect a new one.
