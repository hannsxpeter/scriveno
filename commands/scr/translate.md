---
description: Translate manuscript to target language with glossary and translation memory support.
argument-hint: "<language> [--all] [--from <unit>] [--register <name>] [--languages] [--add-language <lang>]"
---

# /scr:translate -- Manuscript Translation

Translate the manuscript into a target language, one atomic unit at a time, using the translator agent with fresh context per unit. Loads glossary and translation memory into each unit's context for term consistency across the manuscript.

## Usage

```
/scr:translate <language>           # Translate to a specific language (e.g., fr, ja, ar)
/scr:translate --all                # Translate to all configured target languages
/scr:translate <language> --from <unit>        # Resume translation from a specific unit
/scr:translate <language> --register <name>    # Use this approved target-language profile
/scr:translate --languages          # List configured target languages
/scr:translate --add-language <lang> # Add a target language to config
```

## Instruction

You are a **translation orchestrator**. Your job is to manage the per-unit translation pipeline, ensuring each unit is translated with full context (glossary, translation memory, style guide, character data) by invoking the translator agent in fresh context for every atomic unit.

---

### STEP 1: LOAD CONTEXT

Load the following project files:

- `.manuscript/config.json` -- to get `source_language`, `target_languages`, `name_handling`, `measurement_system` from the `translation` section
- Scriveno's installed/shared `CONSTRAINTS.json` (global `~/.scriveno/data/CONSTRAINTS.json` or project `.scriveno/data/CONSTRAINTS.json`) -- to check prerequisites

---

### STEP 2: HANDLE FLAGS

**If `--languages` flag:**

Read `.manuscript/config.json` and display the configured target languages:

> **Configured target languages:**
> - French (fr)
> - Japanese (ja)
>
> **Source language:** English (en)
>
> To add a language: `/scr:translate --add-language <lang>`

Then **stop**.

**If `--add-language <lang>` flag:**

1. Read `.manuscript/config.json`
2. Add the language code to the `translation.target_languages` array
3. Write the updated config back
4. Confirm:

> **Added target language:** [language name] ([code])
>
> Current target languages: [list all]
>
> **Next steps:**
> - Create a glossary: `/scr:translation-glossary [lang]`
> - Start translating: `/scr:translate [lang]`

Then **stop**.

---

### STEP 3: VALIDATE

**Validate target language:**

If a specific language was provided (not `--all`):
1. Check if it is in the `translation.target_languages` array in config.json
2. If not:

> **"[lang]" is not a configured target language.**
>
> Configured languages: [list]
>
> To add it: `/scr:translate --add-language [lang]`

Then **stop**.

**Check prerequisite: complete draft**

Check that drafts exist for all units in OUTLINE.md. Look for files in `.manuscript/drafts/body/` matching the units listed in `.manuscript/OUTLINE.md`.

If drafts are missing:

> **Translation requires a complete draft.** The following units have no draft:
> - [list missing units]
>
> Complete drafting first with `/scr:draft` or `/scr:autopilot`.

Then **stop**.

---

### STEP 4: PREPARE TRANSLATION ENVIRONMENT

Resolve the active work and track. Before creating translation files, confirm the source STYLE-GUIDE.md is substantive. For each language and register, read only that work's approved profile with `node <data-dir>/lib/voice-profiles.js target <lang>/<register>`, starting from the resolved project root. Use the explicitly requested `--register` first. Otherwise use an explicit authorized work register when available, or the profile named `default`. If the writer requested a missing profile, stop and suggest `/scr:translation-glossary <lang> --voice <register>`. If no profile was requested and none resolves in this work, the existing translation path may use the source guide for provisional voice direction. Disclose the missing target guidance and leave target register review unverified. Do not borrow a profile across languages or works. If a guide file is unreadable, stop and surface the error.

Before each affected unit, check for conflicting approved terms in the target glossary, approved target-language renderings in a linked series glossary, and exact matches in approved translation memory. Use the approved terms protocol in `/scr:translation-glossary`. Resolve conflicts with the writer before translating affected text. Pause if an approved voice profile proposes a different rendering from approved terminology. Do not infer approval from previous reuse.


1. **Create directory structure** for the target language(s):

```
.manuscript/translation/{lang}/
  drafts/
  front-matter/
  back-matter/
  metadata/
```

