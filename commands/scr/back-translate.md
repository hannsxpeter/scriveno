---
description: Translate the translation back to source language and show side-by-side comparison with drift annotations.
argument-hint: "<language> [--unit <unit>] [--report] [--register <name>]"
---

# /scr:back-translate -- Back-Translation Verification

Translate the translation back to the source language and show a side-by-side comparison with drift annotations highlighting meaning changes. This is the primary quality verification tool for translations per D-03.

## Usage

```
/scr:back-translate <language> [--unit <unit>] [--report] [--register <name>]
```

- `<language>` -- Target language code to verify (e.g., `fr`, `de`, `ja`, `ar`)
- `--unit <unit>` -- Scope to a specific translated unit instead of all units
- `--report` -- Generate a standalone back-translation report file

## Instruction

Coordinate two independent reviews per unit. The meaning review tests what the target text conveys. The style review tests how the target text reads against its approved language and register. Use the host's isolated contexts. No external translation API is required.

### STEP 1: LOAD CONTEXT

1. Load `.manuscript/config.json` for `source_language`
2. Load Scriveno's installed/shared `CONSTRAINTS.json` (global `~/.scriveno/data/CONSTRAINTS.json` or project `.scriveno/data/CONSTRAINTS.json`) -- check prerequisites: `back-translate` requires `translate`
3. Validate the `<language>` argument is in the `target_languages` list. If not:
   > Language "[language]" is not in your target languages. Configured target languages: [list].
4. Check prerequisite: translation exists for this language
   - Verify `.manuscript/translation/{lang}/drafts/` directory exists and contains files
   - If no translation found:
     > No translation found for "[language]". Run `/scr:translate <language>` first.

---

### STEP 2: MATCH UNIT FILES

List filenames under `.manuscript/drafts/body/` and `.manuscript/translation/{lang}/drafts/` to match originals and translations without opening the originals. With `--unit`, limit the list to the requested unit. Otherwise account for every source unit and translation. Record any missing partner in the report and leave that unit unverified.

### STEP 3: RUN THE INDEPENDENT REVIEWS

1. For each pair, read the translated text and run the blind meaning reviewer in a fresh isolated context without inherited conversation or manuscript access. Supply only the translated text and the source language code, plus the instruction to translate faithfully back into that language, preserving names, facts, omissions, uncertainty, quantities, and qualifications. Withhold the original, style prompts, glossary, and prior translation or review reasoning. Use the same boundary whether the host launches a worker or provides a separate prompt run. After sealing the back-translation, load the original source text from `.manuscript/drafts/body/{unit}-DRAFT.md` in the coordinator's context and compare it with the sealed result. Keep that result unchanged while aligning segments and annotating drift.
2. Run the target style reviewer in a separate fresh context. Confirm the target profile used for each unit from the translation's run report. Use `--register <name>` for an explicit comparison when that run evidence is missing, and disclose the historical gap. Read the approved profile for this work, language and register through `voice-profiles.js target <lang>/<register>`. Supply the approved target profile first, followed by approved terms, speaker cues and the translated text. Ask for evidence on target cadence, register, voice and intentional exceptions. Reuse the glossary conflict protocol from `/scr:translation-glossary` and require a writer decision for any unresolved approved terms.
3. Report meaning and style independently. Check names, numbers, units, quotations, negation, and qualifications in the meaning comparison. Material errors require a decision even when a high share of segments match. If isolation is unavailable, a review input is unavailable, or the review did not run with its required inputs, mark the affected review unverified. Exclude those units from verified fidelity statistics and block unattended progression for that language. A qualified reader's review counts as evidence only for the inputs that reader actually reviewed. A verification report supplies no writer approval.

### STEP 4: SIDE-BY-SIDE COMPARISON WITH DRIFT ANNOTATIONS

Present a three-column side-by-side comparison per D-03:

```
## Unit: [unit name]

| # | Original | Translation | Back-Translation | Drift |
|---|----------|-------------|------------------|-------|
| 1 | [original segment] | [translated segment] | [back-translated segment] | [annotation] |
| 2 | [original segment] | [translated segment] | [back-translated segment] | [annotation] |
```

**Drift annotation markers:**

