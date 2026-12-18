---
description: Review a draft through three isolated editorial readings and preserve agreement, dissent, and verified evidence.
argument-hint: "[book | N | N-M] [--focus <area>] [--debate] [--compare | --final]"
---

# /scr:council

Read all drafted units by default. A unit number selects that unit's drafted scenes. A range includes both endpoints. Accept flags before or after the scope. `--focus <area>` sets an additional editorial priority. `--debate` permits one exchange after the first readings. `--final` assesses readiness and gives the appropriate publication handoff. `--compare [scope]` reads saved runs and performs no writes or agent calls. Accept `--focus` or `--final` with comparison to select the corresponding report set. Reject conflicting, repeated, or unknown options and empty scopes before starting workers.

## Set up the review

1. Locate the active `.manuscript` and installed Scriveno data directory. Let the Council helper derive the same bare track slug as editorial memory. If the writer supplied a track, verify it against the active branch before starting. Load the work type and its terminology from the installed `CONSTRAINTS.json`. Use the brief and guide to identify the intended audience and the protections returned by the input helper to identify passages to preserve.
2. Verify that the host can run three fresh contexts on the same model with read access confined to each role's supplied material. Native or sequential sessions with a shared workspace do not meet this requirement, even if their tools are read-only. Use isolated sessions with tool access disabled or with a host-enforced read boundary limited to that role's inputs. Keep the manuscript root, project filesystem, Council reports, checkpoints, and other workers out of each context and tool scope. Report unknown model identity if the host cannot confirm it. If the host cannot enforce the required isolation, stop before writing Council artifacts and offer ordinary editor review using the active profile. A capability check alone needs no access to drafts or other project data. With the writer's explicit agreement, you may give a clearly labeled single-session exercise in chat. Its verdicts are non-independent and cannot become a complete Council report.
3. Use the installed `lib/council.js` to validate the request and open or resume a run. See `docs/editorial-council.md` for helper operations and payloads. Supply the direct writer authorization on standard input for every mutation. Provide the confirmed scope, focus, model, isolation mode, and a byte budget suitable for the host. Choose the budget after accounting for the command, role prompt, private carryover and reply space. Keep the same budget and options when resuming. The helper hashes draft bytes and relevant context, including uncommitted edits. A complete matching run is already available. Show its synthesis or offer a compatible comparison. For an undrafted scope, show the gap and offer the appropriate drafting or planning command.

## Run three first readings

Give each worker only its installed role prompt and the same verified inputs, work-type lens, chunk order, focus and evidence requirements. The coordinator calls `inputs` for common references and protected passages, `text` for verified excerpts, and `progress` for that role's private checkpoint. Pass the provided text of STYLE-GUIDE.md first when present. Use the same opaque source labels for every role. Keep file paths and helper commands in the coordinator and translate citations back to draft references before validating. Pass only the returned protected anchors and preservation intent. Keep the decision log, reviewer feedback, project paths and previous reports entirely outside first readings. Preserve the original reading order and identify any undrafted units.

- Strict Critic, `agents/editorial-critic.md`.
- Lenient Advocate, `agents/editorial-advocate.md`.
- Moderate Editor, `agents/editorial-editor.md`.

Use the same scene boundaries for each role. A chunk's overlap is the previous chunk's last scene reference. Include only the same short tail excerpt for each role when it fits the budget. If it cannot fit, identify the lost overlap. The coordinator records one checkpoint per fully read chunk with its ordered draft paths and a private evidence log. Record carryover losses in the notes. For an interrupted chunk, identify unread spans and retry that chunk from its beginning. Each role reads its own notes and consults original passages for a final cross-book pass before presenting a first reading. For a one-unit review, the pass checks the connections among its selected scenes or spans. Only the coordinator writes checkpoint files. Publish the reading reports after all three first readings arrive.

Verify each observation against the frozen content. Require an exact, unique passage anchor and a `.manuscript`-relative draft path. Include a heading or location in the observation where useful. Expand ambiguous short anchors until they occur once. Keep factual contradictions distinct from judgments. Mark unsupported claims as unverified in the report summary. Preserve the reviewer who disagreed, including a lone valid finding. Coordinate the same issue slug for the same evidence after receiving the independent reports. Leave missing scores blank. Verify evidence and preserve the first-round reports before any requested debate.

## Close out or compare

