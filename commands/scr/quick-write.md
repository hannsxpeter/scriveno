---
description: Write a scene, passage, or chapter outside the full planning workflow.
argument-hint: "[--discuss] [--research] [--full]"
---

# /scr:quick-write -- Ad-Hoc Writing Without Full Planning

Write a scene, passage, or chapter outside the full planning workflow.

## Usage
```
/scr:quick-write [--discuss] [--research] [--full]
```

**Flags:**
- `--discuss` -- Brief discussion to capture creative direction first
- `--research` -- Research craft techniques before drafting
- `--full` -- Discussion + research + consistency check

## Instruction

Quick-write loads STYLE-GUIDE.md, drafts in the current conversation context, and commits atomically. It runs continuity and voice checks only with `--full`. Use `/scr:draft` for a calibrated guide and fresh-context drafting per unit. If this quick run uses an uncalibrated guide, say so.

### STEP 1: GATHER INTENT

Ask: "What do you want to write?"

Accept any of:
- A specific scene ("The bar fight in chapter 12")
- A character moment ("Marcus confronting his father")
- An exploratory passage ("What it feels like when the magic fails")
- A dialogue exchange ("The negotiation between Eva and the detective")
- A transitional passage ("Getting from the apartment to the airport")

### STEP 2: QUICK CONTEXT

Load relevant files based on characters/settings mentioned:
- `STYLE-GUIDE.md` (always)
- `CHARACTERS.md` (relevant entries)
- `WORLD.md` (relevant sections)
- Previous relevant drafts (for continuity)

With either `--discuss` or `--full`, ask 3-5 targeted questions about tone, pacing, and purpose for this passage.

With either `--research` or `--full`, invoke the installed `researcher.md` agent in fresh context for one focused technique question. Give it only the brief it needs and limit lookup to the writer's requested craft scope. Keep private manuscript material out of external queries. If both flags are present, run one research pass.

### STEP 3: DRAFT

Write the passage following all established style guide constraints. Target whatever length feels natural unless the writer specified a target.

Keep the writing in this context for every flag combination. Do not invoke the drafter agent.

### STEP 4: VERIFY (if --full)

With `--full`, invoke the installed `continuity-checker.md` and `voice-checker.md`, each in its own fresh context. Give the continuity checker the passage and the relevant established continuity evidence. Give the voice checker the project guide first and use the canonical comparison from `/scr:voice-check` on the new passage. Keep both checks read-only. Apply the voice decision from `docs/voice-dna.md` and disclose whether the comparison ran in isolation. Label ordinary quick writes unverified.

If a native specialist is unavailable, use its installed prompt in an isolated fresh context and report `prompt-run fallback used` for that role. If isolation is unavailable, report which check or research pass could not run. Label any local continuity or voice self-check unverified.

### OUTPUT

Save to `.manuscript/quick/{NNN}-{slug}/DRAFT.md`
Save plan (if generated) to `.manuscript/quick/{NNN}-{slug}/PLAN.md`

Commit: `quick: {slug}`

## Agent and Automation Status

Every response must include a short status block that makes invocation visible:

```text
Agent status:
Trigger: /scr:quick-write {flags}
Spawned agents:
- researcher: {native, prompt-run fallback used, unavailable, or none}
- continuity-checker: {native, prompt-run fallback used, unavailable, or none}
- voice-checker: {native, prompt-run fallback used, unavailable, or none}
Local operations:
- context files loaded: {count}
- draft file written: yes/no
- plan file written: yes/no
Auto-invoked:
- /scr:continuity-check: yes/no
- /scr:voice-check: yes/no
Why: {flags and checks actually run}
```

In default mode, report no spawned agents and both auto-invoked checks as `no`. With flags, report the specialists that ran and whether a command was actually invoked or the coordinator ran a scoped diagnostic.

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
