---
description: Draft the planned unit. Invokes the drafter agent in fresh context per atomic unit.
argument-hint: "[unit number] [--revise]"
---

# Draft {unit}

You are orchestrating the drafter agent to produce the actual prose (or script, or verse, or passage) for a planned unit.

If this fresh context is the drafter itself, read `.manuscript/STYLE-GUIDE.md` before any other manuscript file, including configuration. Then load the assigned unit's inputs. The coordinator owns the setup steps below.

Use `/scr:draft [N]` to draft missing units. Use `/scr:draft N --revise` to propose a revision to an existing draft. Revision requires an explicit unit number and writer direction.

## Adaptive naming

Load `.manuscript/config.json` for `command_unit`. The runnable command stays `/scr:draft`; adapt the unit terminology in prompts and summaries.

## Prerequisites

Before planning, drafting, or re-drafting, run the installed `lib/voice-profiles.js` with `node <data-dir>/lib/voice-profiles.js guide` from the resolved project root. Use the active install scope. Apply the guide preflight in `docs/voice-dna.md`: missing or template routes to `/scr:profile-writer`, and unverified calibration routes to `/scr:voice-test`. Return a blocked stage without drafting or saving plans. Chained calls must follow this preflight too. If the helper is unavailable, use the same rules from the installed doc and disclose the fallback. If it errors reading inputs, stop and report the error.

Require `.manuscript/plans/{N}-*-PLAN.md` files to exist. If none exist, also check legacy root-level `.manuscript/{N}-*-PLAN.md` files before offering `/scr:plan N`. For a new draft, if the writer says "skip planning", generate minimal plans on the fly from OUTLINE.md + STYLE-GUIDE.md and save them in `.manuscript/plans/`.

## What to do

1. **Resolve the unit and find all plan files.** Prefer `.manuscript/plans/{N}-*-PLAN.md`, falling back to legacy `.manuscript/{N}-*-PLAN.md` when there are no files in the current location. Match each atomic ID case-insensitively, treating `1-A` and legacy `1A` as the same ID and preserving numeric IDs and complete descriptive IDs. When a legacy whole-unit `{N}-DRAFT.md` is in use, follow the whole-unit coverage rules in `docs/voice-dna.md`. For a single descriptive plan, retain compatibility with a matching body draft for the unit. When no unit number was given, use the lowest-numbered planned unit with at least one missing atomic draft and state the inferred unit. Work in plan order and assign only missing atomic drafts. Never overwrite an existing draft on a normal or resumed run. If the writer explicitly selects a unit whose planned drafts all exist, report that it is already drafted and resolve its voice decision through step 4 before offering editorial review. With `--revise`, select the existing draft the writer wants to change and follow the revision procedure below after the plan and context checks.

   Read `.manuscript/HISTORY.log` for the latest successful checked `scr:plan` row for this exact unit, matching the `unit={N}` field. Consider only `outcome=ok` rows with `check=READY` or `check=<count>-flagged`. A flagged result blocks drafting. A later `check=READY` for the same unit clears that check finding. If the latest successful check is flagged, surface the available findings and offer to revise and rerun `/scr:plan N`. Legacy plans without recorded check evidence still receive the blocking question scan.

   Before invoking the drafter, scan the unit's plans for any unresolved `QUESTION: Blocking` and read `.manuscript/{N}-CONTEXT.md` when present to catch unresolved blocking decisions from discussion. Treat standalone labels and multiline questions as blockers, including list items and bold labels. Ignore examples, comments and explicit placeholders. Clear a resolved question in its source before drafting. Pause on open blockers and route to `/scr:discuss N`. A READY check does not clear an open question. Non-blocking questions and watchpoints may proceed into drafting.