For a requested debate, give all three reviewers the first-round reports and ask each for one response about a specific disputed passage and its implications for the reader. Save the three responses together. Keep any judgments they still dispute. A missing or failed response leaves the requested run partial. Retry just the missing work when the snapshot matches. If inputs changed, keep the previous run and begin a new one. Identify incomplete coverage, missing spans, context losses and freshness limits in the writer summary.

Show agreement, meaningful disagreement with reasons, passages worth preserving, and up to three actions supported by the review. Use stable finding IDs to reference passages. Consult confirmed active-track dispositions where the editorial memory helper is installed. Surface each applicable decision once and suppress an accepted, rejected, deferred or protected concern as a new recommendation. Bring it back only on changed evidence or the writer's request, explaining the reason. Suggest `/scr:editor-review --finding <id>` for an open editorial choice. The reports provide choices for the writer. Only a separately authorized editing command applies prose changes.

For comparison, list runs for the selected scope and track. Choose the latest two distinct complete snapshots with compatible scope, track, focus, and final-mode settings unless the writer selects a different pair. Compare recurring and new issues and preserve each role's reasoning. Call an observation missing on unchanged source evidence unverified. Call an observation missing on changed or absent source evidence possibly resolved and verify the original concern against the revision before claiming a fix. Identify the two snapshots and their coverage. If there is no comparable pair, show which compatible report is missing and give a runnable next step.

In final mode, identify remaining writer decisions, coverage and evidence of preparation for publication. Refer the writer to `/scr:prepublish-review`, `/scr:compliance-check` or the appropriate packaging command. Approval and publication remain with those workflows. Council artifacts belong under `.manuscript/reviews/council/` and cannot satisfy standard review coverage, change review state, trigger an automatic save, or change manuscript files.

## Agent and Automation Status

Give a brief status block before `Next commands:` on every outcome.

```text
Agent status:
Trigger: /scr:council {scope and mode}
Spawned agents:
- critic: {actual isolated invocations or none}
- advocate: {actual isolated invocations or none}
- editor: {actual isolated invocations or none}
Local operations:
- isolation and model: {verified details or unknown}
- read coverage: {sources read per reviewer and undrafted gaps}
- reports: {complete, partial, existing, or none}
- debate: {completed, pending, or none}
Auto-invoked:
- none
Why: Council reports and comparisons leave writer choices with the writer.
```

When applicable report `prompt-run fallback used` for sequential isolated sessions. Call an agreed chat exercise `single-session exercise`. If the helper or needed worker prompts are unavailable, offer the installed `/scr:editor-review` and report which prerequisite is missing. Check the installation before reporting an absent helper or a missing role prompt. Keep this distinct from missing isolation.

## Response Contract

Every writer-facing response must end with one to four next-command suggestions. Each suggestion must include a short explanation of what that path will do.

The final visible section of every writer-facing response must be the `Next commands:` block. This applies to successful completion, partial completion, blocked, stopped, validation-failed, and prerequisite-missing responses. Do not end with only a summary, report, checklist, external action, upload instruction, or prose-only options.

Use the invocation style for the active runtime when writing command suggestions. Source command IDs use `/scr:*`; Claude Code installed commands use `/scr-*`; Codex installed skills use `$scr-*`. Suggest only runnable Scriveno commands that exist in the installed command surface. Do not invent adjacent workflow names.

Use this format:

```markdown
Next commands:
- `/scr:...`: One short sentence explaining what this path will do.
- `/scr:...`: One short sentence explaining what this alternate path will do.
```

If exactly one path is clearly best, provide one suggestion. If two, three, or four useful paths exist, show them as alternatives. Do not force a linear path when the writer has a real choice.

Filter each recommendation by installed surface, work type and host capability before ranking. Exclude the triggering command. Follow the shared read-only sweep and keep the writer in control of any action. If the host lacks reviewer isolation, use an available ordinary review or help route. In a guided host, give instructions for opening the command file using the local files connector.

If the command stops because a prerequisite is missing, suggest the command that fixes the prerequisite. Keep every explanation practical and writer-facing.

Every writer-facing response ends with `Next commands:` and one to four installed commands, each with a practical reason. Use the active runtime's invocation style. For a blocked or partial run, offer a command that addresses the specific gap. For comparison or an existing complete run, offer the writer's next editorial or lifecycle decision. In final mode, offer the applicable readiness check.

```markdown
Next commands:
- `/scr:editor-review --finding <id>`: Decide how to handle the finding.
```
