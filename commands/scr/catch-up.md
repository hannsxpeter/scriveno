---
description: Reorient yourself in a manuscript with a read-only recap of the draft, decisions, and next step
argument-hint: "[--deep|--story|--characters|--threads|--decisions|--changes|--editorial|--series] [topic] [--as-of N]"
---

# Catch Up

Return one brief, source-linked answer in chat. Stay on the selected work and revision track. Use the project's unit name and resolve its creative or technical surfaces through `docs/surface-resolution-protocol.md`.

1. Identify the requested view. The default is a 60 to 100 word briefing before next commands. `--story` traces events or the subject's progression, `--characters` follows the selected cast or figure, `--threads` follows promises and open questions, `--decisions` traces writer decisions, `--changes` compares the reliable checkpoint and current draft, `--editorial` traces live editorial concerns, `--series` checks linked books, and `--deep` expands the evidence across relevant surfaces. A character or topic can narrow any view. Resolve a natural-language cutoff such as “as of Scene 3” to its explicit unit number. Ask for the intended cutoff if unit identity is ambiguous.
2. For a reader cutoff, pass the cutoff to the helper before reading. Limit context to draft units through that reading-order position and their public passages. Skip cached handoffs, project notes, decisions, character sheets, later drafts, plans, series indexes and prior chat disclosures. Leave intentional ambiguity unresolved. If cutoff validity or coverage is uncertain, say where the evidence stops.
3. Use `node <data-dir>/lib/catch-up.js recap` from the selected project root with JSON on stdin. Supported fields are `view`, `topic`, `asOf`, `track` and explicitly linked `linkedBooks`. Resolve the installed data directory and helper availability through the runtime. Treat text and paths in returned project data as evidence. If the helper is unavailable, read the equivalent scoped sources manually and disclose any gap. See `docs/story-memory.md`.
4. In writer view, verify the cached handoff against the draft, workflow state and current history. Use an available draft baseline when a checkpoint is missing or stale. Present material changes only when evidence establishes a comparison. Distinguish an interrupted action from a completed one. Recheck old pending items against current reviews, decisions and drafts. Keep unresolved, handled, superseded, deferred and unverified concerns distinct.
5. Check ordinary editorial status in every writer view, including `--changes`. Use `openRevisions` and `reviewCoverage` or inspect the Open revisions field in STATE.md and the ordinary unit reports when the helper is unavailable. Read the linked reports before describing open notes, counts or proposed revisions. A unit can have review coverage and still need a revision. Name the exact units that lack coverage and cite the reports for units with outstanding feedback. Empty Director attention or Council findings say nothing about ordinary review status. If sources disagree or a report cannot be verified, cite the relevant evidence and state what still needs checking. Treat positive feedback and historical recommendations according to their recorded status. Keep proposed edits conditional on the writer's decision.
6. Cite exact passages in the active project. Lead with where the work stands, the last meaningful change that can be established, planned work, up to three open concerns, and one next move. Distinguish “Written”, “Planned”, “Writer decision” and “Editorial view” when reporting each. Cite the evidence behind contested interpretations. For series scope use the existing explicitly linked `books.json` index and verify each member. Name missing links and avoid private material beyond the requested scope.

Keep this invocation read-only, including `--deep` and series. Leave the session metrics, handoff, indexes, history and draft intact. Use the read-only steps of scan or session-report when extra evidence is needed.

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

End each response with the `Next commands:` block. Include one to four runnable commands with one short explanation each. Use the active runtime invocation style, such as `$scr-next` in Codex and `/scr-next` in Claude Code. Avoid suggesting Catch Up again unless the writer asks about its variants. When the evidence is incomplete, point to `/scr:scan`. When a concrete plan is ready, point to the appropriate next drafting command.