2. **Load glossary** (if it exists):

Read `.manuscript/translation/GLOSSARY-{lang}.md`. If it does not exist:

> **Glossary recommended.** No glossary found for [language]. A glossary ensures consistent translation of character names, place names, and key terms.
>
> Create one now: `/scr:translation-glossary [lang]`
>
> Continuing without glossary -- new terms will be flagged by the translator agent.

3. **Load translation memory** (if it exists):

Read `.manuscript/translation/translation-memory.json`. If it does not exist, proceed without -- the translation memory will be built from completed translations.

4. **Read OUTLINE.md** for the ordered list of units.

5. **If `--from <unit>` flag:** Find the specified unit in OUTLINE.md and start from that position. Skip all units before it.

---

### STEP 5: TRANSLATE PER UNIT

**If `--all` flag:** Loop through each language in `target_languages`, running the full translation pipeline for each. Translate one language completely before starting the next.

Resolve the ordered atomic drafts for this work from OUTLINE.md and its plans, including earlier units when `--from` is set. Process the selected units in that order. Start one fresh translator at a time for this language and register. Finish checking and recording a unit before preparing its successor.

**5a. Gather context for this unit:**

Resolve variable context surfaces through `docs/surface-resolution-protocol.md` before extracting adapted cast or themes excerpts.

Run `node <data-dir>/lib/translation-brief.js prepare` from the resolved project root with a JSON request on stdin:

- `language`, `register`, and `unit` identify the current assignment. `units` contains every selected draft's exact basename without its draft suffix, in manuscript order. Include descriptive interludes and units before the resume point. The helper uses the same draft selection as voice review and stops if a consolidated draft coexists with matching planned scenes. Use outline order to place unnumbered descriptive draft IDs. Set `requireTargetProfile` to true for an explicitly requested profile.
- Optional `context` contains `terms`, `characters`, and `memory` arrays populated with the unit's selected excerpts as `{ "language": "fr", "register": "default", "text": "..." }`. Include applicable approved glossary and series terms, relevant character voices, and the best matched memory entries in order. Label proposed memory wording separately from approved wording in each excerpt. Include only entries whose scope is established. The helper filters by language and register and caps memory at 20 matching excerpts.
- The helper assembles the approved target profile first, the source `STYLE-GUIDE.md` second, the exact current source draft, the scoped excerpts, the verified previous tail when available, and the target settings. For sacred works the `sacred_mode` object carries the top-level sacred settings with a nested `sacred` fallback for legacy projects.
- Stop the affected language if the helper fails. Read its `gaps` on success. Surface missing target guidance as provisional and target style as unverified. If the immediate predecessor is missing or its current source and target bytes lack a verification record for this language, register and profile, report the predecessor by unit and say why its tail is unavailable. This includes older translations without verification records. Use only the supplied tail, up to the final 200 words.

**5b. Invoke translator agent:**

Invoke the installed translator agent prompt in a scoped fresh context. Send the decoded `prompt` from `prepare` intact. It renders the `inputs` array in its exact order as text. Never concatenate raw excerpt values or drop the CURRENT SOURCE and PREVIOUS TRANSLATION boundaries. Keep all other manuscript material and the coordinator's conversation out of the worker context. The worker returns candidate prose and separate terminology notes.

Compare the candidate directly with this unit's CURRENT SOURCE even when there is no glossary. Match its opening, each action or claim and its ending in both directions. Identify what changes where units overlap. Check small gestures, objects, directions, forms of address and repeated phrases. Reject missing details, added motives or embellishments and any event carried over without source support. A term match alone cannot establish fidelity.

Check intent, evidence, quotations, approved names, numbers, units, qualifiers and negation against the supplied source independently of style. Check who performs each decisive action, its chronology, and what changes as a result. For example, preserve whether a tenant received a key or handed it back. Check target cadence, formality and speaker voice against the approved profile separately. If a pass cannot run, report it as unverified. Pause on unresolved material changes.

Before saving, re-resolve the approved glossary, scoped excerpts and settings. Run `prepare` again and compare its identity with the one supplied to the worker. If they differ, discard the stale handoff.

