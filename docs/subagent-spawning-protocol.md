# Subagent Spawning Protocol

This protocol defines how Scriveno uses bounded worker agents across runtimes. The goal is better review, research, and planning coverage without making the writing loop unpredictable.

## Contract

Scriveno's contract is the same across runtimes:

1. The command owns the workflow.
2. Workers receive a narrow task, the minimum context needed, and a read/write boundary.
3. Diagnostic workers return findings for the command to review.
4. The command merges outputs and resolves conflicts before updating project files. In Draft, the drafter writes its assigned atomic draft and returns the path and any nudges separately. The coordinating command verifies the file and owns project state updates.
5. The response reports what spawned, what fell back to prompt-run, and what ran locally.

## Worker Isolation Preflight

Apply this gate before sending any worker brief, including briefings for command-local roles, retries and sequential runs. It governs every native and fallback dispatch and overrides later instructions that mention a fresh context or an available agent.

1. Define the role's exact inputs, permitted tools and output scope before launch. The worker's task context must contain only the supplied brief and verified inputs. Exclude inherited conversation, attachments, prior worker output, and undeclared project instructions and memory. Require host-enforced access limited to those inputs and the approved purpose. Read-only project access still exposes materials outside the brief if the worker can browse the workspace.
2. Use only a launch allowed by the verified launch list below. Confirm the exact version, configuration, role and effective permissions from trusted host controls. Role metadata, a permission mode, a worker ID and worker self-reports cannot establish isolation. Coordinators never probe or self-certify. Maintainers test new configurations in a separate synthetic project, checking launch metadata for inherited context and requiring denial of access to an unrelated synthetic file.
3. When no native launch qualifies, use a listed clean fallback. Supply only verified excerpts or exact approved input bytes in the order the command requires. Enforce all tools disabled and no workspace access for read-only fallbacks regardless of role metadata. Only the drafter assigned to write may use the exact atomic output write listed below. The coordinator owns all other project writes.
4. If both paths lack a verified boundary, withhold the brief. Mark the pass unverified and stop any stage that requires the worker. Use a local diagnostic only where the command permits it, with its result labeled unverified. Report an isolated fallback only if it ran within the verified boundary.

An authorized researcher on a verified native path may use purpose-scoped public lookup tools with a sanitized question and no manuscript access. For a tool-free research fallback, the coordinator gathers or accepts authorized sources and supplies the relevant verified excerpts. An unresolved research gap stays open.

### Verified Launch List

| Launch | Eligible roles | Required evidence |
|--------|----------------|-------------------|
| Native worker | None currently listed | Maintainers may add an exact host version, mode and role after documenting both enforced boundaries and the independent synthetic verification. |
| Claude Code CLI 2.1.353, independent restricted session | Read-only roles, plus a drafter with the single verified output write | [Claude Code observations and tested settings](#claude-code-observations-and-tested-settings) |
| Independently launched excerpt-only session on another host | Read-only roles | Use only documented host controls for the exact host and version that enforce fresh prompt-only context and disable all tools, workspace access and connectors. Require an existing independent synthetic verification of that configuration in addition to the host controls. The writing session may check this evidence and the effective settings. Any unverified configuration is ineligible. |

### Claude Code Observations and Tested Settings

The PR #6 live test on Claude Code 2.1.353 found parent-only markers attached as `queued_command` to two plan-mode native `Agent` calls. Every worker asked to open the unrelated synthetic fixture could read it, including workers in acceptEdits mode. Native `Agent` is ineligible for isolated work on the tested version and on unproven versions, including plan and acceptEdits. This also applies through T3 Code.

The repeat live test used standalone CLI sessions started with `-p --restricted --strict-mcp-config --no-session-persistence --permission-mode dontAsk` in clean, independent working directories outside the writer's project. The coordinator supplied the role and verified materials as one prompt on stdin. Start a new session without resume, fork, project settings, project instructions, memory or MCP servers. Use `--tools ''` for a read-only role. Startup metadata showed no tools or MCP servers, and the worker could not access the unrelated synthetic file.

For a worker assigned to write a new atomic draft, the tested session used `--tools Write` and inline `--settings` with `permissions.allow` limited to `Edit(./.manuscript/drafts/body/1-A-DRAFT.md)` and `Write(./.manuscript/drafts/body/1-A-DRAFT.md)` in a dedicated scratch directory. Substitute only the validated exact output path. Keep the writer's project outside the worker's scope. Include only the authorized new output and its parent directories in the scratch workspace. The trace showed only the exact output write, and the separate synthetic denial check blocked an unrelated file access. The coordinator verifies the result and transfers it to the authorized destination under Draft's existing no-overwrite rules. If the scoped write or isolated session is unavailable, pause before writing.

## Runtime Behavior

| Runtime family | Installed surface | Spawning expectation |
|----------------|-------------------|----------------------|
| Codex | skills, command mirrors, agent prompts, and `.toml` metadata | Apply the preflight to the native launch or the separate prompt-run fallback |
| Claude Code | flat commands plus agent prompts | Use a verified separate session for isolated workers on affected or unproven launches |
| Cursor, Gemini CLI, OpenCode, Copilot, Windsurf, Antigravity | nested commands plus agent prompts | Apply the preflight to the native launch or the separate prompt-run fallback |
| Manus and generic skills | bundled `SKILL.md`, commands, and agents | Use bundled prompts only through a launch that passes the preflight |
| Perplexity Desktop | guided local-MCP setup | Do not assume worker spawning; use connector-backed file reads and report no native agents |
| Kimi or other unlisted hosts | generic skills fallback unless a dedicated adapter exists | Same Scriveno prompt contract, host-owned model and spawning mechanics |

The model is host-owned. Follow the shared prompt and context contract within the host’s actual worker capabilities.

## Worker Envelope

Every worker instruction should name:

- `role`: the specialist perspective
- `objective`: the exact question to answer
- `inputs`: verified file bytes, excerpts or file paths that the host allows this worker to read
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

Report `prompt-run fallback used` when a separate session ran the prompt within the verified boundary. Report `parallel unavailable; sequential isolated analysis used` when independent contexts ran in sequence. For Council, verify the required isolation before running any first reader.

## Editorial workers

Catch Up and ordinary monitoring use zero workers. On explicit deep Director inspection use the installed `story-director` role read-only with only relevant sources. For [Council](editorial-council.md) freeze the same brief and source snapshot for `editorial-critic`, `editorial-advocate` and `editorial-editor`. Use isolated contexts with the active model and host. Sequential isolation is sufficient. Withhold other reports until all first readings are sealed. Report partial or unavailable isolation and preserve missing scores. Only the coordinator writes a review. A [checkpoint](workflow-decisions.md) can schedule these readings only within its authorized scope.
