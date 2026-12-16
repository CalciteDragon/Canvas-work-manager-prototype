# The hosted browser session is a signed cookie

**Question**

After AuthKit sign-in, how does the browser stay signed in to the hosted workspace, and for how long?

**Options tested**

- *Keep AuthKit's access token in the page and send it as a header.* Rejected: tokens readable by
  script, and `EventSource` can't send headers, so live updates would need a second scheme.
- *A server-side session table.* Rejected for now: another file to keep and nothing it buys for one
  owner beyond instant logout everywhere.
- *An HMAC-signed cookie.* Adopted.

**What we learned**

The browser and the event stream need the same credential, and a cookie is the only one
`EventSource` sends by itself. Signing it, rather than storing sessions, keeps the host stateless
beyond `auth.json`, at the cost of logout reaching only the browser that logs out.

**Current decision**

- `cwm_session`: the owner's AuthKit `sub`, email and expiry, signed with `CWM_COOKIE_SECRET`;
  `HttpOnly`, `SameSite=Lax`, `Secure` (except on `http://localhost` for the local hosted run).
- **30 days** (Tyler, 2026-12-15), not refreshed while in use.
- A request is the owner only if the signature, the expiry and the binding in `auth.json` all hold.
- Writes also need a same-origin `Origin` header (CSRF). The event stream needs the cookie and ends
  when it expires.
- Sign out (Settings › Account, which posts `/auth/logout` and shows `/auth/signed-out`) clears
  the cookie in this browser only. A copied cookie stays valid until it expires or
  `CWM_COOKIE_SECRET` is rotated, which signs everyone out.

**Confidence**

High for one owner.

**Revisit when**

More than one person signs in, or logout everywhere is needed.