2. **For each missing atomic draft, invoke the installed `drafter.md` agent for the current runtime in a fresh context.** Use the agent path for the writer's active Scriveno install (for example the runtime's global or project-scoped `agents/drafter.md`). Fresh context per atomic unit is critical -- it prevents voice drift, context bloat, and lets each scene be its best. Assign the exact output path in the brief. The drafter receives:
   - STYLE-GUIDE.md first, every time. Check the project guide again for each atomic invocation. Read it and retrieve only explicitly approved scoped character profiles via `voice-profiles.js inputs [character/<name> ...]`. Use a brief's explicitly named profiles or an identity binding already confirmed for that character. Unknown or ambiguous bindings require a writer decision before invoking that unit. Pass each overlay with its speaker ID. Show the profiles actually loaded. A guide change during a run stops additional drafting until its own calibration is verified.
   - Variable context surfaces resolved through `docs/surface-resolution-protocol.md`
   - The specific `.manuscript/plans/{N}-{A}-PLAN.md` for this atomic unit, or the matching legacy root-level plan if that is all the project has
   - Any explicit word range, minimum, maximum or exact count for this atomic draft from the writer or plan. Treat “130 to 190 words” as inclusive and “about 160 words” or a rough target as advisory. For an exact count use equal bounds. Pause on conflicting or unclear requirements.
   - The plan's `## Craft Notes` section, including any `CHOICE`, `HUNCH`, `QUESTION`, and `WATCHPOINT` items
   - The plan's `## Record Notes` section, when present
   - RECORD.md, when present, so the drafter can honor established facts, open threads, promises, payoffs, continuity facts, and next-unit obligations
   - The plan's `## Character Persona Notes` section, when present
   - The plan's `## Subject Dynamics Notes` section, when present
   - The plan's `## Causal Anchor` section, when present, so the drafter knows why this unit happens (the Forster "because", not merely "and then") and writes the unit to honor its stated cause
   - The adapted cast surface for canonical `CHARACTERS.md` (full file by default; only filtered to relevant entries when `draft.context_profile` is `minimal`). Loading the full file is the default because a cast entry introduced via `/scr:new-character` after some plans were already written will not appear in those plans, and a relevance filter would silently exclude it from the drafter's view -- breaking continuity through the manuscript.
   - The peoples in `PEOPLES.md` that the unit's characters belong to, when present, so the drafter writes each character's collective voice, bias, and worldview, not only their individual traits
   - `PLACES.md` and `GEOGRAPHY.md` when present and relevant to the plan's location, setting pressure, travel, route, or spatial continuity
   - `RESEARCH.md` when present and relevant, as advisory fact-safety context only. Research notes do not become project canon unless accepted into `RECORD.md`, `PLACES.md`, the adapted world surface, the adapted cast surface, the adapted subject surface, or another project file.
   - The last 200 words of the previous atomic unit (for voice/tone continuity)
   - The adapted themes surface for canonical `THEMES.md` (relevant threads only)

3. **Verify the draft or handle a blocker.** The drafter alone writes the assigned draft file at `.manuscript/drafts/body/{N}-{A}-DRAFT.md`. The coordinator verifies the file on disk and receives its path, self-check notes and any nudges separately. If the drafter cannot write or the file cannot be verified, report the failed handoff and pause.

   For every new scene with explicit limits, including resumed drafts and research retries, check the exact candidate before acceptance or transfer. Use an isolated scratch workspace per `docs/subagent-spawning-protocol.md`. Run `node <data-dir>/lib/voice-profiles.js check-length` with JSON on stdin containing `text` decoded from the exact scratch bytes, applicable integer `min` and/or `max`, and the manuscript language tag as `locale` when known. Require exit 0 and `ok: true`. Report the actual word count, limits and reason. On missing or failed verification, pause. Build stdin directly from the scratch file as in `docs/drafter-quality.md`. Compare the returned `digest` with the SHA-256 of the raw bytes about to transfer. On a missing or mismatched digest, pause and recheck before proceeding. Transfer only that same buffer with an exclusive create, without reopening the file.

   On a miss, preserve the candidate separately. Only with writer authorization, give one fresh drafter context STYLE-GUIDE.md first, the same scoped inputs, the candidate, count and limits. Request only the necessary length correction in new scratch space. Recheck it as above. Without permission or on another miss, pause for the writer and mark the unit partial. Never truncate, pad, overwrite, record an unaccepted scene as canon or advance to dependent work.

   For a `RESEARCH NEEDED` result, the coordinator invokes the installed `researcher.md` in a fresh read-only context when the request can be answered within the writer's authorized scope. Pass the focused question, why it matters and only the relevant evidence. Before external lookup, verify the writer's authorization for that scope and keep private manuscript material out of external queries. If authorization, access or reliable findings are missing, pause that draft and surface the specific gap. Suggest `/scr:research` only if it exists in the current profile. On Core, the coordinator can use the installed researcher prompt under the same authorization or ask the writer for a source.

   Keep findings advisory. If the result supports the existing plan and resolves the gap, recheck the plan, the output path and guide before starting a fresh drafter context with STYLE-GUIDE.md first and the scoped evidence after the existing inputs. If the finding conflicts with canon, requires a plan change or leaves a factual gap unresolved, report the decision the writer needs to make. Keep earlier verified drafts and stop before drafting dependent units. If the same gap returns after the retry, surface it to the writer before repeating the lookup.

