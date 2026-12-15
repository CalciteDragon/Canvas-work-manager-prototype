# C85 comb — launch sheet for steps 1–3 (orchestrator only)

Written at step 0c of [Slice 85](../../completed/85-overhaul-comb-2.md). It is for the orchestrator who starts the
eleven cold auditors. **No auditor reads it** (it sits outside `briefs/`, so each brief's forbidden reading covers
it), and no launch message quotes it beyond the prompt text below. The briefs carry the content; a prompt only
points at them.

`C85` = `7488a644c91976dc9d4a0780c28496c2f14cbe09`. Ports are the plan's (§ Capture scope, *Walk rig ports*):
static build 4201; walkers 4322–4325 / 5322–5325; lens browsers 4326–4327 / 5326–5327. Never 4200 or 4310 as a
listener, and never 4320 (the reproduction host's, step 4).

## Batch order

| Step | Auditors, run in parallel | Browsers held | Daemon names and ports |
|---|---|---|---|
| 1 | W1 and W2 | 2 | `c85-w1` 4322/5322 (mouse 1440, `--theme light`); `c85-w2` 4323/5323 (`--touch --theme light`) |
| 2 | W3 and W4 | 2 | `c85-w3` 4324/5324 (keyboard 1440, `--theme dark`); `c85-w4` 4325/5325 (Alex and Sam, `--theme light`) |
| 3A | L1, L2, L3 and L4 | 2 (L3, L4) | L1 and L2 none; `c85-l3` 4326/5326 (`--theme dark`); `c85-l4` 4327/5327 (`--theme light`) |
| 3B | L5, L6 and L7 | 2 (L5, L7) | L6 none; `c85-l5` 4326/5326 (`--theme light`); `c85-l7` 4327/5327 (`--theme dark`) |

The steps run one after another, never overlapping, so no more than two browsers are ever up. Within a row all
auditors start together. Every auditor is a **new** subagent with no context from this or any earlier session,
launched in the **foreground** (`run_in_background: false`; the Agent tool's default is background). Steps 1 and 2
should each start in a fresh usage window: two full walks are expensive, and a run cut off by the 5-hour limit
loses whatever it has not written.

## Before each step (1, 2, 3A, 3B)

1. `git pull`; HEAD may be past `C85`. Run `git diff --quiet 7488a64 -- apps/web packages apps/prototype-host
   prototype`. A non-zero exit stops the pass for the owner (§ *Live steps after `C85`*).
2. Do not rebuild. `apps/web/dist/web/browser/` must be the build made at `C85`: its `index.html` was written at
   2026-12-05 21:44:27Z (`ls -la --time-style=full-iso apps/web/dist/web/browser/index.html`). If it is newer, stop.
3. Port check, nothing listening:
   `lsof -nP -iTCP -sTCP:LISTEN | grep -E ':(4200|4201|4310|432[0-7]|532[0-7])\b' || echo free`
   (if `lsof` is missing, the `node` probe in `briefs/common.md` § 4, once per port, on both addresses).
4. Record `wc -l .prototype/notes.json` (1730 at 0c).
5. For a step that holds a browser (all four do), start the static build on 4201 **from a script file**, not a
   one-shot `&&` chain (the step 0a trap), and confirm it answers:

   ```bash
   cat > "$SCRATCH/static-4201.sh" <<'EOF'
   cd /home/user/Canvas-work-manager-prototype
   E=apps/e2e/ux-output/walk-env; mkdir -p "$E"
   setsid bash -c "echo \$\$ > $E/c85-static.pgid; exec node apps/e2e/ux/walk/static.mjs apps/web/dist/web/browser 4201" > $E/c85-static.log 2>&1 </dev/null &
   for i in $(seq 1 20); do curl -s -o /dev/null http://localhost:4201/ && break; sleep 1; done; echo "static up after ${i}s"
   EOF
   bash "$SCRATCH/static-4201.sh"
   ```

   `$SCRATCH` is the session's scratchpad directory.

## Prompt text

Hand each auditor exactly its block, nothing else: no earlier finding, theme, record, note or memory content.

**W1**

> You are auditor W1 in a cold UX audit of the repository at /home/user/Canvas-work-manager-prototype. Before
> anything else, read docs/roadmap/70-ui-ux/comb-85/briefs/w1.md, then common.md, inventory.md and
> decisions.md in the same folder, and do what they say. They override AGENTS.md's start-up reading (read
> AGENTS.md §1 only), and they forbid the memory tools. The static build is already serving on 4201. When
> you finish, reply as common.md § 9 says.

**W2, W3, W4**: the W1 block with `W1` and `w1.md` replaced by `W2` / `w2.md`, `W3` / `w3.md`, `W4` / `w4.md`.

**L1, L2, L6** (no browser)

> You are auditor L1 in a cold UX audit of the repository at /home/user/Canvas-work-manager-prototype. Before
> anything else, read docs/roadmap/70-ui-ux/comb-85/briefs/l1.md, then common.md, inventory.md and
> decisions.md in the same folder, and do what they say. They override AGENTS.md's start-up reading (read
> AGENTS.md §1 only), and they forbid the memory tools. Work from the captures only; you do not start a
> browser. When you finish, reply as common.md § 9 says.

