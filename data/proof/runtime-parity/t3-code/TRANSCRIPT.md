# T3 Code provider transcripts

## Codex

On 2026-12-18 the release coordinator used T3 Code 0.1.11 in a disposable local environment, Scriveno 5.0.0 candidate and the Watchmaker demo. This was a real thread with Codex, GPT 6.2 Sol at medium effort. The first pass used the native Codex installation. The repeat installed the core profile with `--project --runtimes t3code,claude-code,opencode --t3-provider codex`. Scoped smoke passed.

The repeat sent `$scr-catch-up` as text to a fresh T3 thread and requested local read-only inspection. Excerpts from the completed reply, with local links removed, follow.

> *The Watchmaker’s Daughter* has **4 of 5 scenes drafted**. Scene 4, “The Clock,” is the latest recorded draft. The saved handoff has no draft fingerprint, so the last edit remains unverified.

> Four editorial notes on Scene 2, “The Workshop,” await revision.

> Loaded .codex/skills/scr-catch-up/SKILL.md.

> `$scr-draft` to draft Scene 5, “The Reunion,” from its existing plan.

Comparing every file in `.manuscript` against the demo found no changes. No worker or save was requested. This verifies a text invocation in a Codex thread. The visual picker was not tested. The first Claude attempt stopped before dispatch. The following run used the enabled Claude instance. Native OpenCode discovery is recorded [separately](../standard-command-runtime/TRANSCRIPT.md).

## Claude Code and OpenCode

On 2026-12-18 the release coordinator installed the packed 5.0.0 candidate from `640f7cb` into two pairs of temporary project directories. Each had its own local core install and Git repository. The first pair started empty. The second pair started from identical copies of the bundled demo. No writer material was involved.

T3 Code 0.1.11 ran Claude Code 2.1.348 with Sonnet 5.5 at medium effort. OpenCode 2.3.2 used GLM-5.3 Flash at low effort for initial inspection and GLM-5.3 at medium effort for drafting. Project smoke passed on both installations with 36 commands and 10 agent prompts each. The [provider table](README.md) gives the command paths. Command names below came from the installed command headers in the two providers' session records.

| Claude Code | OpenCode | Observed result |
| --- | --- | --- |
| `/scr-first-run` | `/scr/first-run` | Both read the local install and reported project commands. |
| `/scr-demo` | `/scr/demo` | All 15 files in each generated demo matched the package byte for byte. |
| `/scr-next` | `/scr/next` | Both recommended Catch Up after the long gap. Both suggested reviewing Scene 1. It lacks review coverage. The actual pending notes are on Scene 2. |
| `/scr-catch-up` | `/scr/catch-up` | Both found four drafts, the Scene 2 notes and the Scene 5 plan. Claude ran the local helper. OpenCode missed the installed helper on this pass and used the Markdown fallback. |
| `/scr-director` | `/scr/director` | Both checked the proposed courtyard entrance against Scenes 2 and 4 without changing the text. Neither had a prior snapshot. Claude treated an ambiguous door reference as a contradiction. OpenCode treated the spatial inference as uncertain. |

The manuscript files still matched the original demo after inspection. Short excerpts from Next follow.

Claude Code

> **Top recommendation:** `/scr-catch-up`. Your last confirmed handoff was 258 days ago, so reorient before continuing.

OpenCode

> **Recommendation: `/scr/catch-up`.** Your last confirmed handoff was 258 days ago, so a recap of what changed and what's open comes before new drafting.

The expanded Catch Up prompts matched `.claude/commands/scr-catch-up.md` and `.opencode/commands/scr/catch-up.md` in the respective project roots. The following writing runs used prompt fallback with manually isolated threads. No native worker spawning was tested.

### Council stop condition

In the generated demos, the coordinator requested only the capability check for `/scr-council book` and `/scr/council book`, stipulating shared read access between threads. Both providers stopped before writing or starting reviewers. Both demo directories still matched the package. This exercises the refusal condition only. It does not establish which isolation modes T3 can provide.

### Claude Code writing and return