4. **When the draft is complete, check the voice of the entire unit.** Follow the installed `/scr:voice-check` comparison protocol. From the resolved project root, run `node <data-dir>/lib/voice-profiles.js review-scope N` and verify that every returned scene file is ready to review. In a fresh isolated context, give the voice checker the returned guide first, then the full text of every returned draft in order, including unchanged scenes from earlier invocations. Use the helper's order even when this run wrote or edited just one file. Require the checker's full coverage evidence and pass its JSON unchanged on stdin to `node <data-dir>/lib/voice-profiles.js review-result N <revision>`, using the revision sent to the checker. Accept the score and voice decision only after this helper succeeds. If any required file, evidence, helper or isolated comparison is unavailable, run `assessment unverified` or apply the unverified row from `docs/voice-dna.md`. Report the blocker and treat any drafter self-check as unverified. Report the validated scenes, band, reasons, and paragraphs that need attention. Include any legacy plan matches or shadowed drafts that the helper reports. Keep the drafts and their record and return the voice decision to the caller. A pause blocks automatic review, submission, progression and autosave. Offer `/scr:draft N --revise` for a targeted proposal using the cited spans and qualitative findings, or `/scr:voice-check N` for a fresh chapter comparison.

5. **Update RECORD.md.** After drafting, extract what the new draft establishes on page. Update `.manuscript/RECORD.md` with only durable, reader-visible changes:
   - established facts, claims, events, definitions, procedures, objects, relationships, or constraints
   - open threads created, deepened, resolved, or paid off
   - promises and payoffs
   - continuity facts future units must honor
   - character, figure, subject, argument, reader, doctrine, procedure, image, object, setting, or relationship movement
   - place, route, access, boundary, travel, or spatial movement that the draft makes reader-visible
   - next-unit obligations that follow from the new draft

   Do not turn every beat into a record entry. Keep RECORD.md compact enough to load. If a change belongs in the adapted cast, themes, world, places, questions, procedures, doctrines, or another adapted source file, record the summary in RECORD.md and surface the source and the proposed update when useful.

6. **Surface state nudges.** Check the installed command surface before suggesting touch commands. For `CHARACTER STATE NUDGE`, suggest `/scr:character-touch <name>` if runnable. For `SUBJECT DYNAMICS NUDGE`, check `/scr:subject-touch <subject>`. For `PLACE STATE NUDGE`, check `/scr:place-touch <name>`. If the matching command is unavailable, name the relevant source file and describe the change for the writer to review. Keep nudges out of the manuscript prose.

7. **Update STATE.md:** note the verified drafts, word count and current voice decision. On interruption, record established changes from verified drafts once, record the blocker and mark the unit as partial. On resume, reconcile those verified drafts with RECORD.md before giving the next drafter its inputs. Mark the unit drafted only when all its planned drafts are present and verified. Report a paused voice decision to the caller as a blocked workflow stage even if the draft files are complete. Refresh `.manuscript/PROGRESS.md` per `docs/progress-protocol.md`.

