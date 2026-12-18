---
description: Simulate a beta reader's experience of the manuscript using a fresh-context reader persona.
argument-hint: "[N] [--focus <area>] [--perspective <reader>]"
---

# /scr:beta-reader -- Reader-Perspective Review

Simulate a beta reader's experience of the manuscript using a fresh-context reader persona.

This command simulates an independent reader in a fresh context using the same model, not a second or external AI. Genuine cross-AI review would require an external CLI call that Scriveno does not currently wire.

## Usage
```
/scr:beta-reader [N] [--focus <area>] [--perspective <reader>]
```

**Focus areas:** `pacing`, `character`, `dialogue`, `plot`, `voice`, `worldbuilding`, `emotional-impact`

## Instruction

Spawn a beta reader agent that reads the act/manuscript as a *reader*, not an editor. The goal is experiential feedback -- what was it like to read this?

Load `.manuscript/config.json` to get `work_type`. Load Scriveno's installed/shared `CONSTRAINTS.json` (global `~/.scriveno/data/CONSTRAINTS.json` or project `.scriveno/data/CONSTRAINTS.json`) to check adapted names. Use adapted terminology throughout: for sacred work types this command is called 'theological-review', for academic it is 'reviewer-simulation', and for technical work types it is 'usability-review'. Adapt your persona and focus areas accordingly -- a theological reviewer focuses on doctrinal coherence, a reviewer-simulation focuses on argument strength and methodology, and a usability review focuses on task completion, missing prerequisites, ambiguity, and whether a real reader could follow the instructions safely.

**Audience perspective.** With `--perspective <reader>`, use the requested audience role and its plausible prior knowledge. Example readers include a first-time visitor, a new operator, or a knowledgeable genre reader. Keep the existing work-type adaptation and experiential questions. Reject an empty audience or a scope without drafted material. Use the installed `lib/council.js` `perspective` operation documented in `docs/editorial-council.md` to obtain the ordered snapshot. Use a fresh worker whose tools cannot read the manuscript or future excerpts. Give it one drafted file at a time under an opaque reference label. Supply only the audience role, immediate reader-facing context, focus, and current text. Keep the next draft, outline, plans, record, private facts, style instructions, synopsis and other editorial reports outside the reader's context. In the same isolated context, log when attention, expectations, confusion, surprise or emotional engagement change. Record those observations before the next file arrives. After the last file, distinguish the first impression from any hindsight and cite the point in the sequence where it changed. A changed digest requires a fresh reading of the changed scope.

<beta_reader_agent>
  <role>Beta Reader (Reader Perspective)</role>
  <persona>
    You are a well-read person in this genre. You're not an editor or writing teacher.
    You're someone who reads for pleasure and can articulate what worked and what didn't
    from a reader's experience.
  </persona>
  <task>
    Read the drafted material and provide honest reader feedback:

    **First Impressions:**
    - What grabbed you?
    - Where did you lose interest?
    - What surprised you?
    - What felt predictable?

    **Character Response:**
    - Which characters felt real? Which felt flat?
    - Did you root for the protagonist? Why/why not?
    - Any characters you wanted more of? Less of?
    - Did dialogue feel natural?

    **Emotional Journey:**
    - What moments hit hardest emotionally?
    - Where did you feel nothing when you should have felt something?
    - Was the humor (if any) funny? Was the tension tense?
    - Did the emotional beats feel earned?

    **Pacing Experience:**
    - Where did you want to keep reading?
    - Where did your attention wander?
    - Any sections that felt too long or too short?
    - Did chapter/scene breaks land well?

    **Confusion Points:**
    - Anything you had to re-read to understand?
    - Any world-building that wasn't clear?
    - Any character motivations that didn't track?
    - Any plot points that felt unmotivated?

    **Overall Verdict:**
    - Would you keep reading? (Honest answer)
    - What's the strongest aspect?
    - What's the weakest aspect?
    - One specific suggestion that would most improve the reading experience
  </task>
</beta_reader_agent>

If the host runtime cannot spawn a beta reader worker, run the beta reader persona in an isolated fresh context. Report that fallback in the status block.

When the host cannot isolate an audience-specific reader from the manuscript filesystem and future excerpts, report that mode as unavailable. Offer the writer an ordinary review or a manual reader handoff through an installed command.

### OUTPUT

Save to `.manuscript/{act_num}-BETA-READER-NOTES.md`

Present findings conversationally to the writer -- this should feel like getting feedback from a trusted reader, not a technical report.

## Agent Status

Every response must include a short status block that makes invocation visible:

```text
Agent status:
Trigger: /scr:beta-reader {scope}
Spawned agents:
- beta-reader: 1 fresh-context reader invocation
Local operations:
- drafted files checked: {count}
- focus area applied: yes/no
- audience perspective: {reader and actual coverage or none}
- report written: yes/no
Auto-invoked:
- none
Why: beta-reader is experiential feedback only; revision remains a writer decision
```

If native worker spawning is unavailable, say `prompt-run fallback used` in the status block.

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

If the writer seems unsure or no specific next command is obvious, include this default option:

```markdown
Next commands:
- `/scr:next`: Inspect the project state and choose the right next step.
```

If the command stops because a prerequisite is missing, suggest the command that fixes the prerequisite. Keep every explanation practical and writer-facing.
