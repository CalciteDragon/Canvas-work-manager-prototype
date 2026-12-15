# Canvas Work Manager — Prototype

A design-first prototype of a work manager whose distinguishing feature is that AI
agents are first-class users of it, through a real MCP server.

**If you are an agent working in this repository, read [AGENTS.md](AGENTS.md) first.**
It carries the architectural boundaries, the development protocol and the map of the
documentation. The system tree is [docs/architecture](docs/architecture/overview.md); the
roadmap — goals, progress, active and completed slices — is
[docs/roadmap](docs/roadmap/README.md); the specification everything implements is
*Canvas Work Manager — Prototype Product, Design & Development Specification.md*.

## Running it

```bash
pnpm install
```

If tools are missing but install reports “Already up to date”, rebuild the local dependency
tree from the lockfile:

```bash
pnpm install --frozen-lockfile --force --optimistic-repeat-install=false
```

Use the pnpm version pinned in `package.json`. The optimistic repeat-install shortcut can
skip checking package files when manifests are unchanged; `--force` alone did not bypass it
in the local repair. This command retains locked versions and the workspace's approved builds.
See [the repair evidence](docs/roadmap/completed/25-dependency-repair.md).

Then two processes, in **two terminals**:

```bash
pnpm dev:web
```

```bash
pnpm dev:host
```

Order does not matter — the web app retries the host until it answers.

If the host refuses to start with a schema-version or retired-section error, the local file is
no longer readable. Local prototype data is disposable: stop the host, then replace it with a
working seed:

```bash
pnpm prototype:reset
# or: pnpm prototype:seed nested-projects
```

The schema version remains 6. Rich Text and Sub-Projects sections are refused both live and in
history; older schema versions are refused too. No conversion path preserves these files. The
e2e suite's own `.prototype/e2e-data.json` is disposable and reseeds itself. See
[the disposable-data policy](docs/decisions/2026-10-prototype-data-is-disposable.md).

| Process | URL | What it is |
|---|---|---|
| `web` | http://localhost:4200 | The Angular application — shell, dashboard, project workspaces, tasks |
| `host` | http://127.0.0.1:4310 | The prototype host — fake API (§61), Streamable HTTP MCP at `/mcp`, and §62's event stream at `/prototype/events`, over `.prototype/data.json` |

The host serves thirty-eight transport-free tool definitions — §54's fourteen plus the
section, page, shortcut, archive/recovery, journal and Undo/Redo history tools that later slices added —
through the official MCP SDK v2, targeting protocol `2026-07-28`. Streamable HTTP is
mounted at `/mcp`; `pnpm mcp:stdio` serves the identical registry for local child-process
clients. Both use the fake agent credentials and real domain services. See
[docs/guides/mcp-setup.md](docs/guides/mcp-setup.md) for client configuration and the JSON
store's one-writer rule: a stdio call is refused with `data_file_in_use:` while the host owns the
same file, and so are `prototype:seed` and `prototype:reset`.

Archived roots and currently restorable subprojects are available at
`/settings/archived-projects`, independent of a project's optional Archive page. The page uses
`GET /api/archived-projects`; `list_archived_projects` provides the same workspace read over MCP.
Restoring one requires an explicit non-archived status through the existing project write.

**Changes appear in the open browser.** Every domain mutation that records activity — from
the UI, from an HTTP MCP client, or from the development panel — broadcasts one Server-Sent
Event on `GET /prototype/events`, and the affected feature stores re-read. (At most one: a
write that changes nothing announces nothing, and neither does the `lastUsedAt` stamp behind
every agent call.) A task an agent completes
ticks itself off in an open project page in well under a second, with the activity feed
naming the connection. Frames are held until the write commits, so a refresh triggered by one
always reads the new value. This is a property of the HTTP transport; a `pnpm mcp:stdio`
process owns a separate store, and is refused while the host owns the file.

### The Design Lab

<http://localhost:4200/prototype/design> (§22, §67). A control rail on the left writes seven
live design tokens — radius, spacing density, surface contrast, accent, font scale, elevation,
sidebar width — as inline custom properties on the document element, so they change the
catalogue *and the surrounding shell*, in both themes. Navigate away and the values follow
you; **Reset** or a page reload returns them to the stylesheet, because they are session-only.

