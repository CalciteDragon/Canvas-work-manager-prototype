<!-- completed-record id="99" closed="2026-12-17" summary="Keep the host running when the request URL cannot be parsed." -->
# Slice 99 - Reject unparseable request URLs

## Goal

Reject an unparseable request URL without taking down the host.

## Spec sections

§61 (prototype API), §71 (disposable host implementation).

## Build

Catch the top-level URL parser failure before dispatch and return the host's JSON client-error envelope with a fixed message.

## Done when

The router returns a generic 400 on a simulated parser failure in both modes, and handles a normal request afterward.

## Do not

Do not change hosting configuration, authentication, persistence, route matching, or the order of dispatch for valid requests.

## Acceptance check

Run the prototype-host router tests and verify ordinary health and hosted sign-in in the isolated hosted acceptance suite.

## File-level change list

| File | Change | Responsibility |
|---|---|---|
| `apps/prototype-host/router.test.ts` | modify | Stub the parser failure without sending malformed network traffic; verify both modes. |
| `apps/prototype-host/router.ts` | modify | Reject the failed parse before dispatch. |
| `docs/architecture/prototype-host/how.md` | modify | Document the early client error and CORS policy. |
| `docs/roadmap/completed/99-router-url-errors.md` | create | Record this maintenance slice. |
| `docs/roadmap/progress.md` | regenerate | Keep the generated status board current. |

## Test plan - tests first

| Test | Proves |
|---|---|
| `router.test.ts`: failed URL parse in local and hosted modes | The handler returns a generic 400, doesn't dispatch, preserves mode-appropriate CORS, and handles the next normal request. |
| Existing hosted acceptance suite | Ordinary hosted health and authentication flows are unchanged. |

## Boundaries touched

This stays in the Node HTTP router; no domain, data, web, or MCP interfaces change.

## Explicit non-goals

- No global exception handler, URL policy change, or new request logging.
- No tests with malformed network traffic.

## Open questions

None for the scoped patch. Attribution of the original request is separate.

## Revisions

- **Round 1 (2026-12-17):** Review confirmed a parser-only guard. Added explicit no-reflection, unchanged hosted dispatch ordering, and hosted sign-in verification criteria.

## Outcome

**Deliverables.** The HTTP router returns a generic JSON 400 before dispatch when
URL parsing fails. The test double throws on a normal health route; the test
verifies both modes and confirms the next normal request succeeds.

**Deliberate choices.** Only the parser is guarded. Valid request dispatch, local
CORS, hosted origin checks, and authentication are unchanged.

**Verification.** Both new tests failed before the guard and passed after it.
The full host suite passed (363 tests), and isolated hosted Chrome acceptance
passed (2 tests, including sign-in and the MCP flow) on alternate loopback ports.
No test sent malformed traffic to a server.

**Deferred.** No deployment or request attribution is included.

**Documentation updated.** The prototype-host architecture note documents the
early 400 response and its CORS behavior.
