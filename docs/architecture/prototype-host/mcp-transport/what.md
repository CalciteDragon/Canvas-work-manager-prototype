# What the MCP transport is made of

## Structure

```mermaid
flowchart LR
  subgraph http["Streamable HTTP — /mcp"]
    guard["localhost Host/Origin guard → 403"]
    auth["PrototypeAgentAuthenticator<br/>Bearer token → agent ActorContext (401)"]
    node["createMcpNodeHandler<br/>node:http ↔ SDK fetch handler"]
  end
  subgraph stdio["stdio — pnpm mcp:stdio"]
    env["CWM_MCP_TOKEN"]
    reload["own the data file for the turn<br/>reload + authenticate per call"]
    sdkstdio["SDK stdio transport<br/>stdout protocol, stderr diagnostics"]
  end
  server["mcp/server.ts<br/>SDK McpServer over the registry<br/>static or operation-family _meta"]
  registry["@cwm/mcp-tools ToolRegistry"]
  guard --> auth --> node --> server
  env --> reload --> sdkstdio --> server
  server --> registry
```

Both transports build the same server from the same registry; they differ only in how a
request arrives and how the actor is resolved.

For static tools, discovery publishes
`local.canvas-work-manager/requiredPermission` and `requiredPermissions`. For
`undo_operation` and `redo_operation`, it publishes only
`requiredPermissionsByOperationFamily`, mapping section, task, reflection, shortcut,
optional page and existing project to the one grant each of the six families needs — four of which
are `projects.write`, because a placement is part of the destination canvas, a page is a property of
its root and a project write (including `project.add`) reverses only that project's own lifecycle
and fields. The two shapes are mutually exclusive.

## A tool call over HTTP

```mermaid
sequenceDiagram
  participant C as MCP client
  participant H as /mcp raw route
  participant A as Authenticator
  participant S as SDK server
  participant R as ToolRegistry
  C->>H: POST /mcp (Authorization: Bearer …)
  H->>H: Host/Origin localhost? else 403
  H->>A: authenticate(token)
  A->>A: token → connectionId, read live connection, revoked/absent → 401
  A-->>H: agent ActorContext { permissions }
  H->>S: handle(request, actor)
  S->>R: call(name, input, { actor })
  R-->>S: result or tool error naming the missing grant
  S-->>C: JSON-RPC response
```

## Inventory

| Part | Path | Role |
|---|---|---|
| `createAuthenticatedMcpHandler`, `AuthenticatedMcpDependencies` | `mcp/handler.ts` | Guards + authenticator + SDK handler as one raw route |
| `createMcpNodeHandler` | `mcp/handler.ts` | The SDK's fetch-shaped handler adapted to `node:http` |
| SDK server factory and permission metadata keys | `mcp/server.ts` | Builds the `McpServer` over the registry; publishes either the static keys or the operation-family key |
| `startStdio`, `StdioStartupHooks` | `mcp/stdio.ts` | `pnpm mcp:stdio`; reload-and-authenticate per call under per-call data-file ownership, one call at a time; optional host-local test composition for a shared clock, load and post-call/pre-reply boundaries |
| Stdio test child | `mcp/test/fault-stdio.ts` | SDK fixture that fails one persist or exits after a committed Undo, before reply serialization |
| Stdio clock child | `mcp/test/clock-stdio.ts` | SDK fixture sharing one simulated clock across reloads, advanced from a receipt sidecar for expiry and restart |
| `PrototypeAgentAuthenticator`, `AgentAuthenticationError`, `AgentAuthenticatorDependencies` | `auth/prototype-agent-authenticator.ts` | Token → live connection → actor; one 401 |
| Agent tokens | `packages/prototype-data/src/agent-tokens.ts` | `connectionIdFor`, which the authenticator reads: §51's fixture table, else `prototype-` and a connection's id for one made in the product (Slice 83) |
| Hosted endpoint | `mcp/hosted.ts` | `/mcp/c/<id>` and its OAuth metadata, over the same server factory — [auth](../auth/overview.md) |
| Acceptance | `scripts/mcp-acceptance.mjs` | Real client over both transports; `scripts/live-acceptance.mjs` for the HTTP + SSE path |
