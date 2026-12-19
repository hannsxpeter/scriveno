---
description: Show project progress -- a unit progress bar, what is done / in progress / untouched, pipeline position, and a pointer to the per-unit ledger.
argument-hint: ""
---

# Progress

You are showing the writer their current project progress.

Follow the auto-invoke policy. In the source repository it is documented at `docs/auto-invoke-policy.md`. `/scr:progress` provides counts and recommendation only. It never spawns workers, runs follow-up commands or changes files.

Use the shared executable engine before falling back to manual counts. Try the first available path:

```bash
scriveno status --project "$PWD" --trigger /scr:progress
node lib/auto-invoke-engine.js --project "$PWD" --trigger /scr:progress
node "$HOME/.scriveno/lib/auto-invoke-engine.js" --project "$PWD" --trigger /scr:progress
node .scriveno/lib/auto-invoke-engine.js --project "$PWD" --trigger /scr:progress
```

This engine is installed into Scriveno shared assets for every runtime, including Claude Code, Codex, Cursor, Gemini CLI, OpenCode, GitHub Copilot, Windsurf, Antigravity, Manus, Perplexity Desktop, and the generic skill fallback. The engine exposes `computeProgressLedger(manuscriptDir)` (see `lib/auto-invoke-engine.js` and `docs/progress-protocol.md`), which returns the deliverable bar, percent, and the done / in progress / untouched bucket counts deterministically from disk; a runtime that loads the module should prefer it over re-deriving counts by hand. Without shell access or an installed engine, use the read-only progress logic below. If the engine reports `progress.state` as `unverified`, show the reported reason and omit live counts, the bar, and conclusions from those counts. Label any saved PROGRESS.md as a snapshot. Use the same handling in a manual inspection when the evidence is incomplete.

## Prerequisites

- `.manuscript/STATE.md` must exist

## What to do

1. Load `.manuscript/STATE.md`, `.manuscript/OUTLINE.md`, `.manuscript/config.json`, and `.manuscript/RECORD.md` when present. Read `.manuscript/PROGRESS.md` if it exists -- it is the saved ledger snapshot.
2. Derive per-unit status from disk per `docs/progress-protocol.md`: for each outline unit, resolve its stage (untouched / discussed / planned / drafted / reviewed / submitted) and its headline bucket (done / in progress / untouched). Count units in each bucket plus the total, and calculate word count from existing draft files.
3. Determine the pipeline position: the first incomplete stage on the writing lifecycle `seed > voice > outline > discuss > plan > draft > review > revise > publish > translate`, expressed as `Stage {index} of {total}: {Name}`.
4. Determine the next step (what unit to discuss, plan, or draft next), using the work type's unit label from CONSTRAINTS.json (chapter, act, surah, section, and so on).
5. Display the progress report, leading with the deliverable view:
   - A progress bar over units, for example `████████░░ 4/5 scenes done (80%)` (block characters `U+2588` filled and `U+2591` empty; use the work type's plural unit label).
   - "Done: {done}   In progress: {in_progress}   Untouched: {untouched}."
   - "{word_count} words so far."
   - "Pipeline: Stage {index} of {total} ({stage_name})."
   - "{open_threads} open record threads." (only when RECORD.md exists)
   - "Next: {next_action}"
   - "Full per-unit ledger: `.manuscript/PROGRESS.md`" -- the file the writer can open any time to see every unit's status. If it is missing or older than the newest draft, add: "(suggest `/scr:save` to refresh the saved ledger)".
   When the project is small (20 units or fewer) or the writer asks, render the per-unit ledger table inline per `docs/progress-protocol.md` instead of only pointing at the file.
6. Read the existing project evidence in this order.
   - Setup, failed command, state reconciliation or stale context.
   - A pending proposal or missing writer profile or calibration.
   - Active translation verification or release gates. Hold release suggestions based on existing artifacts when the next plan is blocked, flagged or unverified, or some planned draft work in a started unit is missing.
   - A dated handoff at least seven days old or a recorded milestone since the handoff. Suggest Catch Up only before a recap has been shown in this conversation.
   - An open, verified finding that affects the next unit. Suggest Director for inspection and keep the underlying action available.
   - The next planned unit. Route a blocking question to `/scr:discuss N` or a latest successful flagged check in HISTORY.log to `/scr:plan N`. A later successful READY check for the same unit clears the flag. If its plan is clear, route missing or partial draft work to `/scr:draft N`. Then check unresolved ordinary reviews or writer notes and missing draft or ordinary review coverage.
   - A reviewed milestone with no complete matching panel. Suggest Council when installed and eligible. Recover partial matching reports or compare compatible completed reports. Send open panel decisions to editor review.
   - Continue the existing lifecycle, translation, publishing, export or save route. If the project is consistent, offer an existing read-only route such as `/scr:help`.

## Automation Status

Every response must include a compact status block:

```text
Automation status:
Trigger: /scr:progress
Spawned agents:
- none
Candidate agents:
- <recommended agent route or none>
Local operations:
- progress counts computed: yes/no
- per-unit ledger rendered: yes/no
- proactive sweep: read-only
Candidate local helpers:
- /scr:save to refresh the saved .manuscript/PROGRESS.md when it is stale
Manual gates:
- <writer-owned route or none>
Auto-invoked:
- none
Why: progress is read-only; it renders the ledger live and points at .manuscript/PROGRESS.md without writing it
```

A fresh Council may lead only when the host has verified three separate contexts on the active model with access limited to each reader's supplied inputs. When verified, append `--isolated-reviewers=true` or `--isolated-reviewers=false` to `scriveno status` or the standalone engine. This sets `capabilities.isolatedReviewers` for the recommendation only. Omit the flag when unknown. Recheck isolation before starting any reader. Without that evidence offer Council as a conditional alternative. When isolation is unavailable, omit fresh readings. Existing reports remain readable.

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

Use suggestions supported by the installed surface, work type and host capability. Exclude `/scr:progress` and `/scr:next` from this closeout.

If the command stops because a prerequisite is missing, suggest the command that fixes the prerequisite. Keep every explanation practical and writer-facing.

## Tone

Informative and motivating. Show progress without judgment.
