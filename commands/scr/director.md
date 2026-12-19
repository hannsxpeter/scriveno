---
description: Inspect source-linked story continuity, reader knowledge, obligations, and revision impact on the active manuscript
argument-hint: "[--focus <topic>|--impact <unit>|--deep|--refresh]"
---

# Story Director

Inspect the selected manuscript and track. Keep decisions and prose under the writer's control. Resolve work type and surfaces using `docs/surface-resolution-protocol.md`. Use the model, evidence and settings in `docs/story-memory.md`.

## Inspect in chat

1. On direct invocation, resolve the manuscript and any specific scope. Read the selected draft passages, `RECORD.md` and applicable cast, timeline, world, procedure or claims surfaces. In writer view, check the current `RECORD.md` independently of the prior snapshot. Report it absent only after checking the selected manuscript. If the file cannot be inspected, report that limit. Treat the draft as evidence of what the reader has seen. Treat plans, possibilities and editorial opinions as provisional. Resolve the reading-order position before handling an as-of request. Exclude the private inputs and later text from a reader-limited assessment.
2. Ordinary inspection and Observer events launch no additional workers. Extract scoped observations in the current context. On an explicit `--deep` request, invoke the installed `story-director` agent as a read-only specialist in a fresh context. Give it the question, selected track and only the evidence the diagnostic needs. Apply any reader cutoff to all supplied material and keep later text and private writer inputs out of the context. If a native role is unavailable, use the installed agent prompt as an isolated prompt-run fallback. If isolation is unavailable, inspect the available sources locally and report deep verification as unavailable.
3. Use `node <data-dir>/lib/story-director.js inspect` with JSON on stdin to validate source-linked observations and current editorial findings. Use narrow evidence and stable observation IDs. If the helper is unavailable, inspect the available sources and state the coverage. Report whether a specialist, isolated prompt-run fallback or local inspection supplied the observations.
4. For `--focus`, narrow the reading and report to the topic. For `--impact N`, compare a previous snapshot with the current or hypothetical revision. Check later units, cast and subject entries, tables of dates, approved obligations and explicitly linked books where the writer requested cross-book scope. Trace the proposed change through those sources. Report a contradiction only when both exact anchors establish the same referent, event or rule in the same applicable context and state mutually exclusive facts. A repeated label alone cannot establish identity. Separate what each passage says about a person, location, route, cause or constraint from any connection the reader would have to infer. Check each link independently. If a passage establishes a location, leave the path to it unresolved unless the text also specifies that path. Identify the unresolved reference and state any proposed consequence as conditional. Label inferred details and hypothetical effects explicitly. Report what the cited current text establishes, including any checks that still pass. Keep hypothetical changes in chat. The local `impact` helper accepts the prior assessment and supplied current observations. If the earlier snapshot is unavailable, say that comparison is unavailable and give a scoped inspection of the current evidence. Include any relevant current record entries you verified.
5. Check current Council findings and earlier writer dispositions. Use verified Council IDs and passage digests. Explain a reopened concern by citing the new evidence or writer request. Refer the writer to editor-review for a Council disposition. Keep a marked clue, deliberate mystery or abandoned thread in its recorded state. Verify that a payoff actually appears in the draft before calling it fulfilled.
6. Give a short overview, up to three urgent findings with passage links, one strength or choice worth preserving when supported, and one next action. Label observation, inference and current draft evidence distinctly. For a runbook, follow dependencies and failure paths. For nonfiction or sacred work, use its claims, evidence and questions. For poetry, inspect form or image patterns where relevant.

## Refresh the indexes

- A direct `--refresh` explicitly requests a local refresh. Pass `{ "authorized": true, "explicit": true }` to `node <data-dir>/lib/story-director.js refresh` on stdin with the verified observations and findings. Preserve the full scope. Supply `expectedRevision` from the inspection when refreshing an existing assessment.
- A host lifecycle can request refresh at a single preauthorized Assisted event. Call the monitor helper with the verified event, current snapshot and workflow authorization, and pass the same event to refresh. Assisted authorization covers only the configured write events. Catch Up and before-plan checks are read-only.
- No timer, second worker, autosave recursion, automatic remediation or canonical edit belongs to a refresh. If publishing fails or evidence changes, keep the previous complete generation and report what needs fresh inspection.

## Learning

In Learning mode, compare an authorized draft checkpoint with a writer-confirmed revision. Use `propose-lessons` from the editorial-memory helper to group repeated bounded corrections. Provide supporting and contrary passages, count, scope and confidence. Prompt the writer to accept, revise, narrow, reject or skip before recording any preference. Explain a conflict with the active style guide and use its separate amendment flow if the writer wants that change. See `docs/story-memory.md` for preference inspection, pausing, forgetting and restoration.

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

End each response with the `Next commands:` block. Include one to four runnable commands in the active runtime's invocation style and explain each in one short sentence. A normal inspection may point to `/scr:catch-up`, the appropriate planning step, or `/scr:editor-review`. When verified evidence is missing, suggest `/scr:scan`. Offer a deeper check or refresh only when needed and explicitly requested through the next command.