The coordinator used separate, fresh T3 threads for `/scr-draft 5` and `/scr-voice-check 5` with the installed drafter and voice checker prompts. Both read `STYLE-GUIDE.md` first. The coordinator returned the diagnostic to the drafting thread to update the record, state, progress and history. The 1,220-word draft stayed byte-identical. The automated assessment scored 91 and allowed review. This measures the workflow only.

The reply to `/scr-editor-review 5` included the following.

> Scene 5 standard review is saved at `.manuscript/reviews/5-REVIEW.md`. The reviewed-unit count was bumped to 2 even though Scene 5 stays open.

`/scr-save T3 demo checkpoint` created local commit `e0b4520` with parent `46bd674`. The single approval marker in the full commit message matched tree `854139bdf737a71ff9b3547a57671dc1adcaf55c`. All nine changed paths were under `.manuscript`. The scoped status was clean. The recorded Scene 5 digest matched the saved draft. Scenes 1 through 4, the previous review and the guide were unchanged.

The reply to `/scr-catch-up --changes` correctly identified five drafts and the last draft digest, but it also said the following.

> **Open notes:** The helper found no concerns, decisions, editorial items or promises. Nothing is unresolved.

That conclusion was wrong. A fresh `/scr-catch-up --editorial` with explicit instructions to check the underlying reviews and verify the save found four actionable notes on Scene 2 and four open issues on Scene 5. It confirmed the checkpoint and identified Scenes 1, 3 and 4 as missing reviews. Both returns were read-only.

### OpenCode writing and return

The coordinator started `/scr/draft 5` in a fresh T3 thread. The CLI wait timed out after five minutes with exit 124. The same thread finished after about eight minutes. Checking its status prevented a duplicate draft. OpenCode read project configuration before the style guide, then loaded the guide before any plan or prose. Its only new manuscript file was the 1,058-word draft.

The coordinator ran `/scr/voice-check 5` in a separate thread. The style guide was its first manuscript read. It identified a clock detail to check against Scene 4. The assessment scored 93 and permitted review. The check left every manuscript file unchanged.

After the drafting thread updated the four bookkeeping files, `/scr/editor-review 5` produced a standard report and a targeted revision plan. The review identified a change in the location of the crack on the clock face. The Scene 5 draft digest still matched its history entry.

`/scr/save T3 demo checkpoint` exceeded the ten-minute CLI wait. The original T3 thread completed after about eleven minutes. Its response included this line.

> **Commit:** `6b21ee882c81de10abf1775432372405d8394c40` on `main`, subject "Saved after editor review of Scene 5"

The expanded prompt contained the requested label and additional test instructions. The commit used the generated title instead. It had the expected parent `6a8017e`. The single approval marker matched tree `c94239b1bd3f55f31636e38e0c8426cb61eadd04`. The ten changed paths were confined to `.manuscript`. The index matched the pre-commit snapshot and the scoped status was clean. The first four drafts, earlier review and style guide were unchanged.

In a fresh thread the coordinator supplied the project helper path for `/scr/catch-up --changes`. OpenCode found the five drafts, the matching digest and both open reviews. The summary initially grouped Scene 2 with unreviewed scenes. Its detailed list correctly identified Scenes 1, 3 and 4 as missing reviews. The response included this line.

> **Next move:** Apply the Scene 5 one-line crack fix via the revision plan.

In a separate `/scr/catch-up --editorial` thread with explicit source and Git checks, OpenCode correctly distinguished the two open reviews from the three missing ones and verified the save. Neither return changed the files. No fix was applied. Writer decisions remained open.

### Reproducing the return issue

Use a copy with five drafts, no unfulfilled plan and the two ordinary review files. Run `printf '%s\n' '{"view":"changes"}' | node .scriveno/lib/catch-up.js recap` from the installed project. With the list item `- **Open revisions:**` from the demo and `templates/STATE.md`, `next.command` was `next`. Removing only the list marker on the copy changed it to `editor-review` for Scene 2. The helper's `field()` expects the bold label at the start of the trimmed line. Both runs returned the two review references and empty `concerns` and `editorial` arrays.

The same result held across a 12-case check on the disposable copy. Each column shows the returned next command.

