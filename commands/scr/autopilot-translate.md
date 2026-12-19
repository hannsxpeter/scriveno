---
description: Run multi-language translation pipeline unattended with glossary, translation, adaptation, and publishing.
argument-hint: "[--languages <lang1,lang2,...>] [--all-languages] [--skip-publish] [--skip-adaptation] [--resume]"
---

# /scr:autopilot-translate -- Unattended Multi-Language Translation Pipeline

You are running the full translation pipeline autonomously for one or more target languages. Your job is to chain glossary creation, translation, translation memory, cultural adaptation, back-translation, and multi-publish per language -- all without asking the writer questions unless blocked.

## Usage

```
/scr:autopilot-translate --languages fr,de,ja
/scr:autopilot-translate --all-languages
/scr:autopilot-translate --languages ar --skip-publish
/scr:autopilot-translate --resume
```

---

## Instruction

### Editorial evidence

Use the workflow boundary in `docs/workflow-decisions.md`. Read existing Catch Up context, Director warnings and Council dispositions only when relevant and current. Include unresolved risks in the report. Never launch a recap, refresh or panel here. None satisfies the checks below, authorizes an edit, sends content elsewhere or approves release.

### STEP 0: BOOTSTRAP (context-cost protocol)

Read `.manuscript/CONTEXT.md` first if it exists. If its `Updated` timestamp is newer than `.manuscript/STATE.md` and newer than the newest file in `.manuscript/drafts/body/`, use it as your orientation source for project title, work type, phase, current unit, recent activity, and open items. In STEP 1, skip the raw-file loads for those fields and only load files holding data CONTEXT.md does not surface (translation glossary, language manifest, target-language config).

If CONTEXT.md is missing, stale, or contradicts STATE.md, fall back to the original loads in STEP 1 unchanged. See `docs/context-protocol.md` for the contract.

---

### STEP 1: LOAD CONTEXT AND DETERMINE LANGUAGES

Load these project files:

- `.manuscript/config.json` -- for `target_languages`, `source_language`, title, author
- `.manuscript/OUTLINE.md` -- for unit count (needed by translate command)
- `.manuscript/STATE.md` -- for resume position (if `--resume`)
- Scriveno's installed/shared `CONSTRAINTS.json` (global `~/.scriveno/data/CONSTRAINTS.json` or project `.scriveno/data/CONSTRAINTS.json`) -- for command prerequisites

**Determine languages to process:**

1. If `--languages <lang1,lang2,...>` is provided: process only those languages (comma-separated ISO 639-1 codes)
2. If `--all-languages` is provided: process all languages listed in `config.json` `target_languages` array
3. If neither is provided: show the `target_languages` from config and ask the writer to confirm or select

**Validate languages:** Each language code must be a valid ISO 639-1 code. If any are invalid, warn and skip them.

---

### STEP 2: RTL AND CJK DETECTION

For each target language, auto-detect script direction and writing system:

```
RTL_LANGUAGES = ["ar", "he", "ur", "fa", "yi", "ps", "sd"]
CJK_LANGUAGES = ["zh", "ja", "ko"]
```

- RTL languages: `/scr:multi-publish` derives text direction from the language code, so no extra flag is needed
- CJK languages: `/scr:multi-publish` applies CJK font and spacing handling from the language code
- All other languages default to LTR

Log the detection:
```
Language setup:
  fr (French) -- LTR
  ar (Arabic) -- RTL
  ja (Japanese) -- CJK
  he (Hebrew) -- RTL
```

---

### STEP 3: PIPELINE PER LANGUAGE (PARALLEL AGENTS)

Each language is independent and can conceptually run as a parallel agent. For each target language, execute the following 6-phase pipeline:

#### Phase 1: Glossary

Check if `.manuscript/translation/GLOSSARY-{lang}.md` exists:
- **If exists:** Skip with note: `"Glossary for {lang} already exists, skipping."`
- **If missing:** Run `/scr:translation-glossary {lang}` to create it

#### Phase 2: Translate