(For L2 and L6 replace `L1` / `l1.md` with `L2` / `l2.md` or `L6` / `l6.md`.)

**L3, L4, L5, L7** (one browser each)

> You are auditor L3 in a cold UX audit of the repository at /home/user/Canvas-work-manager-prototype. Before
> anything else, read docs/roadmap/70-ui-ux/comb-85/briefs/l3.md, then common.md, inventory.md and
> decisions.md in the same folder, and do what they say. They override AGENTS.md's start-up reading (read
> AGENTS.md §1 only), and they forbid the memory tools. You may hold one walk-rig browser, under the name and
> ports your brief gives, as its section "A browser" describes; the static build is already serving on 4201.
> When you finish, reply as common.md § 9 says.

(For L4, L5 and L7 replace `L3` / `l3.md` with `L4` / `l4.md`, `L5` / `l5.md` or `L7` / `l7.md`. L5 needs its
browser: its `contrastTable` cannot be filled without one.)

## Between the auditors' replies and the next step

Do these after each step (after 3A before starting 3B):

1. **Daemons down.** For each daemon of the step, whether or not its auditor said it stopped:
   `node apps/e2e/ux/walk/walk.mjs <ctl> quit; kill -TERM -- -"$(cat apps/e2e/ux-output/walk-env/<name>.pgid)"`
   where it still answers. An auditor cut off mid-run (usage limit) leaves its daemon up; stop it the same way.
   Then stop 4201: `kill -TERM -- -"$(cat apps/e2e/ux-output/walk-env/c85-static.pgid)"`.
2. **Ports.** The port check above prints `free` (4200, 4201, 4310, 4320–4327, 5320–5327), and
   `pgrep -af 'walkd|static.mjs|env.sh|tsx main.ts'` lists nothing.
3. **Notes.** `wc -l .prototype/notes.json` equals the number recorded before the step (Acceptance 5).
4. **Stray files.** `git status --porcelain` lists only the step's own files under `comb-85/findings/` and
   `comb-85/walkthroughs/`; nothing under `apps/` (in particular no `apps/prototype-host/apps/` folder, the
   working-directory trap); nothing outside `apps/e2e/ux-output/walk/c85-<name>/` and `walk-env/c85-<name>*` was
   written by the auditor. Move a stray screenshot under the auditor's walk folder and record it; do not edit a
   finding.
5. **Files valid.** `node docs/roadmap/70-ui-ux/tooling/build-comb.mjs --comb 85 --check`,
   `node docs/roadmap/70-ui-ux/tooling/build-comb.mjs --comb 85 --evidence` (record what is missing; the
   orchestrator does not edit findings, step 4b attaches paths) and
   `node --test docs/roadmap/70-ui-ux/tooling/comb.test.mjs`. Walkers: each walkthrough names T01–T12 for each
   persona (W4 `Tnn-equiv` where run so); W2's file says `375x812` and `touch`, W3's `keyboard`. L5: a
   `contrastTable` with rows in both themes.
6. **Attestation spot check.** Read every `attestation`. Each must say: AGENTS.md §1 only and the forbidden
   reading kept; anything opened by mistake; no memory tool called; whether memory content was in its context at
   start (and set aside); no friction note saved; its daemon stopped and ports released (or none started). A
   missing item is recorded in the State header, not fixed by the orchestrator.
7. **Memory spot check.** For every auditor whose attestation says memory content was in its context, compare
   its findings with the project's memory and with the earlier records (Gate 1's and the earlier comb's
   findings): any finding that echoes an earlier record's wording, or a defect the memory describes, is listed in
   the State header with the record it echoes, and `gate3.md` (step 5) names that auditor. The finding stays as
   filed; admission (4b) judges it.
8. **Isolation unchanged.** Acceptance 4's grep over `comb-85/briefs`, `apps/e2e/ux/walk/*.mjs` and
   `apps/e2e/ux/walk/env.sh` still finds nothing (no brief was edited).
9. **Record and commit.** A State header paragraph for the step (auditors, counts by severity, task outcomes,
   attestation and memory results, notes count, ports), then `docs(slice 85): step N …` with the session's
   trailers, and push. Run `pnpm docs:check` and `pnpm lint` first.

If an auditor was cut off: its files hold every task it finished (the briefs checkpoint after each task). A
walker other than W4 can be relaunched cold for the remaining tasks only by a decision recorded in the State
header; W4 builds its content up without reseeding, so a W4 cut off after its daemon stopped reruns from the
start of the persona it was on.