Two things the rail states about itself rather than leaving you to discover: **surface
contrast reduces only** (`color-mix()` clamps at 100%, where the default sits), and the
**accent knob moves `--color-accent` alone** — accent-tinted surfaces keep their own colours.
Both are explained in
[the decision entry](docs/decisions/2026-08-design-lab-tokens-are-session-knobs.md).

The catalogue beside it has two labelled kinds of panel. *Live component* panels are the real
components driven by fixtures, with their real empty, loading and error states. *Primitive*
panels are representative markup marked **not yet a shared component** — buttons, inputs,
cards, project cards and menus do not exist as components in this repository, and a primitive
everybody keeps re-styling is the evidence for extracting one.

### The development panel

Press **Ctrl/Cmd + Shift + D** on any page (spec §46). If your browser swallows the chord —
it is Chrome's own "bookmark all tabs" — the same controls are at
<http://localhost:4200/prototype/state>, which also carries the per-project layout experiment.

The panel changes the rig, not the workspace: persona, seed, simulated date, theme, layout
mode, AI provider, network delay, failure rate, feature flags, and an **Add Prototype Note**
button that appends to `.prototype/notes.json` with the current route and project (§79).

Two things are worth knowing while using it:

- **Changing seed, persona, date or AI provider reloads the page** — the one tab that pressed
  the button. These change what every derived read on every page means at once, so a reload
  is cheaper and clearer than a fan-out of refreshes, and a persona switch is a new session
  rather than a data change. Other open tabs refresh themselves through §62's stream. Network
  delay, failure rate and the feature flags are kept in `sessionStorage` so that reload does
  not wipe them. The theme follows the device live until explicitly chosen; that choice persists
  in this browser across reloads and persona changes. **Match device** in Settings → Appearance
  or the panel clears it and resumes device matching.
- **Failure Rate applies to the app's gateway, not to the panel** — so you can always turn
  it back off. The exception is Layout Mode, which writes a real project field.

The host endpoints behind it, should you want them from `curl`:

| Route | What it does |
|---|---|
| `GET /prototype/state` | Seed, simulated clock, AI provider, personas |
| `POST /prototype/seed` | `{"seed":"busy-week"}` — swaps the document, no restart |
| `POST /prototype/reset` | Default seed *and* real time (§76) |
| `POST /prototype/clock` | `{"now":"2026-08-18T09:00:00.000Z"}`, or `{"now":null}` for real time |
| `POST /prototype/ai-provider` | `{"provider":"mock"｜"real"}` |
| `POST /prototype/notes` | `{"note":"…","route":null,"projectId":null}` (§79) |
| `GET /prototype/events` | §62's Server-Sent Events. `?user=<personaId>` scopes it to one workspace; omit it to watch everything. |

### Environment

| Variable | Default | What it does |
|---|---|---|
| `CWM_HOST_PORT` | `4310` | Which port the host listens on. Deliberately **not** `PORT`: the host ignores `PORT` entirely so that a tool exporting `PORT=4200` for `ng serve` cannot hand the host the web port. An unusable value fails the start with a message rather than silently falling back to 4310. |
| `CWM_DATA_FILE` | `.prototype/data.json` | Which file the host reads and writes. Resolved against the process's cwd; this is what lets the acceptance scripts run against a temp file. |
| `PROTOTYPE_AI_PROVIDER` | `mock` | `mock` composes the dashboard's AI text locally, with no API key and no network (§43). `real` selects the developer-only adapter, which is a stub: the host starts and every other route works, and `GET /api/dashboard` answers 200 with `dailyDigest: null` beside every other widget's content — only the digest fails. The explanation is printed on the host's console (`console.error`, under HTTP and stdio alike), not in the response. Real AI is never required (§44). |
| `CWM_MCP_TOKEN` | — | Stdio only: the fixture bearer token the `pnpm mcp:stdio` process acts as. |

`CWM_MODE=hosted` switches the host to the hosted workspace, with its own variables
(`CWM_PUBLIC_ORIGIN`, `CWM_AUTHKIT_DOMAIN`, `CWM_WORKOS_CLIENT_ID`, `WORKOS_API_KEY`,
`CWM_COOKIE_SECRET`, `CWM_OWNER_EMAILS`, and optionally `CWM_BIND_ADDRESS`,
`CWM_WORKOS_API_BASE_URL`, `CWM_WEB_ROOT`). See [Hosting on Render](docs/guides/hosting.md).

