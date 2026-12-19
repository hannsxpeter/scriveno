# Subagent Spawning Protocol

This protocol defines how Scriveno uses bounded worker agents across runtimes. The goal is better review, research, and planning coverage without making the writing loop unpredictable.

## Contract

Scriveno's contract is the same across runtimes:

1. The command owns the workflow.
2. Workers receive a narrow task, the minimum context needed, and a read/write boundary.
3. Diagnostic workers return findings for the command to review.
4. The command merges outputs and resolves conflicts before updating project files. In Draft, the drafter writes its assigned atomic draft and returns the path and any nudges separately. The coordinating command verifies the file and owns project state updates.
5. The response reports what spawned, what fell back to prompt-run, and what ran locally.

Hosts can use native workers or run the installed prompt in a fresh context. If the host cannot provide a fresh context, report that limitation.

## Runtime Behavior

| Runtime family | Installed surface | Spawning expectation |
|----------------|-------------------|----------------------|
| Codex | skills, command mirrors, agent prompts, and `.toml` metadata | Use native agent roles when exposed; otherwise load the installed prompt in a fresh context |
| Claude Code | flat commands plus agent prompts | Use native agents when exposed; otherwise load the installed prompt in a fresh context |
| Cursor, Gemini CLI, OpenCode, Copilot, Windsurf, Antigravity | nested commands plus agent prompts | Use each host's native worker support when exposed; otherwise use isolated prompt-run fallback |
| Manus and generic skills | bundled `SKILL.md`, commands, and agents | Use bundled prompts as isolated workers when the host has no native worker API |
| Perplexity Desktop | guided local-MCP setup | Do not assume worker spawning; use connector-backed file reads and report no native agents |
| Kimi or other unlisted hosts | generic skills fallback unless a dedicated adapter exists | Same Scriveno prompt contract, host-owned model and spawning mechanics |

The model is host-owned. Follow the shared prompt and context contract within the host’s actual worker capabilities.

## Worker Envelope

Every worker instruction should name:

- `role`: the specialist perspective
- `objective`: the exact question to answer
- `inputs`: files or excerpts to read
- `write_policy`: usually `read-only`
- `output`: short structured findings
- `confidence`: known, likely, disputed, speculative, or unknown
- `merge_key`: topic, unit, issue group, language, or source surface

Do not let workers update `RECORD.md`, `PLACES.md`, adapted cast or subject files, plans, or review reports directly. Diagnostic workers read drafts and return findings. Translation workers return candidate text for the command to validate and save.

## Fan-Out Patterns

### Research

`/scr:research` may spawn one researcher worker per relevant angle:

- craft and genre
- historical period or figure
- technical, legal, medical, system, or procedural accuracy
- cultural context
- sacred or theological source material
- academic literature, claims, methods, or citations
- public data, institutions, places, transit, weather, or geography
- comparable works

The research command merges findings into one `RESEARCH.md` topic section and keeps all notes advisory. A drafter that needs factual grounding returns a focused question to Draft. The coordinator handles research authorization, invokes the installed researcher role when appropriate and resumes drafting in a fresh context once the evidence supports the agreed plan.

### Planning Preflight

`/scr:plan` may spawn read-only preflight workers when the unit touches a bounded risk:

- record drift
- research gap
- place and geography logic
- subject dynamics
- cast and relationship pressure

Preflight findings become plan constraints, questions, or watchpoints. They do not write project files.

### Quick Write

Ordinary quick writing stays in the current context. Both `--research` and `--full` opt into one focused researcher. With `--full`, the installed continuity-checker and voice-checker run scoped, read-only diagnostics in separate fresh contexts after the passage is drafted. Report unavailable isolation and mark local self-checks unverified.

### Deep Scan

`/scr:scan --deep` may spawn read-only auditors after deterministic checks:

- continuity auditor
- place and geography auditor
- relationship and conflict auditor
- research-gap auditor
- voice-risk auditor

Default `/scr:scan` remains local and deterministic. Deep scan is an explicit heavier mode.

### Editor Review

`/scr:editor-review` may spawn diagnostic workers by issue group:

- voice
- pacing
- continuity
- plot causality
- character motivation
- subject dynamics
- factual or source support

The review command merges findings into the review report and keeps writer decisions manual.

### Autopilot Lookahead

`/scr:autopilot` may spawn read-only lookahead workers for the next few units in supervised or full-auto profiles. Lookahead workers identify blockers, research gaps, record drift, and likely quality gates. They do not draft ahead and do not change state.

### Translation

`/scr:translate` and `/scr:autopilot-translate` may run translator workers per language and per unit. Each translation worker gets fresh context, glossary, translation memory, and voice guidance.

`/scr:back-translate` uses two command-local roles. The blind meaning reviewer receives only the translated text and the language to back-translate into, without manuscript access. The coordinator opens the original after sealing the back-translation. The target style reviewer receives the approved target profile first and reviews the target text in a separate fresh context. Unverified results cannot advance an unattended translation pipeline.

## Merge Rules

- Prefer specific cited evidence over broad inference.
- Keep disagreements visible.
- Mark unsupported findings as pending, not facts.
- Never accept worker output into canon without the owning command and writer-controlled handoff.
- If two workers conflict, the orchestrator either resolves from source files or records a blocking question.

## Status Reporting

Use the existing status block shape:

```text
Spawned agents:
- <worker-name>: <count, none, or prompt-run fallback used>
Local operations:
- <operation>: <result>
Auto-invoked:
- <command>: yes/no
Why: <one sentence tied to the command and disk state>
```

Report `prompt-run fallback used` when the host actually ran the prompt in a fresh context. Report `parallel unavailable; sequential isolated analysis used` when independent contexts ran in sequence. For Council, verify the required isolation before running any first reader.

## Editorial workers

Catch Up and ordinary monitoring use zero workers. On explicit deep Director inspection use the installed `story-director` role read-only with only relevant sources. For [Council](editorial-council.md) freeze the same brief and source snapshot for `editorial-critic`, `editorial-advocate` and `editorial-editor`. Use isolated contexts with the active model and host. Sequential isolation is sufficient. Withhold other reports until all first readings are sealed. Report partial or unavailable isolation and preserve missing scores. Only the coordinator writes a review. A [checkpoint](workflow-decisions.md) can schedule these readings only within its authorized scope.
