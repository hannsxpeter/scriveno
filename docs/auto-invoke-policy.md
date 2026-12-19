# Auto-Invoke Policy

Scriveno can be proactive, but it must be proactive from disk evidence. Commands should inspect `.manuscript/`, reports, timestamps, config, and installed runtime surfaces before choosing an automatic helper.

The executable policy lives in `lib/auto-invoke-engine.js` and is exposed through `npx @hxp-tools/scriveno@latest status --project .` or the shorter `scriveno status --project .` form after a global install. The installer copies it to `.scriveno/lib/auto-invoke-engine.js` for project installs and `~/.scriveno/lib/auto-invoke-engine.js` for global installs, so every runtime can use the same read-only status logic.

The engine reports candidates instead of silently acting. It can identify planned-but-undrafted work, drafts without review coverage, unresolved note files, revision proposals, translation follow-ups, publishing prerequisite gaps, stale exports, and stale session context. It then separates what could spawn an agent, what could run as a local helper, and what must stay behind a manual gate.

The same file exports `getCommandAutomationPolicy()`, which classifies every command registry route into an automation lane. Tests assert that every command category is covered, so newly added routes cannot sit outside the proactive policy by accident.

## Editorial decisions

`next` and `progress` report one eligible action and up to three alternatives. Catch Up can lead after a dated absence, Director when a verified concern affects upcoming work, and Council after ordinary review at a milestone. Respect resolved choices, installed commands, capability and active release gates. Never start workers to rank a suggestion. See the [route graph](route-graph.md).

During an authorized workflow the [checkpoint planner](workflow-decisions.md) separately chooses inspect, run, skip or pause from settings, actual scope and current evidence. Opt into each checkpoint separately. A panel uses the active model for all three roles. Only a confirmed Assisted refresh can maintain indexes automatically. No recommendation, score or profile authorizes an edit.

A fresh Council may lead only when the host has verified three separate contexts on the active model with access limited to each reader's supplied inputs. When verified, append `--isolated-reviewers=true` or `--isolated-reviewers=false` to `scriveno status` or the standalone engine. This sets `capabilities.isolatedReviewers` for the recommendation only. Omit the flag when unknown. Recheck isolation before starting any reader. Without that evidence offer Council as a conditional alternative. When isolation is unavailable, omit fresh readings. Existing reports remain readable.

## Safe Apply and Audit Commands

Run the proactive checks from the terminal.

```bash
npx @hxp-tools/scriveno@latest status --project . --apply-safe
npx @hxp-tools/scriveno@latest sync --check
npx @hxp-tools/scriveno@latest smoke --json
npx @hxp-tools/scriveno@latest agents --json
npx @hxp-tools/scriveno@latest routes --json
```

`--apply-safe` runs the read-only status sweep, reports safe local helpers that are ready, lists agent candidates, and marks writer-owned or write-gated helpers as skipped instead of mutating files. It is intentionally conservative: `/scr:save`, `/scr:scan`, `/scr:sync --repair --apply`, publish packaging, export overwrites, track merges, and undo remain explicit actions.

`sync --check` combines four reports: project status, safe apply, agent availability, and runtime smoke. `smoke` checks installed commands, skills, prompts, Codex metadata, and the shared engine path. `agents` checks prompt fallback readiness and Codex metadata readiness. `routes` builds a route graph from `data/CONSTRAINTS.json`, `command_intents`, `command_families`, dependencies, and the automation policy so disconnected command flows are visible in one audit.

## Cross-Platform Agent Rules

Scriveno agent prompts live in `agents/*.md`. Each host runtime exposes them differently:

- Claude Code installs command files in `~/.claude/commands/` and agent prompts in `~/.claude/agents/`.
- Codex installs `$scr-*` skills, mirrored command files, agent prompts, and `.toml` metadata so Codex can expose agent types.
- Cursor, Gemini CLI, OpenCode, Copilot, Windsurf, and Antigravity install nested command directories and agent prompts. OpenCode invokes commands as `/scr/name`.
- Manus and the generic skill runtime bundle `SKILL.md`, commands, and agents inside the skill directory.
- Perplexity Desktop receives a setup guide and connector recipes. T3 Code uses the files installed for its selected provider.
- All targets receive the auto-invoke engine in the shared Scriveno asset directory.