One Ctrl+C per terminal. Health check: `curl localhost:4310/prototype/health`.

Requires Node `^22.22.3 || ^24.15.0 || >=26` (Angular 22's floor) and pnpm 11.

## Storybook

```bash
pnpm storybook
```

<http://localhost:6006> — `TaskRow`'s six §4 variants, `ProjectSectionFrame`'s, and the
story sets the 25.x slices added for the canvas, pages, shortcuts and
the archive list, with a dark/light toolbar switch and live controls. `pnpm storybook:build`
produces a static build.

It runs on `@storybook/angular-vite` rather than the stable webpack framework, because this
app is zoneless and builds on `@angular/build`; the reasoning and the two configuration traps
are in
[the decision entry](docs/decisions/2026-08-storybook-runs-on-the-vite-framework.md).

## End-to-end tests

§69's two tests — the web path (create a project, create a task, see it on the dashboard)
and the MCP path (an agent creates a task and it appears in the open page with no reload) —
plus the todos, archive and reflections journeys the multi-page slices added.

**Stop `pnpm dev:web` and `pnpm dev:host` first.** The suite starts its own web and host
processes and refuses a port that is already in use, rather than silently reusing your dev
server and destroying the workspace you were using. It runs the host against
`.prototype/e2e-data.json`, never `.prototype/data.json`. A leftover e2e host still owning that
file makes `pree2e` refuse with `data_file_in_use:` naming its pid.

Once, to fetch the browser:

```bash
pnpm exec playwright install chromium
```

Then, from the repository root:

```bash
pnpm e2e
```

### Hosted end-to-end run

`pnpm acceptance:hosted` builds the web app's hosted build and runs `apps/e2e/hosted` against the
host in hosted mode (port 4312) and a fake AuthKit (port 4601): sign-in, a connection's address,
an agent's own OAuth flow, a live update and revoke. `pnpm e2e` never collects it.

## Documentation

```bash
pnpm docs:site         # the documentation site at http://localhost:5173, with live reload
pnpm docs:site:build   # build it, API reference included → .vitepress/dist/ (git-ignored)
pnpm docs:site:preview # serve that build
pnpm docs:api          # Compodoc API reference → docs/api/ (git-ignored)
pnpm docs:api:serve    # the same, served at http://localhost:4320
pnpm docs:check        # structure, links, symbols, roadmap board — also part of pnpm lint
```

`pnpm docs:site` reads the same Markdown files, so nothing about writing documentation
changes: it adds navigation, search and rendered Mermaid diagrams, and mounts the Compodoc
reference at `/docs/api/`. Every push to `main` publishes it to GitHub Pages
(`.github/workflows/docs.yml`).

The hand-written documentation is a tree under [docs/architecture](docs/architecture/overview.md)
that mirrors the systems of the repository — one folder per system, with an overview, the
reasons (`why.md`), the diagrams (`what.md`) and the mechanism with links into the API
reference (`how.md`). Plans live under [docs/roadmap](docs/roadmap/README.md); answered
questions under [docs/decisions](docs/decisions/README.md). The rules for keeping all of it
true are in [docs/documentation-protocol.md](docs/documentation-protocol.md).

## Other commands

```bash
pnpm build   # build the web app; type-check everything else
pnpm test    # run all workspace tests (fast, offline, no browsers needed)
pnpm lint    # type-check every workspace, the boundary and token lints, and the docs check
```

## Is it finished?

[docs/guides/first-milestone-walkthrough.md](docs/guides/first-milestone-walkthrough.md) is
the click-path for every item in §81's First Prototype Milestone — fifty numbered steps
across eight groups, each naming the seed it needs and what you should see. That document
is what "demonstrable" means here. What comes next is in
[docs/roadmap/goals.md](docs/roadmap/goals.md).

## UI/UX audit captures

Run pnpm --filter @cwm/e2e ux:capture explicitly to generate the selected baseline and task ledger in git-ignored apps/e2e/ux-output, using isolated servers on ports 4201/4311. It is separate from test and e2e. See [capture operation](docs/architecture/testing/how.md#opt-in-ui-evidence-slice-70) and the [overhaul umbrella](docs/roadmap/completed/70-ui-ux-overhaul.md).
