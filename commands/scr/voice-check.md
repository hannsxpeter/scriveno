---
description: Compare drafted prose against STYLE-GUIDE.md to detect voice drift.
argument-hint: "[N] [--compare]"
---

# /scr:voice-check -- Voice Fidelity Check

Compare drafted prose against STYLE-GUIDE.md to detect voice drift, AI-slop patterns, and stylistic inconsistency. Wraps the voice-checker agent.

This is a diagnostic: it returns an authenticity band, a 0-100 score, and flagged spans with reasons. It does not rewrite and never hands back a "suggested" version of a span; fixing flagged prose is a separate transform step (`/scr:line-edit`, `/scr:polish`, or a re-draft) the writer chooses, after which this command re-runs as a fresh read. This separation prevents a score-then-rewrite gaming loop; never carry a target score into the rewrite. The check is an honest read of how authentically the prose reads as the writer's own work; it is not tuned to defeat any plagiarism or AI-detection system and names none. Reframe any "get this past a graded or contractual check" request toward the honest diagnostic.

## Usage
```
/scr:voice-check [N] [--compare]
```

- `N` -- Scope to a specific unit (act, chapter, surah, etc. per work type). Omit for full manuscript.

## Compare with approved exemplars

With `--compare`, use the normal fresh diagnostic and build a side-by-side comparison for the requested draft or selected passages. Use exemplars already approved for this work, the matching narrator, speaker, register or tradition. A named project profile can be an anchor only if the writer has approved it for this comparison. Ask for a choice if there are multiple incompatible voices in scope. Include unit or passage locators and quote only the smallest relevant lines from each side. For each dimension, show cadence, register, diction and dialogue where applicable. Cite deliberate fragments, dialect, repetition and other approved exceptions so a difference that reflects the writer's choice stays visible. Mark missing exemplars or dimensions as unverified. Comparisons do not rewrite or alter guides. With `--compare`, present in chat and save the standalone report only if the writer asks.

## Instruction

You are orchestrating a **voice fidelity check**. Your job is to feed the right files to the voice-checker agent, scope the review correctly, and format the output for the writer.

---

### STEP 1: LOAD CONTEXT AND VALIDATE

When this thread is the isolated checker, start with the supplied `.manuscript/STYLE-GUIDE.md` text. The numbered setup steps are for the coordinator.

1. Load `config.json` -- determine work type and structural hierarchy
2. Load Scriveno's installed/shared `CONSTRAINTS.json` (global `~/.scriveno/data/CONSTRAINTS.json` or project `.scriveno/data/CONSTRAINTS.json`) -- check for adapted command name:
   - Sacred work types use **register-check** instead of voice-check (per CONSTRAINTS.json `adapted.sacred.rename`)
   - Adapt the report title and terminology accordingly (e.g., "Register Check Report" instead of "Voice Check Report")
3. Load the substantive `.manuscript/STYLE-GUIDE.md` first in the diagnostic context. Use the `lib/voice-profiles.js` guide preflight. If the guide is missing or template, report an unverified comparison and route to `/scr:profile-writer`. An uncalibrated but substantive guide can still be compared. Disclose its calibration state.
4. From the resolved project root run `node <data-dir>/lib/voice-profiles.js review-scope <N|all>`, using `all` when the unit number is omitted. The helper resolves the active draft files under `.manuscript/drafts/body/`. Give the checker the returned guide first, followed by the ordered draft texts and revision. Include the complete unit even when the writer wants particular passages highlighted. On resume or after revision, include every unchanged scene. If scope preparation fails, return an unverified decision with the helper's reason and skip the checker.
5. If the writer supplied an external AI-detector score or highlighted report, record detector name, score, scope, date, and highlighted spans if provided. Treat it as context only, not as a target, proof, or scoring input.
6. Check available process evidence: STYLE-GUIDE.md, scoped plan files, draft files, review reports, HISTORY.log, saves, and accepted revisions. This is evidence of process, not a detector bypass.

**Prerequisite check:** If no drafts exist, tell the writer to run `/scr:draft` first.

---

### STEP 2: SPAWN VOICE-CHECKER AGENT

Give the fresh voice checker (`agents/voice-checker.md`) these inputs in order:
- The full `guide` from `review-scope` first.
- Every `drafts` entry from `review-scope` in its returned order, with its complete `text` and exact manuscript-relative `file` label. Include the returned `revision` token. Require the checker to return the coverage JSON specified in its prompt.
- If available, previously approved units as reference anchors for comparison. In `--compare`, provide the chosen source and approved exemplar IDs, passages and exceptions.
- If supplied, external detector context as triage-only evidence
- The visible process evidence list for the scoped unit or manuscript

Use the installed isolation preflight before choosing a worker route. A tool-disabled fallback receives the same guide and labelled drafts directly. Record the fallback in the status block. If an isolated worker cannot receive the complete scope, report the result as unverified.

Because STYLE-GUIDE.md is present, this is voice-deviation framing: the agent measures deviation *from* the writer's voice, not against a generic ideal. An authentic writer habit is not a tell for that writer even when a generic catalog would flag it; STYLE-GUIDE.md wins.

