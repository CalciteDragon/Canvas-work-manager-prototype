# A connected agent writes the daily digest

**Question**

How does Home's daily digest come from a real model without the host holding an Anthropic key?

**Options tested**

- *Keep the `real` AI provider and give the host a key.* Rejected (Tyler, 2026-12-15): a key to buy,
  keep and rotate, for a summary the person's own agent can already write.
- *MCP sampling: the host asks the connected client's model.* Rejected (Tyler, 2026-12-15): it only
  works while a client is connected at the moment Home loads, and few clients support it.
- *The agent writes it through a tool.* Adopted. The agent reads `get_dashboard_context` and calls
  `write_daily_digest` with one to six lines, on request or from a scheduled task.

**What we learned**

The workspace has no time zone; the dashboard's day is UTC. A "today's digest" by calendar day would
drop a US morning digest in the afternoon, so freshness is a rolling 24 hours from when it was written.

**Current decision**

- `write_daily_digest` behind a new grant, "Write daily digest" (`digest.write`), unticked by default
  (Slice 88 Open question 2 (a)). Only agents write it; a person does not edit it.
- One digest per workspace; a write replaces it. It records `digest.written` on the connection
  ("Wrote the daily digest"), and Home follows live.
- A digest written in the last 24 hours wins, and the provider is not called. Home says
  "Written by &lt;connection's current name&gt;, &lt;time&gt;", also after a revoke.
- Older or none: §43's built-in summary as before, plus "Ask your agent to write today’s digest."
  (Open question 1 (a)).

**Confidence**

Medium. A rolling window is a stand-in for a workspace time zone.

**Revisit when**

The workspace gains a time zone, more than one agent writes digests, or a person wants a history.