8. **Report the result.** For a completed unit, tell the writer "Drafted {unit} {N} ({N} of {total}, {pct}% of the manuscript): X words across Y {atomic_units}. Voice decision: {band and reasons, with score only when verified}. Updated RECORD.md with what the draft established." Suggest editor review when the voice result permits progression. If drafting stopped before the unit was complete, list the drafts verified, what remains and the specific decision or evidence needed to resume. If the voice check pauses progression, offer a targeted writer decision or fresh comparison. The full per-unit ledger is in `.manuscript/PROGRESS.md`.

## Revise an existing draft

1. Read the current submission status from STATE.md and refuse to edit a submitted unit. Resume and ordinary draft runs use the missing-draft path above. Use the writer's direction and, when applicable, the cited voice findings to resolve one existing draft file and the exact passage to revise. Confirm the scope with the writer if ambiguous. A whole-file rewrite requires explicit whole-file scope. Resolve any protected text before making a proposal.
2. Use the fresh drafter context from step 2 with the approved guide first. Set revision mode to read-only. Pass the selected text, relevant plan constraints, protected text and the writer's direction. Include the surrounding passage as read-only context from the same draft. Identify what gives the passage its effect before requesting the smallest useful change. When a joke or reversal depends on adjacency, keep its setup and payoff together as a single exact string in `protected`, including intervening whitespace. If the request depends on changing that pair, clarify the intended effect with the writer before revising it. Retain all writer protections. Ask for exact anchors and replacements or `no edit`, with any unresolved issues returned separately. The drafter leaves project files untouched. On `no edit`, explain the tradeoff and stop without a preview or write.
3. The coordinator previews the edit using `lib/voice-profiles.js` as in `/scr:line-edit --selection`. Send a JSON object on stdin to `preview selection <draft-filename>`. Its `edits` array contains an exact `anchor` and `replacement` for each edit, and its `protected` array contains exact strings. For a legacy draft filename the helper cannot accept, compute the preview from the original bytes by replacing unique, disjoint anchors outside protected spans. Verify that the proposed text preserves the agreed meaning, required beats and every byte outside the approved scope.

   Compare the complete `before` and `after` texts, including the neighboring lines, before showing a suggestion. Read the combined edits in sequence. What does the next line refer to now? Does a pause, contrast or implication still land? Withhold a weaker or unnecessary edit even if it improves a local detail. If the gain costs another effect, name the tradeoff and let the writer decide the priority. Keep the original and stop when there is no clear improvement. Never choose by score.

   When the selected file is a scene with a hard limit, include its bounds in `limits` (applicable `min`, `max` and optional `locale`) in both the preview and apply payloads. This binds approval to the bounds and checks the complete edited file again on apply. For a hard scene length limit, run `node <data-dir>/lib/voice-profiles.js check-length` with JSON on stdin containing the complete proposed scene in `text`, the applicable `min` and `max` word counts and optional `locale`. Omit unused bounds. Require exit 0 and `ok: true` before presenting the diff. If the scene cannot be isolated or the check fails, report the blocker and leave the original intact.

   Offer the unchanged original alongside the proposed change. Require the writer to approve the exact diff and named file. A general request to revise or prior approval of another version does not approve the diff.
4. Before writing, recheck submission status, guide, plan and current draft bytes against the preview. If the evidence changed, repeat the preview and checks before seeking fresh approval. Keep a recoverable copy of the original bytes in the existing archive area outside the active body, or verify those exact bytes are recoverable from a prior checkpoint. The coordinator alone runs `apply selection <draft-filename> <approval>` after approval, with the identical payload. For a legacy filename previewed locally, stage the approved preview bytes in a sibling temporary file. Recheck the current source and use an atomic rename only when the target is still the same regular file inside the manuscript with identical bytes. If any safety check or write fails, leave the original intact and report the issue.
5. Run a fresh voice comparison using step 4 after applying the edit. Check the complete unit, including the edited file and every unchanged scene. If the edited file is absent from the returned scope, report that gap and return an unverified voice decision. Reconcile the record with the approved changes and update state, progress and history from the verified file. Treat any previous review of the earlier text as stale. If the unit remains partial or the voice decision still pauses, report the open gate before any review, submission or autosave.