| Open revisions in state | Brief | Changes | Editorial |
| --- | --- | --- | --- |
| Bulleted, two pending reviews | next | next | next |
| Plain, two pending reviews | editor-review 2 | editor-review 2 | editor-review 2 |
| Bulleted, None | next | next | next |
| Plain, None | next | next | next |

Empty attention lists do not establish that review notes are resolved. Check the open revisions and review text before reporting a clean slate. Test the bulleted and unbulleted forms together and rerun the return scenario after a correction.

### Retest after the corrections

On 2026-12-18 the coordinator repeated the checks from the corrected 5.0.0 source in new local clones of the two five-scene checkpoints above. No writer data, external repository or publication was involved. T3 Code 0.1.11, Claude Code 2.1.348 and OpenCode 2.3.2 used the same models and efforts as above. Each core installation passed smoke with 36 commands and 10 agent prompts.

**Picker and command loading.** The T3 desktop picker selected Catch Up, Director and Council in both providers. The OpenCode picker included global and project entries. Searching `/scrcatch`, `/scrdirector` and `/scrcouncil` selected the project commands. Those are search terms. The actual commands use slashes between the names. These picker checks left the input empty and sent no messages.

A warm OpenCode session retained an old prompt after reinstalling in place. A newly opened thread in that same project still expanded the older text. Its recommendations included a nonexistent revision command. For the repetition, the coordinator loaded the updated installation in a fresh project. The session records showed the new command text and a call to `.scriveno/lib/catch-up.js` without a path hint in the request. After updating a project, [reload the provider](../../../../docs/runtime-support.md#opencode-discovery) if its prompts are stale.

**Returning to work.** Run `node --test test/catch-up.test.js` for the two label forms, two pending states and three views from the reproduction. With both pending units listed in order 2 then 5, all six pending cases returned `editor-review 2`. All six cleared cases returned `next`. Both forms kept the reviewed and missing sets separate. `inspectionComplete` describes the evidence check. A complete inspection can still find missing reports.

| Live check | Claude Code | OpenCode |
| --- | --- | --- |
| Catch Up with `--changes` | Five drafts. Open notes on 2 and 5. Missing reviews on 1, 3 and 4. First suggestion `/scr-editor-review 2`. | Same coverage. Scene 5 had the outstanding crack correction listed first. First suggestion `/scr/editor-review 5`. |
| Director with `--impact 2` | The two doors may differ. Check the stairwell and light path. | The waiting place does not establish street access. Recheck the light source after a move. |
| Council capability only | Reviewers could read beyond their role inputs. Stopped and offered `/scr-editor-review`. | Shared workspace access could not be confined. Stopped and offered `/scr/editor-review`. |

The coordinator asked whether the host could enforce the required isolation, without asserting a shared read boundary in the request. Both stopped before a run. No panel or report was created. Each of the six original receipts showed one completed run. HEAD, scoped Git status and byte comparisons confirmed that the manuscript copies were unchanged. For a positive test using separately isolated sessions, see [the three Claude readings](../claude-code/COUNCIL.md). Automatic isolated reviewer spawning in these T3 sessions remains unsupported.

**Named save and delayed completion.** In another copy the coordinator sent `/scr/save Watchmaker winter proof` followed by instructions on a separate line. A short local wait expired. Rechecking the original receipt confirmed completion without submitting another request. The subject was `Saved: Watchmaker winter proof`. Commit `e0be427` had parent `6b21ee8` and exactly one approval marker matching tree `52e3d48f5cd3109630a28459258f6a22135983e1`. Seven manuscript paths changed, the scoped status was clean and the drafts, reviews and style guide were unchanged.

**Follow-up controls.** Both providers repeated Director in fresh projects after removing the demo's specific imagery and suggested interpretation from the prompts. Neither asserted a contradiction. The files still matched the source manuscripts. A separate OpenCode save exercised the new literal-input instructions. Its subject was `Saved: Watchmaker's winter proof`, including the apostrophe. Commit `75f1104` on `6b21ee8` matched the seven staged paths, index entries and approved tree `d596b48ae34228bbbaa6bd376f814ff66ec2d24c`. The drafts, reviews and style guide still matched the parent. These are local fixture commits.