| Marker | Meaning | When to Apply |
|--------|---------|---------------|
| **[OK]** | Meaning preserved | Back-translation conveys the same meaning as the original, even if wording differs |
| **[DRIFT: meaning shift]** | Semantic change | Back-translation differs from original in factual content, intent, or implication |
| **[DRIFT: tone shift]** | Register/emotion changed | Back-translation has different emotional register -- more formal, less urgent, different mood |
| **[DRIFT: omission]** | Content missing | Something present in the original is absent in the back-translation |
| **[DRIFT: addition]** | Content added | Something in the back-translation was not in the original |

**Annotation detail:** For each drift marker, add a brief explanation:
- `[DRIFT: meaning shift] -- "courage" became "recklessness", changing the character's motivation`
- `[DRIFT: tone shift] -- formal register replaced casual dialogue, losing character voice`
- `[DRIFT: omission] -- metaphor about the sea was dropped entirely`
- `[DRIFT: addition] -- explanation added that was not in the original text`

---

### STEP 5: SUMMARY STATISTICS

Summarize the scope checked, missing pairs, unverified reviews, and results. Calculate fidelity only from units with both reviews verified. If there are no verified units, report fidelity as unavailable.

```
Back-Translation Summary: [Language Name]
==========================================
Units verified: [count]
Total segments: [count]

Drift Analysis:
  [OK] -- meaning preserved: [count] ([percentage]%)
  [DRIFT: meaning shift]:    [count] ([percentage]%)
  [DRIFT: tone shift]:       [count] ([percentage]%)
  [DRIFT: omission]:         [count] ([percentage]%)
  [DRIFT: addition]:         [count] ([percentage]%)

Overall fidelity: [percentage]% of segments preserved meaning
```

**Fidelity assessment:**
- **90%+ OK** -- Excellent translation fidelity. Minor drifts are expected and acceptable.
- **75-89% OK** -- Good fidelity with notable drift areas. Review flagged segments.
- **Below 75% OK** -- Significant drift detected. Consider re-translating problem units using the existing `/scr:translate` workflow for the affected language.

---

### STEP 6: REPORT OUTPUT

**If `--report` is provided:** Write `.manuscript/translation/{lang}/BACK-TRANSLATION-REPORT.md` only when every unit in the full language scope has both reviews verified and no decisions are blocking progression. Scoped checks (including every `--unit` run), incomplete reviews, and blocked runs write `.manuscript/translation/{lang}/BACK-TRANSLATION-REVIEW.md` instead. Keep the previous full-language report intact and identify it as prior evidence. Include the actual scope and status in either report.

```markdown
# Back-Translation Report: [Language Name]

**Source language:** [source_language]
**Target language:** [language]
**Date:** [current date]
**Scope:** [all units or selected unit]
**Units verified:** [count]
**Review status:** [complete, partial, blocked or unverified, with reasons]
**Overall fidelity:** [percentage]%

## Summary Statistics

[Summary table from Step 5]

## Detailed Comparison

[Full side-by-side tables from Step 4, organized by unit]

## Recommendations

[Based on drift patterns, specific recommendations for revision]
```

**Always display** the summary to the writer, even without `--report`.

---

### OUTPUT

Present the summary statistics and top drift issues to the writer. If there are many segments, show the drift-flagged segments first. If a report was written, give its actual path.

```
Back-translation review for [Language Name]: [status]

Fidelity: [percentage]% ([assessment])
Segments: [OK count] preserved, [drift count] with drift

[If drift found]:
Top drift issues:
  1. [unit]: [DRIFT: type] -- [brief description]
  2. [unit]: [DRIFT: type] -- [brief description]
  3. [unit]: [DRIFT: type] -- [brief description]

[If --report]: Review saved to [actual report path]
[If high drift]: Consider re-translating problem units or reviewing with /scr:cultural-adaptation.
```

## Agent and Automation Status

Report separate results for the blind meaning reviewer and the target style reviewer. State whether each ran in an isolated worker, in an isolated prompt-run fallback, or remained unverified. Report skipped units, writer decisions still required, and the report path if written. Return a blocked stage to callers when any required verification or decision is outstanding.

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