## Agent and Automation Status

Every response must include a short status block that makes invocation visible:

```text
Agent status:
Trigger: /scr:draft N
Spawned agents:
- drafter: {count} fresh-context invocation(s)
- researcher: {count, none, unavailable, or prompt-run fallback used}
- voice-checker: 1 diagnostic pass, or none if the unit remains incomplete
Local operations:
- draft files written: {count}
- RECORD.md updated: yes/no
- STATE.md updated: yes/no
- PROGRESS.md refreshed: yes/no
Auto-invoked:
- /scr:editor-review N: yes/no
- /scr:save: yes/no (autosave after: stage)
Why: {autopilot.enabled true, full-auto profile, supervised pause, writer-facing manual mode, or the blocker that stopped this run}
```

Apply the installed worker isolation preflight before invoking a `drafter`, `researcher` or `voice-checker`. Use the installed role prompt and supply the verified scope for that invocation. Use a native worker only when the preflight verifies its required context and file boundaries. Use a separate tool-disabled process for an isolated read-only handoff when the preflight permits it. Record the worker route or blocker in the status block. If no isolated drafter can write only the assigned draft file, pause before writing. If no isolated researcher can receive the authorized evidence, report the research gap as unresolved. If no isolated voice checker can receive the complete unit, report the voice comparison as unverified.

## History log

After the draft attempt, append one line to `.manuscript/HISTORY.log` per `docs/history-protocol.md`:

```
{ISO timestamp} | scr:draft | unit={N} | files={comma-separated draft filenames written this run} | file={manuscript-relative path} | sha256={digest} | outcome=ok
```

Keep the `unit` and `files` fields. For each completed file, verify the final bytes on disk after any approved edit. Repeat the adjacent `file` and `sha256` fields in writing order before `outcome`. Use a path such as `drafts/body/3-A-DRAFT.md` and the lowercase SHA-256 of the bytes. If a name contains a comma or a path contains the literal ` | ` separator, omit the optional pairs. Omit unverified pairs and report the evidence gap. Never invent a digest.

If the run failed (drafter agent returned an error, voice-check blocked, etc.), use `outcome=failed:<short-reason>` instead. Create HISTORY.log if it does not exist. Do not log per atomic unit -- one line per `/scr:draft` invocation keeps the log scannable.

## After drafting

After the voice and continuity checks, consult the draft event in `docs/workflow-decisions.md` once. Defer it to any outer run. An authorized Assisted refresh may update derived indexes. Never launch an editorial panel in place of ordinary review. Pause automatic advancement and autosave for any outstanding gate.

## Autopilot behavior

Proceed to `/scr:editor-review` automatically only when the unit is complete, all gates permit progression, config has `autopilot.enabled: true`, and the writer authorized this chain. In supervised profile, pause here for the writer to read. In full-auto, keep going.

Run `/scr:save` after drafting and updating RECORD.md and STATE.md only when all gates permit progression, `config.autosave.enabled` is `true`, and `config.autosave.after` is `"stage"`. With `after: "unit"` or autosave off, do not auto-save here. `/scr:save` is the deterministic local-helper, not an agent; see `docs/auto-invoke-policy.md`.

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

Don't narrate each atomic unit being drafted. That's noise. Show progress concisely, and anchor it to the whole manuscript so the writer sees momentum: "Drafted scene 1/4... 2/4... 3/4... 4/4. Voice check: passed. Chapter 5 of 12 done (42%)." Pull the unit-of-total figure and percent from the deliverable progress defined in `docs/progress-protocol.md`.

Let the writer read the actual prose in the draft files. Your job is orchestration, not performance.