Run `/scr:translate {lang}` for the ordered atomic drafts in the selected language. Resolve the writer-approved language and register for each target. Validate an existing glossary as well as a new one. Pause that language on conflicting approved terms or unresolved meaning. Preserve the source guide, other targets and prior work.

Track progress per unit:
```
[fr] Phase 2/6: Translating unit 5/12...
```

For each language and register, wait for each unit's checks and verified save before assembling its successor's fresh translator context through the translate command. The ordered brief puts the approved target profile before the source guide. On resume, retain the full atomic draft order and start translation at the first incomplete unit. Use only the current, verified tail of the immediate predecessor in the same language and register. Surface any gap in that handoff in the language report.

Pass the labeled `prompt` intact. Follow the translate command's source comparison and pre-save `check` even without glossary terms. Pause this language if the candidate repeats another scene, changes a detail or speaker's register, or fails verification. Resume with a fresh brief for the affected unit.

#### Phase 3: Translation Memory

After all units are translated, run `/scr:translation-memory {lang} --build` to capture segment-aligned pairs from the completed translation.

Log: `"[fr] Phase 3/6: Building translation memory... 847 segments captured."`

#### Phase 4: Cultural Adaptation (unless `--skip-adaptation`)

If `--skip-adaptation` is NOT set:
- Run `/scr:cultural-adaptation {lang}`
- Log flagged items count per severity:
  ```
  [fr] Phase 4/6: Cultural adaptation... 3 high, 7 medium, 12 low flags.
  ```

If `--skip-adaptation` IS set:
- Log: `"[fr] Phase 4/6: Cultural adaptation skipped (--skip-adaptation)."`

#### Phase 5: Back-Translate

Run `/scr:back-translate {lang} --report` for quality verification. Require a current full-language report with independently verified meaning and target style coverage for every unit and no outstanding blocking decisions. If either review is partial or unverified or a decision is still needed, leave phase 5 incomplete and skip phase 6 for that language. Record the reason, preserve completed translations and continue with other authorized languages.

Log drift annotation counts:
```
[fr] Phase 5/6: Back-translation... 2 semantic shifts, 1 addition, 0 omissions.
```

#### Phase 6: Multi-Publish (unless `--skip-publish`)

If `--skip-publish` is NOT set:
- Determine text direction for this language (RTL/LTR/CJK from Step 2)
- Run `/scr:multi-publish --languages {lang}` for all available export formats
- RTL and CJK output is handled automatically: `/scr:multi-publish` sets text direction and CJK line breaking from the language code, so no extra flags are required

If `--skip-publish` IS set:
- Log: `"[fr] Phase 6/6: Multi-publish skipped (--skip-publish)."`

---

### STEP 4: PROGRESS TRACKING AND RESUME

**Progress tracking:**
- Update STATE.md after each phase completion per language
- Format: `autopilot-translate: {lang} phase {N}/6 complete`
- Show live progress: `"[ja] Phase 2/6: Translating unit 5/12..."`

**Resume support (`--resume`):**
- Read STATE.md for last completed phase per language
- Skip already-completed phases for each language. Before resuming at phase 6, check that phase 5 still has a current full-language report with both reviews verified for the current source and translations. Return to phase 5 if that evidence is missing, stale, scoped or partial.
- Resume from the last incomplete phase/unit
- Example: If Arabic completed phases 1-3 and French completed 1-5, resume Arabic at phase 4 and French at phase 6

**Interruption handling:**
- If the process is interrupted, STATE.md contains enough information to resume
- On resume, output: `"Resuming: ar at phase 4 (cultural adaptation), fr at phase 6 (multi-publish)"`

---

### STEP 5: COMPLETION SUMMARY

When all languages have completed or paused, summarize the last phase reached, the output produced and any open decisions for each language.

