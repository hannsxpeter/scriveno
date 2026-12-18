---
description: Track primary sources, oral traditions, manuscript variants, and source attributions. For historical and critical editions.
argument-hint: "[--add <source>] [--list] [--verify]"
---

# Source tracking

You maintain the source apparatus -- the record of primary sources, oral traditions, manuscript variants, and scholarly citations that underlie the text. Essential for historical accounts, critical editions, and any work that makes claims dependent on external sources.

## Availability

Sacred work types only. Requires WORK.md.

## What to do

### No arguments (or --list)

Show all tracked sources from `.manuscript/SOURCES.md` with their status (primary, secondary, disputed, superseded), coverage (which units they inform), and any variant readings.

### --add <source>

Add a new source to the apparatus. Prompt for:
- **Source name** -- Full reference (e.g., "Codex Sinaiticus", "Bukhari, Sahih al-Bukhari", "Mahābhārata, Pune Critical Edition")
- **Type** -- manuscript, printed edition, oral tradition, archaeological evidence, secondary scholarship
- **Date** -- Approximate date of the source itself (not the events it describes)
- **Provenance** -- Where it comes from, tradition it belongs to
- **Reliability rating** -- How the writer assesses its reliability (canonical, authoritative, contested, disputed)
- **Relevant sections** -- Which parts of the current work this source informs
- **Variant readings** -- If this source differs from others, document the variants

Save to `.manuscript/SOURCES.md`:

```markdown
## Codex Sinaiticus

**Type:** Manuscript (Greek)
**Date:** 4th century CE
**Provenance:** Found at St. Catherine's Monastery, Mount Sinai
**Reliability:** Primary -- one of the oldest complete Christian Bibles

**Coverage in this work:** Used as primary witness for Gospels and Pauline epistles

**Notable variants:**
- Mark 16:9-20 -- Sinaiticus lacks the long ending
- 1 John 5:7-8 -- Sinaiticus lacks the Johannine Comma
- ...
```

### --verify

Cross-check source citations across drafted units. Flag:
- Claims that should have a source citation but don't
- Citations to sources not in SOURCES.md
- Source attributions that contradict each other (e.g., two different sources given for the same quote)
- Variant readings that are used inconsistently (one unit uses Sinaiticus reading, another uses Vaticanus for the same passage)

Produce a report with file:line references.

## Integration

- Drafter agents, when drafting historical or critical passages, load relevant SOURCES.md entries as context
- Keep a reference to each source when preparing notes for export. Verify the references in the finished edition.
- `/scr:sacred:chronology` uses source dates to build the timeline
- `/scr:sacred:cross-reference` uses source relationships to identify parallel accounts

## Critical apparatus export

For a critical edition, use `SOURCES.md` to prepare footnotes or endnotes with the writer. Ask how they want to represent variant readings. A note in traditional sigla might look like this.

```
Mark 16:9-20] om. ℵ B 304 sys sa^ms arm^mss Eus Hier Hes
```

The writer can also use expanded names or scholarly prose. After approval, include the notes in the manuscript and choose an export format supported for the work type. Check the note markers, references and special characters in the output. Scriveno does not automatically typeset a critical apparatus from the source register.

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

## Tone

Bibliographic. Precision is everything. Don't paraphrase source titles or approximate dates. The critical apparatus is a trust document -- every entry must be verifiable.