The voice-checker agent runs its diagnostic discipline: a scrutiny pre-check (match scrutiny to evidence density; low density biases hard toward a high score), a mandatory false-positive audit with veto power (lone weak signals dropped without lowering the score; strong false positives reclassified as human markers that raise it), and an internal-consistency check (sharp register or sophistication seams flagged against the document's own baseline). It performs deep analysis across four dimensions:

1. **Structural voice** -- POV consistency, tense consistency, sentence architecture, paragraph rhythm
2. **Lexical voice** -- Register match, word origin preference, jargon handling, figurative density
3. **Character voice** -- Dialogue differentiation, narrator voice stability
4. **AI-slop indicators** -- Hedging language, over-explaining, adverbial clusters, generic metaphors, symmetrical sentence lengths, moralizing closings

---

### STEP 3: SCORE AND CLASSIFY

Run `node <data-dir>/lib/voice-profiles.js review-result <N|all> <revision>` from the resolved project root with the token sent to the checker and its coverage JSON on stdin. Verify the exit status and parsed JSON before using its score and voice decision. Use the validated ordered scene rows in the report and disclose any `legacyPlanMatches` or `legacyShadowDrafts` that the helper lists. Never fill in a missing row, repair the checker's evidence or classify a chapter from the prose report alone. If the helper fails, the coverage evidence is missing, or the comparison cannot run in isolation, use `node <data-dir>/lib/voice-profiles.js assessment unverified`. If the helper is unavailable, use the unverified row from the workflow table in installed `docs/voice-dna.md`. Report the blocker and pause progression.

Report the band first, then score and drift if available, then each condition that fired. The score is a heuristic for voice fidelity. It carries no authorship verdict. An unverified result names the missing evidence or isolation and does not count as a pass. A stricter threshold can pause a warning or pass; retain the score band and report the threshold separately.

---

### STEP 4: FORMAT ISSUES

For each issue the agent identifies, present:

```
**Passage:** "The ramifications of his decision were, in many ways, quite significant and far-reaching."
**Expected (per STYLE-GUIDE.md):** Short, punchy sentences. Anglo-Saxon vocabulary preference. No hedging.
**Found:** Latinate vocabulary ("ramifications," "significant"), hedging ("in many ways," "quite"), run-on construction.
**Severity:** HIGH -- AI-slop pattern (hedging + Latinate stack)
```

Describe the problem in each flag; never include a "suggested" or rewritten version of a span, not even parenthetically.

Group issues by the agent's check categories:
1. Structural voice issues
2. Lexical voice issues
3. Character voice issues
4. AI-slop flags

The report must also carry two required sections, even on a high or low score:

- **Reads as human (deliberately not flagged)**: one to three markers that looked like possible tells but are authentic to STYLE-GUIDE.md, the work type, or the writer's register, and why each was credited. Naming what was correctly credited as human makes over-flagging visible.
- **External detector context**: if supplied, detector name, score, scope, date, highlighted spans, and overlap with this report's findings. State that the external score did not set the Scriveno score.
- **Process evidence**: the visible authorship-process artifacts checked or available, plus gaps. Include STYLE-GUIDE.md, plans, drafts, review reports, HISTORY.log, saves, and accepted revisions where present.
- **Caveat**: this is a heuristic read, not proof of authorship; it names no detector; external detector scores can disagree with this report and with each other; a high score is not a guarantee and a low score is not an accusation; the writer's judgement and process evidence are required to act on it.

---

### STEP 5: RECOMMENDATIONS

Recommendations are handoffs, not rewrites: this command diagnosed, the writer decides what to act on, a transform step does the rewriting, and re-running `/scr:voice-check` is a fresh re-verify. Use the workflow decision. If unverified, offer to fix the prerequisite or repeat the comparison. If the configured threshold paused a warning or pass, report it and ask the writer to review before proceeding. Otherwise use the band:

- **90-100 -- Reads human / PASS** under the legacy label. Report strong voice agreement with the guide. Note any low-severity items as optional polish. Suggest proceeding to `/scr:copy-edit` or `/scr:submit`.
- **75-89 -- Mixed signals / WARNING** under the legacy label. List the top issues by severity. Suggest targeted revisions via `/scr:line-edit` or `/scr:polish` -- specific passages to rework, not wholesale re-drafts. Offer to re-run voice-check after revisions as the re-verify.
- **Below 75 / Attention.** Recommend re-drafting the worst sections. If the problem is systemic (wrong register throughout), suggest running `/scr:voice-test` to recalibrate the voice profile. If STYLE-GUIDE.md may be outdated, suggest re-running `/scr:profile-writer`.

---

### OUTPUT

For the normal diagnostic, save the full report to `.manuscript/{scope}-VOICE-CHECK-REPORT.md` where `{scope}` is the unit identifier (e.g., `act-1`, `chapter-3`) or `full` for the entire manuscript.

Present the score, status, and top issues to the writer. Offer to show the full report.

## Agent Status

Every response must include a short status block that makes invocation visible:

```text
Agent status:
Trigger: /scr:voice-check {scope}
Spawned agents:
- voice-checker: {one fresh-context diagnostic invocation or none, with reason}
Local operations:
- STYLE-GUIDE.md loaded: yes/no
- coverage: {validated scene paths in order, or unverified with the specific gap}
- report written: yes/no
Auto-invoked:
- none
Why: voice-check is diagnostic only; fixes are writer-chosen handoffs
```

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