Before sending a brief, check the [verified launch list](subagent-spawning-protocol.md#verified-launch-list). The host must enforce both the allowed context and the tool limits for that role. A fresh window, an installed prompt or a successful smoke check cannot establish isolation.

If a native-only request cannot use a listed native launch, withhold the brief, report `unverified` and stop. For other requests, use a [verified separate session](subagent-spawning-protocol.md#worker-isolation-preflight) only when permitted. If neither path qualifies, stop any step that needs the worker. Report `Agent: none` for a file operation.

The host selects the model. Codex, Claude Code, Kimi-compatible generic skill hosts and other runtimes follow the same [worker protocol](subagent-spawning-protocol.md) installed at `.scriveno/docs/subagent-spawning-protocol.md`.

Every automatic path must make the distinction visible.

```text
Agent status:
Trigger: <command or state condition>
Spawned agents:
- <agent-name>: <count, none, or prompt-run fallback used>
Candidate agents:
- <command>: <agent names or none>
Local operations:
- <operation>: <result>
Candidate local helpers:
- <command>: <reason or none>
Manual gates:
- <command>: <reason or none>
Auto-invoked:
- <command or helper>: yes/no
Why: <one sentence tied to disk state>
```

Use `Automation status:` for command chains and `Sync status:` for runtime install or sync checks.

## Levels

| Level | Behavior | Default | Examples |
|-------|----------|---------|----------|
| 1 | Read-only suggestion | Run by default | `/scr:next` route, progress sweep, review queue surfacing |
| 2 | Safe local helper | Run when directly triggered | `CONTEXT.md` regeneration, `PROGRESS.md` ledger regeneration, `HISTORY.log` append, scan report, stats count |
| 3 | Scoped agent | Spawn when the command implies it or evidence is bounded | drafter, plan-checker, voice-checker, continuity-checker, translator, beta-reader |
| 4 | Writer-owned action | Require confirmation | publishing, destructive edits, merge decisions, accepting review findings |

## Level 1: Auto-Suggest

Run these read-only checks in `/scr:next`, `/scr:progress`, and closeouts for major commands:

- If `STATE.md`, `CONTEXT.md`, `HISTORY.log`, or draft mtimes disagree, suggest `/scr:scan`.
- If voice or continuity reports have unresolved issues, suggest `/scr:voice-check`, `/scr:continuity-check`, or `/scr:editor-review`.
- If a unit has a ready plan and needs drafting, suggest `/scr:draft`. Suggest `/scr:discuss` for an unresolved blocking question and `/scr:plan` for a flagged plan check. Suggest `/scr:scan` when plan evidence cannot be verified.
- If drafts exist without review coverage, suggest `/scr:editor-review` before export.
- If editor notes or track proposals exist, suggest `/scr:editor-review --notes`, `/scr:editor-review --respond`, or `/scr:track`.
- If note files contain unresolved items, suggest `/scr:check-notes`.
- For a language with translated drafts, suggest `/scr:back-translate` if the full-language report is missing, unreadable, older than the source or translated drafts, or explicitly partial, blocked, or unverified. A scoped review file does not satisfy the full-language check.
- If front matter, back matter, blurb, or cover handoff assets are missing, surface the specific publishing prerequisite before packaging. Front matter and back matter should route to `/scr:front-matter` and `/scr:back-matter`, not be described as export work.
- If publishing prerequisites look present but `.manuscript/reviews/PREPUBLISH-REVIEW.md` is missing, suggest `/scr:prepublish-review` before technical packaging.
- If export outputs are older than source files, suggest `/scr:export` or `/scr:publish`.
- If no save exists after recent manuscript changes, suggest `/scr:save`.
- If the writer asks for a specialist surface, look up the matching hub in `command_families`. Use the [route graph](route-graph.md#command-families) to find the available hubs.
- Surface deliverable progress (units done / in progress / untouched) and point at the per-unit ledger `.manuscript/PROGRESS.md`; if it is stale, suggest `/scr:save` to refresh it.

These checks must not mutate files.

## Level 2: Auto-Run Local Helpers

Run these only when the current command directly owns the file operation:

- For a new checkpoint, `/scr:save` regenerates `.manuscript/CONTEXT.md` and `.manuscript/PROGRESS.md`, appends a preparation row to `HISTORY.log`, and verifies the scoped Git checkpoint. See [Save recovery](codex-save.md) for protected writes.
- `/scr:scan --fix` applies deterministic state repairs after confirmation and appends `HISTORY.log`.
- `/scr:resume-work` may regenerate `CONTEXT.md` from disk state.
- `/scr:progress` may count drafts, submitted units, open record threads, and stale reports and render the per-unit ledger live, but does not write. The saved `.manuscript/PROGRESS.md` is refreshed by `/scr:save`, `/scr:draft`, `/scr:autopilot`, and `/scr:scan --fix`.
- Runtime `/scr:sync --repair --apply` runs the installer and verifies installed command, skill, and agent surfaces.

Report these under `Local operations`.

**Autosave (opt-in).** Enable autosave in `/scr:settings` to run `/scr:save` at supported checkpoints. With `after: "unit"`, save on submit. With `after: "stage"`, also save after drafting, standard editor review, or standard line edit. A completed `/scr:cycle` has a terminal save in either mode, including when autosave is off. Outstanding workflow gates and host write permissions still apply.

## Level 3: Auto-Spawn Scoped Agents

The following tasks can use workers after the preflight succeeds.

- `/scr:plan` invokes `plan-checker` per plan.
- `/scr:draft` invokes `drafter` per atomic unit and a voice diagnostic pass when a draft was produced.
- `/scr:research` invokes `researcher`, with fan-out by topic angle when the question spans multiple domains.
- `/scr:voice-check` invokes `voice-checker`.
- `/scr:continuity-check` invokes `continuity-checker`.
- `/scr:translate` invokes `translator` per unit.
- `/scr:back-translate` uses two command-local roles, `blind meaning reviewer` and `target style reviewer`, in separate contexts. Suggest verification when translated drafts need a current full-language report.
- `/scr:quick-write --research` adds `researcher`. `--full` adds `researcher`, `continuity-checker`, and `voice-checker`. Default and `--discuss` run in context without workers. All modes draft in the current conversation.
- `/scr:director --deep` may invoke `story-director` for a targeted read-only diagnostic. Ordinary inspection runs in context, and `--refresh` requires writer authorization.
- `/scr:beta-reader` invokes a beta reader persona.
- `/scr:map-manuscript` invokes analysis workers, or isolated sequential analysis if parallel workers are unavailable.
- `/scr:editor-review` invokes revision diagnostics only for flagged issue groups.
- `/scr:scan --deep` may invoke read-only audit workers after deterministic scan checks. Default `/scr:scan` remains local and deterministic.

Do not pretend command-local analysis workers are installed agent files unless they actually are.

## Level 4: Manual Only

Never auto-run these without explicit writer confirmation:

- deleting or removing units
- accepting, rejecting, or applying editor decisions
- merging revision tracks
- clearing review findings
- final publish or submission packaging
- overwriting generated export packages
- destructive repair, reset, revert, or cleanup
- broad translation or cultural adaptation chains outside autopilot

## Required Closeout

Every proactive command should end with:

- one recommended next command
- a short reason tied to disk state
- status showing whether agents spawned, local operations ran, or manual boundaries stopped automation

### Review history budget

A routine recommendation inspects only the book, requested milestone, current unit, next unit, last drafted unit and ranges containing those units. It reads at most 64 Council manifests, 1,024 directory entries and 16 MiB of manifest data across these scopes. Director checks likely blocking issues first and stops at the first verified finding. It caches sources within the sweep with a budget of 512 references, 64 files and 16 MiB. Director accepts at most 500 index items including closed findings. Report an oversized index or incomplete citations separately and continue checking Council history. If Council history exceeds a limit or cannot be read safely, report incomplete evidence and withhold the automatic panel suggestion. The writer can request a scoped review directly. No report is removed by a recommendation.