```
Autopilot Translation Summary
=============================
Source language: en (English)
Duration: ~15 minutes

Per Language:
  fr (French) -- LTR
    Units translated: 12
    Word count: ~45,000
    Glossary terms: 87
    TM segments: 847
    Cultural flags: 22 (3 high, 7 medium, 12 low)
    Drift annotations: 3
    Formats exported: PDF, EPUB, DOCX

  ar (Arabic) -- RTL
    Units translated: 12
    Word count: ~42,000
    Glossary terms: 91
    TM segments: 812
    Cultural flags: 34 (8 high, 14 medium, 12 low)
    Drift annotations: 7
    Formats exported: PDF (RTL), EPUB (RTL), DOCX

  ja (Japanese) -- CJK
    Units translated: 12
    Word count: ~38,000
    Glossary terms: 103
    TM segments: 923
    Cultural flags: 41 (5 high, 18 medium, 18 low)
    Drift annotations: 5
    Formats exported: PDF (CJK), EPUB (CJK), DOCX

Overall:
  Languages: 3
  Total words translated: ~125,000
  Total files exported: 9

Errors:
  (none)

Review Checklist:
  1. Review cultural adaptation flags (especially high-severity items)
  2. Review back-translation drift reports for each language
  3. Check exported files in .manuscript/translation/{lang}/output/
```

After this report and the automation status, the final visible section must be the `Next commands:` block from the Response Contract. Do not end with the review checklist alone. Include one to four runnable Scriveno commands such as `/scr:cultural-adaptation`, `/scr:back-translate`, `/scr:multi-publish`, `/scr:publish`, or `/scr:next`, depending on what happened.

---

## Anti-patterns

- **NEVER** skip the glossary phase -- term consistency across the manuscript depends on it
- **NEVER** run cultural adaptation before translation is complete for that language
- **ALWAYS** confirm the language code is correct before export; `/scr:multi-publish` uses it to set RTL direction and CJK handling, and a wrong code yields unreadable PDF and EPUB
- **NEVER** continue past a blocking error without logging it -- all errors must appear in the completion summary
- **NEVER** modify the source manuscript -- translation works on copies in `.manuscript/translation/{lang}/`

## Automation Status

Every progress update and final response must include a compact status trail. This is how the writer can tell whether Scriveno auto-chained commands, spawned agents, or only updated local files.

```text
Automation status:
Trigger: /scr:autopilot-translate {languages}
Languages: {count}
Auto-invoked commands per language:
- /scr:translation-glossary: yes/no
- /scr:translate: yes/no
- /scr:translation-memory --build: yes/no
- /scr:cultural-adaptation: yes/no
- /scr:back-translate: yes/no
- /scr:multi-publish: yes/no
Spawned agents:
- translator: {count} fresh-context invocation(s)
- blind meaning reviewer: {isolated, prompt-run fallback used, unverified, or none}
- target style reviewer: {isolated, prompt-run fallback used, unverified, or none}
Local operations:
- glossary files written: {count}
- translation memory files updated: {count}
- adaptation reports written: {count}
- export files written: {count}
Pause:
- status: none/blocking-error/writer-requested
- reason: {one sentence}
```

If the translator native agent type is unavailable, use the installed `agents/translator.md` prompt in a fresh context per unit and say `prompt-run fallback used` in the status block.

## Response Contract

Every writer-facing response must end with one to four next-command suggestions. Each suggestion must include a short explanation of what that path will do.

The final visible section of every writer-facing response must be the `Next commands:` block. This applies to successful completion, partial completion, blocked, stopped, validation-failed, and prerequisite-missing responses. Do not end with only a summary, report, checklist, external action, upload instruction, or prose-only options.

Use the invocation style for the active runtime when writing command suggestions. Source command IDs use `/scr:*`; Claude Code installed commands use `/scr-*`; Codex installed skills use `$scr-*`. Suggest only runnable Scriveno commands that exist in the installed command surface. Do not invent adjacent workflow names.

This requirement applies after completion, skipped publish phases, blocked language phases, and resume handoff responses. The final visible section of the response must be `Next commands:`. Never end autopilot-translate with only a checklist, exported-file note, or prose-only options.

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