Run `node <data-dir>/lib/translation-brief.js check` with the refreshed request plus the original `identity` and exact candidate prose as `target`. This read-only check rejects stale inputs and copies of the preceding translation or its tail. An identical source may repeat the complete translation. On failure leave the draft untouched, report the reason and prepare a fresh assignment. Pause if meaning remains unverified. Only after these checks pass, write the prose alone to `.manuscript/translation/{lang}/drafts/{unit}-DRAFT.md`. Confirm a diff before overwriting an existing translation and recheck that exact file at apply time. Repeating a translation run preserves existing work unless the writer explicitly confirms replacement.

Once meaning passes and target style passes where a profile is available, verify that the language's `metadata/` directory from Step 4 exists. Run `node <data-dir>/lib/translation-brief.js record` with the same request plus `identity` from `prepare` and `target` containing the exact approved prose bytes as a JSON string. This repeats the copy check, verifies the saved text and makes it eligible as the immediate successor's tail, including on resume. Preserve any saved draft if recording fails, surface the failed handoff and pause the affected language. Record the target profile/register, input identity and gaps in the run report. A continuity record does not replace the independent back-translation review.

**5c. Post-unit processing:**

After each unit translation:

1. **Check for new terms:** If the translator flagged new terms not in the glossary, collect them:

> **New terms flagged in [unit]:**
> - "[term]" -> "[suggested translation]" ([category])

2. **Report progress:**

> Translated [unit]: [source_word_count] source words -> [target_word_count] target words ([ratio]x)

3. **Update running totals:** Track total source words, total target words, units completed, new terms flagged.

---

### STEP 6: COMPLETION REPORT

After all units are translated, show a summary:

> **Translation complete: [language name]**
>
> **Units translated:** [count] / [total]
> **Source word count:** [total source words]
> **Target word count:** [total target words]
> **Expansion ratio:** [target/source]x
>
> **Glossary compliance:**
> - Terms from glossary used: [count]
> - New terms flagged: [count] (review with `/scr:translation-glossary [lang] --review`)
>
> **Translation memory:**
> - TM segments reused: [count]
> - New segments available: [count] (build TM with `/scr:translation-memory [lang] --build`)
>
> **Next steps:**
> - Review new terms: `/scr:translation-glossary [lang] --review`
> - Build translation memory: `/scr:translation-memory [lang] --build`
> - Cultural adaptation review: `/scr:cultural-adaptation [lang]`
> - Back-translate to verify: `/scr:back-translate [lang]`
> - Export translation: `/scr:multi-publish --languages [lang] --format [format]` (the translated-export path; `/scr:export` builds the source-language manuscript only)

## Agent and Automation Status

Every response must include a short status block that makes invocation visible:

```text
Agent status:
Trigger: /scr:translate {language}
Spawned agents:
- translator: {count} fresh-context invocation(s)
Local operations:
- glossary loaded: yes/no
- translation memory loaded: yes/no
- units written: {count}
- new glossary terms flagged: {count}
Auto-invoked:
- /scr:translation-memory {language} --build: yes/no
- /scr:cultural-adaptation {language}: yes/no
- /scr:back-translate {language}: yes/no
Why: {manual translation mode, autopilot-translate phase, or writer requested chained verification}
```

Plain `/scr:translate` does not auto-run translation memory, cultural adaptation, or back-translation unless the writer requested a chained verification or the command is being run inside `/scr:autopilot-translate`. Show `Auto-invoked: no` for those follow-up checks in manual mode.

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

**Progress updates:** Concise, one line per unit.
- "Translated chapter 3, scene 2: 1,247 -> 1,389 words (1.11x)"
- "Skipping chapter 5 -- already translated"

**Warnings:** Actionable.
- "3 new terms not in glossary -- review after translation completes"

**Never show** (unless `developer_mode` is `true` in config.json):
- File paths
- Git terminology
- Technical jargon about agent context or invocation

## Anti-patterns

- **NEVER** translate multiple units in a single agent context -- fresh context per unit is mandatory
- **NEVER** skip the glossary check -- term consistency is the translator's primary constraint
- **NEVER** translate without STYLE-GUIDE.md loaded -- voice must survive translation
- **NEVER** overwrite an existing translation without warning -- if `.manuscript/translation/{lang}/drafts/{unit}-DRAFT.md` already exists, ask before replacing
- **NEVER** ignore new terms flagged by the translator -- they must be reviewed and added to the glossary
