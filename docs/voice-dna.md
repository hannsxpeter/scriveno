# Write with your voice

Scriveno calls your project style guide Voice DNA. It lives in `.manuscript/STYLE-GUIDE.md` and describes how you want this work to sound. You can record preferences such as short sentences, dry humor, varied dialogue, precise instructions, or a measured approach to evidence. The drafting instructions load your guide first for each section.

See how the same fixed brief reads with and without style guidance in the [Voice DNA example](../data/proof/voice-dna/README.md).

## Build and try a style guide

1. Run `/scr:profile-writer` for a guided interview, or try `/scr:profile-writer --analyze <file>` with a local sample that represents the style you want. You can also use `--reference` to discuss traits of works you admire. Scriveno proposes rules and shows you the changes for approval. An imported manuscript comes with a proposed guide you can review.
2. Run `/scr:voice-test` with a populated guide. Scriveno writes a short piece that fits your type of work. Tell it what sounds right and where you'd write differently. Approve the sample when it feels right. Scriveno records which guide you approved so it can use that guide for drafting.
3. After drafting, read your work alongside the guide. Use `/scr:voice-check` to identify departures and see the passages behind each finding. Decide which passages to revise, then check the revised work again.

These examples use `/scr:` spelling. Use the equivalent command for your AI app. [Getting started](getting-started.md#find-your-command-spelling)

## What to put in the guide

| Area | What you might describe |
| --- | --- |
| Point of view and stance | Close third person, present tense, or how openly an argument acknowledges uncertainty |
| Sentence and paragraph rhythm | Short sentences in tense moments, longer sentences for reflection, and when to start a new paragraph |
| Word choice | Which words feel natural and when to define technical terms |
| Figurative language | Where a recurring image belongs and how often to use a comparison |
| Dialogue and interaction | How characters interrupt each other, when to use an action beat, or how a procedure addresses the reader |
| Detail | What sensory or practical details to include and which details to leave for later |
| Pacing and transitions | When to slow down, summarize, mark a scene break, or hand off to the next section |
| Reference examples | Passages you approve as examples of rhythm, tone, or structure |
| Always, Never, and Consider | Firm preferences and suggestions you want Scriveno to apply in context |

Concrete rules give you something to evaluate in the sample. “Start each procedure with what the reader needs at hand” tells the drafter more than “make it practical.” “Use short paragraphs in an argument scene” leaves room for longer passages elsewhere.

## Sacred voice registers

Sacred and historical projects can give each passage its own register. The plan names the register, and the guide describes how to handle it in this work. When the plan omits a register, the drafter defaults to narrative-historical.

| Register | Character | Example Pattern |
|----------|-----------|-----------------|
| **Prophetic** | Urgent, declarative, oracular | "Thus says the Lord" framing, imperative mood, repetition for emphasis |
| **Wisdom** | Aphoristic, reflective, balanced | Parallelism, "Better X than Y" structures, observational tone |
| **Legal / Halakhic** | Precise, conditional, imperative | Case-law structure, exhaustive enumeration, binding weight |
| **Liturgical** | Formal, rhythmic, responsive | Call-and-response, doxological language, musical awareness |
| **Narrative-historical** | Chronicle-like, temporal, factual | Sequential narration, genealogical asides, minimal editorializing |
| **Apocalyptic** | Visionary, symbolic, cosmic | "I saw..." framing, symbolic numbers, throne-room scenes |
| **Epistolary** | Personal, didactic, pastoral | Greeting formula, practical instruction, closing benediction |
| **Poetic / Psalmic** | Musical, metaphorical, parallelism-heavy | Hebrew parallelism patterns, emotional range, chiastic structures |
| **Parabolic** | Allegorical, story-within-story | "The kingdom of heaven is like..." concrete daily-life imagery |
| **Didactic** | Instructional, systematic, expository | Topic-by-topic structure, teacher-student dynamic, Q&A format |

Read the work type and source options in the [Sacred text guide](sacred-texts.md).

## How the drafter uses your guide

For each scene, section or other atomic unit, Draft needs a [verified, isolated session](subagent-spawning-protocol.md#worker-isolation-preflight). The drafter reads the approved style guide first, followed by the plan and relevant project material. Up to 200 words from the end of the previous unit can help carry the rhythm across a break. If the host cannot isolate the drafter, Draft pauses before sharing the brief.

The project guide has priority over `WRITING-RULES.md`, which contains general writing guidance. The project file `PITFALLS.md` or the installed guide for your work type adds reminders about common problems, such as a procedure with missing prerequisites. These reminders sit below the other two guides.

If you use the project settings directly, `draft.rigor` can be `standard` or `strict`, `draft.context_profile` can be `minimal`, `standard`, or `full`, and `draft.pitfalls_enabled` controls whether to use the work-type reminders. [Drafter quality reference](drafter-quality.md)

### Revising a passage

With `/scr:draft N --revise` or `/scr:line-edit --selection`, say what you want to improve and which words must stay. Scriveno compares the change with the original in context before offering a diff. For example, a clearer description of a gesture can spoil a joke if it comes between the setup and the punch line. Scriveno can leave both lines together and clarify the gesture earlier, provided that spot is in your selection. If the change would cost you the joke, expect an explanation of the tradeoff. You can keep the original. Only the exact change you approve for the named file can be applied.

## Voice decisions

| Available comparison | Band | Progression |
| --- | --- | --- |
| Score below 75 | Attention | Pause, regardless of the drift threshold |
| Score from 75 up to but below 90 | Warning | Continue with the warning unless drift exceeds the threshold |
| Score 90 or above | Pass | Continue unless drift exceeds the threshold |
| Comparison unavailable | Unverified | Pause automatic progression and show what verification is missing |

Only a fresh, isolated comparison supplies a score. If the request permits fallback, the host can run a verified separate session and must disclose it. A native-only request stops when no eligible native worker is available. A drafter's self-check leaves the score unverified. Use the cited passages and your own reading to judge the result.

All scored rows use `drift = (100 - score) / 100`. Pause when drift **exceeds** the threshold. Equality is permitted. The default threshold is 0.3. Keep the existing `voice.drift_threshold` value and report all reasons that fired. On upgrade, scores 70 through 74 now pause under the below-75 rule even when the stored threshold permits them. A tighter threshold can pause a result in any scored band. A score in the warning band is still reported if drafting can continue.

Run `node <data-dir>/lib/voice-profiles.js assessment <score|unverified>` for an individual passage or an unavailable comparison. Use `.scriveno` for a project installation or `~/.scriveno` for a global installation as `<data-dir>`. Results include `band`, `pause`, and `reasons`. Before direct, chained or retried drafting, run `node <data-dir>/lib/voice-profiles.js guide`. A missing or template guide routes to `/scr:profile-writer`. The shared template check looks for template placeholders or fewer than eight substantive, non-heading lines. An uncalibrated guide routes to `/scr:voice-test`. Older guides marked calibrated remain readable. A profile remains a prerequisite even when the writer skips unit planning. `quick-write` uses the current conversation and discloses whether it verified the new passage with `--full`.

The comparison cites evidence for cadence, register, diction and dialogue. Pass those findings and the relevant passages to a separate, writer-approved rewrite. Keep the score out of the rewrite prompt. Recheck the changed text in a fresh context.

### Chapter and manuscript coverage

The first draft, resumed draft, applied revision and `/scr:voice-check N` compare the guide against the complete chapter in plan order, including every unchanged scene. Use the active installation's helper from the resolved project root. This example scopes the check to chapter 3. Replace the example helper path with the active installation's path, and `REVISION_FROM_REVIEW_SCOPE` with the exact token from the first command. Use `all` in both calls for a manuscript review. If you capture the checker JSON to a file before passing it to the helper, use a temporary location outside the project.

```sh
node "/absolute/path/to/.scriveno/lib/voice-profiles.js" review-scope 3
node "/absolute/path/to/.scriveno/lib/voice-profiles.js" review-result 3 "REVISION_FROM_REVIEW_SCOPE" < "/absolute/temporary/path/checker-result.json"
```

Send the returned `guide` first, then the full `text` and exact `file` label of each ordered `drafts` entry. The isolated checker echoes the `revision` alongside a numeric 0-100 Overall score and a `scenes` array with one ordered row per file. Each row includes `file`, `opening` and `closing` quotes from the first and last prose lines and a voice `observation`. Pass the checker JSON unchanged to `review-result` with the token supplied to the checker. The helper verifies the current guide, plans, drafts, revision and scene evidence before returning a decision. It accepts a matching older token and result when the scope remains byte-identical. Start each new comparison with `review-scope` and a fresh checker. The writer can inspect the observations and flagged passages to judge the diagnosis.

Voice review and translation share the same draft inventory. Plans in `.manuscript/plans/` take precedence per unit. Drafts follow plan IDs in natural order, so scene 2 precedes scene 10. A consolidated file can represent a planned unit if it is the sole body draft. If the unit has no plans, the helper selects the consolidated file and lists its shadowed drafts. A single differently named draft can represent a legacy descriptive plan when each is the only candidate. The helper reports that match. Missing or extra drafts in a planned scene set and competing consolidated and scene drafts block the comparison. Manuscript-wide voice review covers units with drafts and pauses if there are descriptive body drafts whose position it cannot establish. A changed scope, invalid evidence or unavailable isolated review also leaves the result unverified and pauses automatic progression.

## Profiles and guide history

`/scr:profile-writer --profile fiction/watchmaker --analyze Sample.md` creates a named profile proposal. The six kinds are personal, professional, academic, fiction, narrator and character. `--profiles` lists stored profiles. A named profile remains separate from the active guide until the writer approves the diff from `--use <kind/name>`. An explicitly selected character profile guides that speaker independently of narration. The project guide is always loaded first, and the series guide remains an optional baseline.

`/scr:voice-test` binds the sample approval to the guide bytes used for it. Sample approval uses the exact preview. Later checks tolerate line-ending differences, trailing spaces and final blank lines. A change to the words or indentation requires calibration. `/scr:profile-writer --versions` lists stored snapshots. `--restore <version>` previews a snapshot, then restores it after confirmation. An exact restored guide uses its matching calibration if available. Legacy projects without version history still read the existing calibration flag. The first confirmed guide change begins a version history. An unsnapshotted version can be calibrated after it is restored.

Profiles and versions live in `.manuscript/voice/`. Use explicit import or export to work with the legacy profile in your home folder. An ordinary save includes the active guide and `.manuscript/VOICE-CALIBRATION.json`. This record contains a guide digest, format version, command and approval time. A null time means the current guide needs calibration. Private snapshots and named profiles stay local by default. If you want a private sample kept out of the project history, approve source references and style traits alone. Remember that the AI app may send text it reads to its model provider. A learning proposal that affects voice stays a proposal until the writer approves the actual guide diff.

### Installed helper

Use the installed `lib/voice-profiles.js` from the selected work's project root. The helper returns JSON. Previews read the current project state. Show the complete intended diff before asking for approval. Add the preview's exact `approval` as the final argument to the corresponding `apply` call and resend the same payload when there is one. If the input paths or bytes change, generate a fresh preview and seek approval again. A write lock serializes helper operations. If a run was interrupted and left `.manuscript/.voice-write.lock`, stop and establish whether its owner still has a write in progress before any cleanup or retry.

| Read or preview command | Input or purpose |
| --- | --- |
| `profiles`, `profile <kind/name>`, `versions` | Read project records |
| `inputs [character/<name> ...]` | Retrieve the source guide first, then scoped speaker overlays |
| `preview profile <kind/name>`, `preview guide` | JSON object on stdin with proposed `text` |
| `preview activate <kind/name>`, `preview restore <version>` | Resolve the stored profile or snapshot, then show the active guide diff |
| `preview calibrate` | Capture the exact guide before showing a sample. Apply only after sample approval |
| `check-length` | JSON with the exact draft `text`, one or both of `min` and `max`, and optional `locale`. Require exit 0 and `ok: true` for a hard limit. |
| `preview selection <draft-filename>` | JSON with exact `edits` and `protected` strings. For a scene with hard bounds include `limits` with the same bounds and optional locale. Apply rechecks the full proposed file. |
| `target <lang>/<register>`, `preview target <lang>/<register>` | Read a target profile, or propose one using JSON with `text` |
| `terms` | Read JSON with `entries` of `{source, target, location}`. Return conflicts for a writer decision |

`/scr:voice-check --compare` compares passages to approved exemplars and cites cadence, register, diction, dialogue and intentional exceptions. `/scr:line-edit --selection` previews exact spans against unique anchors. Check meaning and voice before approval. Any unselected prose, formatting and line endings stay byte-identical. A protected overlap, duplicate anchor or changed file cancels the edit.

### Translated voices

Set up target guidance with `/scr:translation-glossary ja --voice formal`, then use `/scr:translate ja --register formal`. Profiles are scoped to the work, language and register. An explicitly requested missing profile pauses the run. Without a selected target profile, the existing source-guide workflow can produce a provisional translation and reports the missing target guidance. Each fresh translator reads voice guidance before source text, then approved terms, speaker guidance, relevant memory and the prior translated tail. Conflicting approved terms require a decision. Target-language preferences are stored separately for that translation.

Use `/scr:back-translate <language>` to compare meaning and target register independently. Check evidence, names, numbers, units, qualifiers, negation and omissions separately from style. A translation and a model comparison remain distinct from a qualified target-language reader's review.

## If a draft sounds wrong

- For a tone that feels too formal, look at the guide's word choice and sentence rhythm. Give a concrete example of the tone you want.
- If characters sound alike, add a few distinct speech habits for each in the cast notes. For example, one speaker might answer in fragments while another explains their reasoning.
- If the prose leans too heavily on imagery, name places where you want it to stay literal. Use examples from your own prose to show how often an image feels right.
- If it sounds generic, ask `/scr:voice-check` for passages and reasons. Read the examples before deciding which edits to make. [Authenticity and AI detectors](authenticity-and-detectors.md)

The shipped guided and unguided examples are also used in a local regression check. It looks for specific traits in those two passages. [Comparison fixtures](../data/proof/voice-dna/eval-fixtures.json) · [Evaluation results and limits](../data/proof/voice-dna/EVALUATION.md)

## Related guides

- [Getting started](getting-started.md)
- [Full list of all 130 commands](command-reference.md)
- [Work types](work-types.md)
- [Proof Artifacts](proof-artifacts.md)
