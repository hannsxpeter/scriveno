# Model Adaptation

Scriveno adapts to host runtimes and model classes without choosing the underlying model. The host owns model selection, context limits, native worker APIs, and parallel execution. Scriveno supplies the stable command files, agent prompts, context boundaries, fallback behavior, and merge rules.

This guide is the codebase-level bridge between runtime installation and model behavior. Use it with [Runtime Support](runtime-support.md), [Auto-Invoke Policy](auto-invoke-policy.md), [Subagent Spawning Protocol](subagent-spawning-protocol.md), and [Drafter Quality](drafter-quality.md).

## Source of Truth

- `bin/install.js` writes the commands, skills, agent prompts, metadata and shared assets selected through `lib/installer-runtime-registry.js`.
- `lib/auto-invoke-engine.js` exposes `DEFAULT_RUNTIME_SUPPORT`, `DEFAULT_MODEL_POLICY`, `MODEL_ADAPTATION_DOCS`, `scriveno agents`, and `scriveno smoke`.
- `docs/subagent-spawning-protocol.md` defines worker fan-out, fallback, and merge rules.
- `docs/drafter-quality.md` defines `draft.rigor` and `draft.context_profile` recommendations for different model classes.
- `templates/RESEARCH.md` and `docs/research-protocol.md` keep research advisory unless the writer accepts it into an owner file.

## Runtime Families

| Runtime family | Installed surface | Model adaptation |
|----------------|-------------------|------------------|
| Codex | `$scr-*` skills, mirrored command files, agent prompts, and `.toml` metadata | Run the isolation preflight before using a native worker or a separate session with the matching prompt. |
| Claude Code | flat `/scr-*` command files plus agent prompts | Use native `Agent` only through the trusted-host profile [`claude-2.1.353-agents-file`](subagent-spawning-protocol.md#native-agents-file-profile), or a verified separate session with the installed prompt. Other native launches are ineligible. |
| Cursor, Gemini CLI, OpenCode, Copilot, Windsurf, Antigravity | nested `/scr:*` commands plus agent prompts (OpenCode uses `/scr/name`) | Run the isolation preflight before using a native worker or a separate session with the matching prompt. |
| Manus and generic skill hosts | bundled `SKILL.md`, mirrored commands, and agent prompts | Treat `SKILL.md` as the command index. Use the matching command file and agent prompt under the same isolation preflight. |
| Perplexity Desktop | guided local-MCP setup | Do not assume workers. Use connector-backed file reads and report no native spawned agents. |
| Kimi-compatible or other unlisted hosts | generic `SKILL.md` fallback unless a dedicated adapter exists | Use the same Scriveno prompt contract through the generic skill surface. Do not claim runtime parity. |

<a id="latest-shared-adaptations"></a>

## Shared Workflow Prompts

The shared prompts define these workflows. Use the active profile to determine which commands are installed. Follow the [worker isolation preflight](subagent-spawning-protocol.md#worker-isolation-preflight) before dispatch. A native-only request excludes every fallback. When no native launch qualifies, withhold the brief, report `unverified` and stop.

- neutral `RESEARCH.md` notes governed by `docs/research-protocol.md`
- `/scr:research` researcher fan-out for source-grounded advisory notes
- `/scr:scan --deep` read-only audit workers after deterministic scan checks
- `/scr:plan` preflight workers for record drift, research gaps, place logic, subject dynamics, and cast pressure
- `/scr:editor-review` diagnostic workers by issue group
- `/scr:autopilot` lookahead workers that find blockers without drafting ahead
- visible status blocks that distinguish spawned agents, prompt-run fallback, local operations, and manual gates

## Model Tier Settings

Use model class and the context a unit needs to choose a drafter setting.

| Model class | Recommended settings | Notes |
|-------------|----------------------|-------|
| Strong reasoning model | `draft.rigor: standard`, `draft.context_profile: full` | Use `full` when a unit needs supplied reference passages or complete sacred context files. The project default is `standard`. |
| Smaller or weaker model | `draft.rigor: strict`, `draft.context_profile: minimal` | Strict checks writing rules as the drafter writes. Use minimal context only after confirming the shorter cast excerpts preserve continuity. |
| Any model under context pressure | `draft.context_profile: minimal` | Prefer shorter loaded context over stale or noisy context. Run `/scr:save` and `/scr:health --context` when context grows. |

`STYLE-GUIDE.md` stays sovereign in every model tier. `WRITING-RULES.md`, pitfall packs, research notes, and worker findings are scaffolding, not a replacement for the writer's voice or accepted project canon.

## Non-Claims

Scriveno does not claim:

- host-runtime parity across every listed runtime
- identical behavior from Codex, Claude, Kimi-compatible hosts, or any other model
- hidden background agents
- automatic canon promotion from research or worker output
- that a generic skill host has native worker spawning

Use the installed prompts and shared status contract to report the capabilities the current host actually exercised.
