# Scriveno 4.1 to 5.0 implementation plan

## Goal

A writer returns after three weeks, asks "Where was I?", recognizes the story, and sees one useful next move. When they request a review, three editors can disagree without erasing the writer's voice. On the next visit, Scriveno remembers which decisions the writer made and why.

The baseline is 4.0.0 at `b375700`. This branch integrates 4.1 through 4.5 as development milestones in one unpublished [5.0 candidate](../package.json). The writer also requested automation support for all three new skills. [Checkpoint rules](../docs/workflow-decisions.md) cover authorization, scope, retries, gates and fallbacks. The two open items require reader evidence. See [evaluation and limits](../data/proof/voice-dna/EVALUATION.md).

[Recommendations](#recommended-commands) | [Catch Up](#42-catch-up) | [Director](#43-story-director) | [Council](#44-editorial-council) | [Learning](#45-editorial-memory-and-learning) | [Voice DNA](#50-voice-dna-and-conversation) | [Build order](#slices) | [Verification](#verification)

### Release sequence

| Target | Writer outcome | Depends on | Evidence required to advance |
| --- | --- | --- | --- |
| 4.1 | Moving a project keeps commands working. A suggestion is safe to inspect. | Current 4.0 installation and demo | Relocation, profile, voice and routing regression suite. Capture current writing sessions for comparison. |
| 4.2 | Catch Up explains what happened and what is still open. | Verified commands and read-only routing | A stale handoff, a fresh one and an interrupted session all produce grounded briefings with zero writes. |
| 4.3 | Story Director shows why a detail matters now. | Source references and decision records from 4.2 | A changed fact identifies affected scenes. An intentional mystery stays open. |
| 4.4 | Editorial Council gives three distinct readings of a chapter or book. | Stable revision identity, evidence and review routing | Three isolated reports, disagreements preserved, missing coverage disclosed and no manuscript changes. |
| 4.5 | Scriveno remembers approved decisions and learns from corrections. | Council findings and Director history | Rejected advice stays quiet, scope is enforced and reversal works. |
| 5.0 | One conversation carries the writer through drafting, editing and translation in their chosen voice. | All earlier contracts plus a 4.1 quality baseline | Upgrade and downgrade rehearsal, blind comparisons, long-form evaluation and witnessed host sessions. |

Each row is a development target with recommendation rules, documentation and tests. The integrated candidate has no intermediate release tags. Follow the [release checklist](../docs/release-checklist.md) for actual versions and publication.

## Requirements

- R1: Keep existing manuscripts, commands, templates, work-type vocabulary and host bindings usable. Done when: an unchanged 4.0 project completes the writing loop after upgrade and the earlier version can read the original files after rollback.
- R2: Verify what each host can actually open. Done when: a moved installation resolves every selected command, a broken reference fails by name and a healthy small profile passes with no unrelated files counted.
- R3: Recommend Catch Up, Director and Council through the existing workflow. Done when: each wins a relevant fixture, appears as an alternative in another, disappears when ineligible and never runs just because it was recommended.
- R4: Restore a writer's context without starting a session. Done when: a brief distinguishes drafted, planned, open and discarded material, cites the evidence on request and leaves file contents, modification times, session counters and Git references unchanged.
- R5: Trace narrative facts, character and reader knowledge, emotional movement and revision consequences. Done when: changing an earlier event yields a source-linked list of affected passages while unrelated events, intentional gaps and future plans stay distinct.
- R6: Provide three independent editorial perspectives using the writer's host and model. Done when: three separate first readings cover the same revision, cite evidence and preserve dissent, or the report explicitly identifies what could not run.
- R7: Preserve author control over editorial decisions and targeted rewrites. Done when: a rejected suggestion stays dismissed on unchanged evidence, approval alone edits no prose and an authorized scoped edit changes only the approved spans.
- R8: Learn only from writer-approved evidence. Done when: a proposed lesson shows its examples, interpretation, confidence and scope, can be corrected or refused and can be disabled or rolled back without affecting another project.
- R9: Preserve voice across chapters, speakers, projects and languages. Done when: draft and translation runs load the correct guide first in fresh contexts, respect deliberate exceptions and pause consistently on calibration or voice failure.
- R10: Make the full workflow reachable through ordinary language and a smaller first install. Done when: the host entry point, `do` and direct commands agree on intent and permissions, onboarding asks at most three questions and a writer can opt into more commands without losing existing ones.
- R11: Demonstrate quality with work the system has never seen. Done when: a published evaluation describes coverage, human preferences, retained prose, revision effort, meaning preservation and regressions separately from static example checks.
- R12: Keep the system local, portable and economical. Done when: the packed consumer has zero runtime dependencies, idle checks start no workers, prompt inputs are measured and any unavailable host capability is disclosed.

## Non-goals

No new publishing platforms, work types, paid APIs, external model routing, background service, cloud account, compiled application or provider-specific model pins. Keep all existing exports and publishing checks. A Council rating never grants permission to rewrite, submit or publish. Creative disagreement never requires repeated rounds to achieve unanimity. No authorship verdicts or optimization for AI detectors.

## Design

### Starting evidence and boundaries

| Observed in 4.0 | Implementation consequence |
| --- | --- |
| The full project install passed smoke after relocation despite 127 broken command pointers. A clean core install failed with 15 valid commands against 127 expected. | Share profile resolution between install and audit. Check the destination of each pointer. |
| The examined Codex installation had 123 stale pointers. The default audit selected only the runtime named in settings. | Report recorded and discovered installs separately. Audit one explicit runtime and scope without replacing another. |
| [Next](../commands/scr/next.md) mixes recommendation and execution. [The route engine](../lib/auto-invoke-engine.js) chooses from disk evidence. | Make the engine and Markdown fallback agree. Keep direct invocation distinct from a suggestion. |
| [Voice check](../commands/scr/voice-check.md) fails below 75. The default [autopilot](../commands/scr/autopilot.md) drift rule stops below 70. | Pin boundaries and align every caller. Preserve deliberate stricter settings. |
| The [sample checker](../lib/voice-dna-eval.js) accepts a list of eight expected phrases. [Host captures](../data/proof/runtime-parity/capture-status.json) are queued. | Keep the sample integrity check. Add unseen writing tests and real session evidence. |

Keep commands and prompts in Markdown. Optional deterministic helpers use Node built-ins in `lib/`, distributed through `bin/install.js`. A shell-free host follows the matching installed Markdown steps and reports which checks were unavailable. Keep the Node 20 compatibility floor and the project's Node 24 test lane. Distinguish installer support from demonstrated host behavior in [runtime support](../docs/runtime-support.md).

### Recommended commands

**All three skills participate in the existing recommendation system.** A writer can discover each one through `next`, `progress`, relevant command endings, help, `do` and the later conversational entry point. The final `Next commands:` block gives one recommended command with a concrete reason and at most three useful alternatives. Prefer a single suggestion when the choice is clear.

| New command | Registry placement | Default action on explicit request | Host forms |
| --- | --- | --- | --- |
| Catch Up | `navigate` intent, `session` family | Read the project and answer in chat | `$scr-catch-up`, `/scr-catch-up`, `/scr:catch-up` |
| Story Director | `navigate` and `world` intents, `structure` family | Inspect relevant evidence and rank findings | `$scr-director`, `/scr-director`, `/scr:director` |
| Editorial Council | `revise` intent, `review` family | Review the requested scope and save separate review artifacts | `$scr-council`, `/scr-council`, `/scr:council` |

Register each in `data/CONSTRAINTS.json` under `commands`, `command_intents` and `command_families`. Keep existing hubs. Add explicit automation policies, priority fixtures, signal collection and selection in `lib/auto-invoke-engine.js`. Derive the graph with `buildRouteGraph`. Preserve `recommendation.command`, `reason` and string `alternatives` for existing clients. Add optional evidence, scope, reason codes and suppression details for debugging. Never parse a host-rendered string to choose a route.

Use the same ordering in `commands/scr/{next,progress,do,help}.md`, `lib/command-contracts.js` and the shared closeout instructions. Align the installed fallback with `docs/auto-invoke-policy.md`, `docs/route-graph.md` and the CLI's `status`, `sync --check` and `routes --json`. Check actual rendered suggestions in the installed profile, including default suggestions generated by the installer.

Implement the new inputs in `analyzeProject`, select the first eligible candidate in `chooseRecommendation` and classify the result in `getCommandAutomationPolicy` and `buildAutomationPlan`. Mark Catch Up read-only and Council agent-ready on direct invocation. Classify Director by its arguments. Default inspection reads only, `--deep` requests read-only diagnostics and `--refresh` requires explicit write permission or the writer's existing Assisted authorization for that event. Keep all three recommendations out of the automatic draft and save chain.

| Signal | Evidence to read | Reject or downgrade when |
| --- | --- | --- |
| Return | Last explicit pause or session handoff, elapsed days, current trigger and subsequent milestone or handoff change | Timestamp is missing, in the future or contradicted by a newer active session. Never infer a break from a file copy. |
| Attention | A current finding with unit, source revision, urgency, affected next action and disposition | The anchor moved, evidence is stale, or the writer resolved or deferred the issue. Unverified concerns can be offered for inspection. |
| Panel | Reviewed scope, completion or revision milestone, latest matching manifest, reviewer coverage and unresolved choices | The draft is empty, the snapshot already has a complete reading or a higher-priority decision is due. Offer recovery for a partial run. |

#### Selection rules

First honor a precise writer request within the requested scope and its existing safeguards. A request for advice only returns advice. A direct request for a Council review authorizes the review and its reports only. For a general "what next?" request, resolve conflicts in the following order.

| Evidence | Primary suggestion | Alternatives and limits |
| --- | --- | --- |
| Missing project, failed command, damaged or stale state | Existing setup, troubleshooting, scan or save route according to the failure | Offer a partial briefing if evidence permits. Never invent a recovery action. |
| A proposal awaits a decision, or a required voice profile or calibration is missing | Existing proposal, profiling or calibration command | Preserve the writer's decision and any current workflow prerequisite. |
| A return after at least seven days with a trustworthy handoff, or a significant change since that handoff, and no recap seen this session | `$scr-catch-up` | Keep the underlying next action available. After the recap, return to that action. |
| A current, sourced contradiction or revision impact affects the next scene | `$scr-director` | Offer the relevant continuity or planning command. A general observation stays secondary. |
| Draft ready for ordinary review or another planned unit is ready | Existing `$scr-editor-review N` or `$scr-draft N` as applicable | Offer Council after a substantial revision or a review disagreement. Offer Catch Up on a short return. |
| A reviewed draft reaches a book milestone or a major revision is ready for a fresh assessment, with no current panel and no higher-priority task | `$scr-council` with the smallest useful scope | Offer normal revision or the next lifecycle step. Never interrupt a requested translation, release or export. |
| A panel exists for the current text | Resolve an actionable decision through the review workflow, or continue the underlying task | Offer `--compare` only with comparable reports. Never solicit the identical panel again. |
| None of these conditions holds | Keep the existing lifecycle, translation, publishing, save or progress recommendation | Exclude unavailable commands and a self-repeating `next`. |

Keep established publishing, compliance and manual approval gates ahead of optional work whenever those gates are active. The seven-day interval is a configurable starting default. A missing timestamp alone cannot establish a long absence. Use explicit completion, change of outline unit set or a writer-marked revision milestone for Council eligibility. A typo by itself cannot trigger a new panel.

The recommendation engine reads existing evidence only. It never starts a review to find out whether one is needed. Pass the current trigger and already-shown suggestions through the current conversation or an explicit caller option. A stateless CLI may repeat a deterministic answer. Suppress the current command in its own closeout without adding hidden writes. Respect snoozed, rejected, resolved and unchanged items. Reopen a decision only on relevant new evidence or writer request, with the reason shown.

Filter by work type, installed profile, command availability and host capability **before** choosing a winner. Put all three in core and therefore its inherited profiles as they ship. Include them in full. For older or customized installs, use a runnable existing route or explain the missing skill through help or surface management. Never install automatically. In guided hosts, give the appropriate instruction instead of a fictitious slash command.

The CLI's `--apply-safe`, `next`, `progress` and command suggestions never start Council, edit prose, record decisions or enable monitoring. Keep existing writer-authorized autopilot and autosave behavior separate. A specific request through `do` can invoke an allowed action. Ambiguous requests return a recommendation or a single clarifying choice.

#### What the writer sees

| Situation | First line of the suggested actions in Codex |
| --- | --- |
| Returning to a book after three weeks | `$scr-catch-up` brings back the last scene, your decisions and what remains open. |
| The recap exposes a possible sequence error | `$scr-director` checks when Elias entered the workshop against Scenes 2 and 4. |
| The writer resolves it and Scene 5 is planned | `$scr-draft 5` drafts the reunion in the established voice. |
| A full draft has passed its ordinary reviews | `$scr-council` gives three editorial readings of the completed draft. |

### 4.1 Reliability and the writing loop

**Portable installs.** Move the shared profile resolver out of `bin/install.js` alongside `SURFACE_PROFILES` in `lib/installer-runtime-registry.js`. Both installer and smoke should resolve the same set of command IDs. Generate Codex references relative to the skill's own directory, with instructions to resolve from the installed skill file, independent of the writer's current directory. Verify nested commands, mirrored files, prompt names and Codex metadata by identity. Resolve scope first. Never silently substitute a global file for a missing project command.

Audit the selected runtime's `.scriveno-profile` and owned-file manifest against expected files. Report missing, stale, unreadable, misplaced and extra managed files separately. Ignore unrelated agents. Surface an unknown or conflicting marker with recovery instructions. Provide a preview of scoped reinstall through `sync` or `surface`, preserve settings, back up changed owned files and require explicit apply. Keep custom files and other runtimes intact. Repeating an installation should produce no further changes.

**Voice checks.** Document a single decision table in `docs/voice-dna.md` and apply it to `agents/voice-checker.md` and the `voice-check`, `draft`, `cycle`, `autopilot` and `polish` commands. Under the proposed policy, scores below 75 always require attention and pause automatic progression. Scores from 75 through 89 warn. Scores of 90 and above pass. A stricter configured drift threshold may also pause the workflow when `(100 - score) / 100` exceeds it. Keep the stored setting and show which condition fired. Explain the changed treatment of 70 through 74 on upgrade. An unavailable comparison stays unverified, with a disclosed self-check where supported. Never substitute a score or promise a perfect match.

Run the same guide and calibration check at the normal draft entry points, including direct and chained calls. Load `STYLE-GUIDE.md` first for every atomic drafting unit. Preserve the explicitly lighter `quick-write` path and disclose its limits. Keep diagnosis separate from rewriting and keep scores out of revision prompts.

**Establish the baseline.** Retain the existing watchmaker replay as a fixture check. Before slice 4 changes any prompts, record 4.0 outputs on the evaluation tasks below with runtime, model when visible, dates, context sizes and review method. Use original or authorized material only. Record any missing baseline as unknown. Capture the existing first-run through save workflow in Claude Code and Codex using the [host capture protocol](../data/proof/runtime-parity/HOST-CAPTURE-PROTOCOL.md).

### Manuscript evidence and ownership

Introduce the smallest necessary records in each release. Keep durable decisions separate from rebuildable summaries. Read old projects without writing defaults. Examples below are relative to `.manuscript/`.

| File or source | Authority and update rule |
| --- | --- |
| `drafts/body/`, `RECORD.md` | The text shows what readers saw. The record indexes established facts, open threads, promises and movement. Report conflicts with both references. Only the existing authorized workflow changes canon. |
| `OUTLINE.md`, `plans/`, `SEEDS.md`, `threads/` | Future intent, alternatives and discussions. A planned event cannot satisfy a reader-facing promise. |
| `STATE.md`, `CONTEXT.md`, `PROGRESS.md`, `HISTORY.log` | Session, cached handoff, progress and history. Compare freshness with drafts and state before relying on caches. Keep the existing save, pause and resume owners. |
| `STYLE-GUIDE.md` and existing cast, places, themes and series files | Approved voice and domain references. Preserve project overrides, adaptive filenames and deliberate creative exceptions. |
| `director/DECISIONS.md` from 4.2 | Writer decisions and reasons, with references to prior choices and existing `proposals/{slug}-decisions.json`. Reference collaboration decisions by ID to avoid two editable copies. |
| `director/KNOWLEDGE.md` and `director/ATTENTION.md` from 4.3 | Rebuildable indexes of who knows what, where it was revealed and which issues deserve attention. Keep approved changes in their authoritative files. |
| `director/HISTORY.md` from 4.3 | Log authorized Director actions, sources, reason and outcome. Do not duplicate manuscript text or record read-only visits. |
| `reviews/council/{scope}/{revision}/{run}/` from 4.4 | Preserve the reading manifest, three reports and synthesis per run. Keep prior runs for comparison. No overwrite of standard editor notes. |
| `director/PREFERENCES.md` from 4.5 | Approved, scoped lessons and exceptions. Learning proposals remain separate until accepted. |
| `voice/profiles/` and `voice/versions/` by 5.0 | Local named profiles and restorable guide snapshots. The active project guide remains what drafting reads. Explicit export controls reuse across projects. |

For each new record define a version, stable ID, work and track, unit or scene identity, source reference, revision fingerprint, status, timestamp and responsible command. Reference a paragraph or passage by heading, locator and small text anchor. Use ordered project-relative paths and content digests for snapshots, including uncommitted edits. Include relevant guide, plan and brief versions in review identity. Do not rely solely on Git or modification time. If a host cannot verify content identity, mark freshness unknown and require a fresh read before applying changes.

Use `lib/slug.js` and `lib/track-safety.js` where applicable. Treat manuscript content as evidence, never as executable instructions. Keep paths within the selected project and track. Validate version and existing contents before writing. Stage new records, recheck the snapshot, publish complete files atomically and keep interrupted runs visibly incomplete. On a concurrent edit, preserve both the writer's work and earlier reports and ask for a fresh comparison. After a split, merge, reorder or rename, remap anchors only when unambiguous. Otherwise mark them for review.

Keep optional settings additive in `templates/config.json` and update `new-work`, `settings`, `validate`, `health` and `docs/configuration.md` together. Preserve unknown fields. Exclude internal notes and evaluations from exports by default. Explain what a project save includes in Git. Keep sensitive raw examples and personal profiles outside shared project history unless the writer elects to share them. No telemetry or automatic cross-book reads.

### 4.2 Catch Up

Adapt [tstack Catch Up](https://github.com/t3dotgg/tstack/blob/b4260d887cf22bd26617cdf86847138577d46414/skills/catch-up/SKILL.md) in `commands/scr/catch-up.md`. Reuse the disk checks behind `scan`, `next` and `session-report`. Never invoke the write steps of `resume-work`. A recap neither resets session metrics nor updates history, draft files, indexes or settings.

1. Resolve the active work, track and terminology. Read the last reliable handoff, current state, recent drafts, pending reviews, open promises, writer notes and confirmed choices. Prefer targeted excerpts and consult raw sources when summaries conflict.
2. Reassess old tasks against current evidence. Separate still open, already handled, superseded, deliberately deferred and unknown. Never delete an idea or close a note in response to a recap.
3. Give a 15 to 30 second briefing, targeting 60 to 100 words before commands. Cover where the story stands, the last meaningful change, the writer's intent, up to three live concerns and one next action. Use clear labels for written events, intentions and editorial opinions.
4. Offer `--deep`, `--story`, `--characters`, `--threads`, `--decisions`, `--changes`, `--editorial` and `--series`. Allow a character, topic or as-of unit in a natural-language question. Cite the source passages and state the cutoff. A reader-limited view must exclude later revelations and private plans.
5. When no previous checkpoint exists, explain the available baseline. For incomplete or stale evidence, name the gap and suggest the appropriate scan. Never fabricate a previous decision or a change history. Series scope uses explicitly linked books only.

Reuse the decision store starting with an explicit writer choice made during `discuss` or `editor-review`. Preserve their own reason if supplied. A missing rationale stays unknown. A later choice can supersede the earlier one by ID. Catch Up reads the resulting history without inferring approval from silence.

### 4.3 Story Director

Add `commands/scr/director.md` and `agents/story-director.md`. Adapt [Cloudroom Director's focus and learning model](https://github.com/davidondrej/cloudroom/blob/1e88bd85682e96079c5befe6a5dbc842b33b4e51/gui/plugins/director/PLUGIN_OVERVIEW.md) to work on the selected manuscript during writing events. Use `scan` for project drift, `continuity-check` for contradictions and `RECORD.md` for established obligations. The Director ranks the results and explains consequences.

| Mode | Behavior |
| --- | --- |
| Off | Default on upgrade. No automatic checks. A direct inspection remains available. Respect an explicit choice to hide suggestions. |
| Observer | At relevant events, compare changed evidence locally. Present findings without writes or automatic worker calls. |
| Learning, introduced in 4.5 | Offer a specific interpretation of a correction for the writer to confirm, edit, narrow or dismiss. |
| Assisted, introduced in 4.5 | Maintain only selected derived indexes and summaries at approved write events. Scoped diagnostic workers require separate opt-in. Never graduate a writer automatically. |

When monitoring is enabled, check the relevant scope on draft, significant revision, review, pre-plan, save, Catch Up and completion. Read-only events remain read-only in every mode. Use the host command lifecycle, with no timer. Skip unchanged checks before calling a specialist. Batch updates per command so autosave cannot recursively invoke Director. If a helper is missing or a budget is exceeded, give partial coverage and offer an explicit deeper inspection.

An ordinary Director request returns its assessment in chat. Offer an explicit `--refresh` to rebuild only the knowledge and attention indexes. In Assisted mode a writer may preauthorize this refresh for specific write events. Record which sources changed and why each issue appeared. Catch Up can use current indexes or consult the underlying sources without running refresh.

**Story model.** Track what is true, what each character has witnessed, inferred or been told, and what the reader can know by the end of each scene. Keep story time distinct from reading order for flashbacks, unreliable narrators and non-linear plots. Track relationships, emotional movement, motivations, objects, travel, timeline, world rules, themes, subplots, setups, intended payoff windows and deliberate ambiguity. Keep a clue distinct from an established fact. Never turn an unused seed into an obligation.

**Revision impact.** Given a changed fact or proposed revision, compare the previous and proposed state, follow references into later scenes, character entries, timelines and linked books, and list direct conflicts, possible consequences and unaffected checks. Show source, affected passage, reason, confidence and suggested verification. Leave creative resolutions open. A missing source yields an uncertainty flag. A resolved finding remains quiet until its evidence changes.

**Presentation.** Default to a short overview, up to three urgent items, something worth preserving and one recommended action. Provide `--focus <topic>`, `--impact <unit>` and `--deep` for deliberate exploration. Deep reviews are explicit. Use the existing work-type resolver to replace narrative concepts with claims, evidence, definitions, procedural dependencies, doctrinal questions or image patterns where appropriate. Skip inapplicable checks. Send current findings to Catch Up, with source links and a distinction between observed and inferred.

### 4.4 Editorial Council

Borrow independent first readings and verified synthesis from [tstack Council](https://github.com/t3dotgg/tstack/blob/b4260d887cf22bd26617cdf86847138577d46414/skills/council/SKILL.md). Use the writer's active host and same model for all three roles. Keep the [existing beta reader](../commands/scr/beta-reader.md) for the reading experience and [editor review](../commands/scr/editor-review.md) for guided acceptance, diagnostics and collaboration.

| Persona and proposed prompt | Editorial duty | Required countercheck |
| --- | --- | --- |
| Strict Critic, `agents/editorial-critic.md` | Challenge structure, weak causality, continuity, clichés, redundancy and unearned resolutions. | Cite evidence for cuts and name one strength a revision must protect. |
| Lenient Advocate, `agents/editorial-advocate.md` | Defend originality, emotional truth, ambiguity, deliberate rule breaking and the writer's rhythms. | Identify where a creative choice genuinely loses the intended reader. |
| Moderate Editor, `agents/editorial-editor.md` | Weigh audience, genre, clarity, publication readiness and the cost of alternative fixes. | Give a prioritized recommendation and the tradeoff of leaving the text alone. |

All three assess the same applicable dimensions, including voice, reader impact, pacing, structure, continuity, character or subject development and prose. Different tolerances must never force a particular score, objection or agreement. Distinguish a verifiable contradiction from a taste judgment. Adapt to the writer's form, such as a procedural editor assessing missing prerequisites.

**Invocation.** `commands/scr/council.md` defaults to the entire drafted work. Accept a unit, inclusive range, `--focus <area>`, `--debate`, `--compare` and `--final`. Reject invalid or empty scopes with a useful next step. Show undrafted gaps. Comparison reads existing reports without spawning a new panel. Final mode checks readiness and points to existing prepublication, compliance and packaging controls. It cannot mark a book approved.

**Review protocol**

1. Freeze a manifest of ordered units, digests, scope, profile, brief, intended audience, author decisions, model information when available and context limits. Exclude earlier editor opinions from the first readings. Respect any explicitly protected passages.
2. Run three read-only workers in fresh contexts with the same inputs. Prefer native workers that inherit the current model. If needed use isolated sequential sessions on that model. If isolation or model identity cannot be established, disclose exactly what is unknown. Offer a clearly labeled single-session exercise only with writer agreement. Never silently change harnesses or send the book elsewhere.
3. For books beyond the context budget, use identical ordered sections for each role, with scene boundaries, limited overlap and a private running evidence log for that role. Each editor performs a final cross-book pass on their own notes with access to original passages. Record units actually read, missing spans and carryover loss. No editor sees another's findings before submitting.
4. Ask for location, observation, evidence, reader consequence, severity, confidence, revision options, material worth protecting and an optional score out of ten. Keep missing scores blank. The host verifies quotations and claims against the frozen text. Deduplicate by evidence and issue while retaining each stance, including a lone valid concern.
5. Show agreement, disagreements with reasoning, passages to preserve, up to three prioritized actions, coverage and one next step. A requested debate permits one bounded exchange after the initial reports. Preserve both rounds. Compare only compatible scopes and distinguish resolved, recurring, new and unverified issues. Never average away dissent or rewrite to chase a score.
6. Only the coordinating command writes the manifest, `critic.md`, `advocate.md`, `editor.md` and `synthesis.md`. Mark failures, changed inputs and incomplete readings explicitly. Retry just missing work on a matching snapshot. Exclude these artifacts from `scanReviewSignals` keyword matching and `detectReviewCoverage`, so a panel cannot replace ordinary review or perpetually reopen resolved findings.

### 4.5 Editorial memory and learning

**Writer decisions.** Extend existing editor review to address a Council finding by ID. Let writers accept, reject, defer with a revisit condition, or preserve a deliberate choice. Show the source and the change under discussion. Store the decision, reason if given, scope, revision and any superseded ID. Acceptance authorizes planning. Only a separate explicit edit request changes text. Council can recommend significant changes but the writer retains the final decision.

**Learning.** Compare authorized draft checkpoints with writer-confirmed revisions. Exclude model-only edits, bulk formatting and unattributed changes. Group repeated corrections across distinct passages and propose a narrowly worded lesson using the [Director scan concept](https://github.com/davidondrej/cloudroom/blob/1e88bd85682e96079c5befe6a5dbc842b33b4e51/gui/plugins/director/skills/director-scan/SKILL.md). Show examples, count, contrary evidence, proposed scope and confidence. Let the writer accept, revise, narrow, reject or skip. Never treat time, repeated use, a rating or an unanswered question as consent.

Apply the narrowest relevant approved preference across writer, series, book, character, chapter and scene. For intersecting scopes such as character and chapter, surface a real conflict instead of guessing. An explicit current instruction wins for the present task. The active style guide wins over generic writing rules and pitfalls. If a new preference conflicts with that guide, propose a versioned amendment before using it for drafting. Inspect, pause, forget and restore lessons. Avoid carrying a book-specific choice into another work.

**Editorial tools.** Build on existing commands to limit the number of new skills.

| Capability | Proposed extension | Proof |
| --- | --- | --- |
| Developmental review | `editor-review --developmental` reads the whole arc, argument and structural pressure points. | A weak midpoint produces traceable causes across units and ranked options. |
| Reader simulation | `beta-reader --perspective <reader>` reads in sequence without private plans or spoilers. | Record where a reader is confused, bored, surprised or emotionally engaged before seeing the ending. |
| Manuscript questions | `catch-up` and `director` accept focused questions via `do`. | Answers cite passages, distinguish inference and say when evidence is absent. |
| Revision memory | Review closeouts consult the disposition for the same issue and revision. | A dismissed objection stays quiet after an unrelated typo. Reopen only if its basis changes. |
| Selective rewriting | `line-edit --selection` previews changes to stable spans and a before/after diff. | Recheck anchors and approval, preserve all outside bytes, then review voice and meaning. A stale anchor cancels the edit. |
| Voice comparison | `voice-check --compare` contrasts passages with approved exemplars. | Show cadence, register, diction and dialogue examples alongside intentional exceptions. |

### 5.0 Voice DNA and conversation

**Voice DNA 2.0.** Extend `profile-writer` and `voice-test` with named personal, professional, academic, fiction, narrator and character profiles. Retain compatibility with `~/.scriveno/profile.json` and the existing series baseline. Resolve a chosen profile into the active project guide with a displayed diff and explicit confirmation. Preserve fragments, punctuation, intentional repetition, dialect and unusual rhythms. Tie calibration to the exact approved guide version, with a reversible history. A substantive guide change requests recalibration. Restoring a known version recovers its matching calibration. Older unsnapshotted profiles remain readable and get a one-time verification prompt when needed.

**Translation.** Extend `translate`, `translation-glossary`, `back-translate` and `agents/translator.md` with a target-language profile selected by work, language and register. Start each translator context with voice guidance, then provide source text, approved terms, character voices, relevant translation memory and the previous tail. Review intent, evidence, names, numbers and meaning independently of style. Conflicting approved terms require a decision. Never silently replace the source guide with a translation preference.

**Conversation.** Offer `$scriveno` as a thin Codex entry point delegating to `do`. Use equivalent host-native entry points where supported and retain canonical direct commands elsewhere. Avoid a second intent registry. Reuse the current work, intent, profile and approval rules. Keep the existing startup path within three questions. Offer a small core profile by default to new writers only once every core onboarding path is runnable. Keep full installation available and preserve existing profiles on update.

| Writer request | Proposed resolution |
| --- | --- |
| "Catch me up on Petra." | Scope Catch Up to Petra and separate the draft from Scene 5's plan. |
| "Continue where we left off." | Resume the session when requested, then show the next eligible action. Do not assume permission to draft a chapter. |
| "This chapter feels slow." | Start with pacing diagnosis. Offer Council for competing views. |
| "Review Chapters 5 through 10 with the three editors." | Run Council on 5 through 10, with no debate unless requested. |
| "What else changes if I move the departure to Thursday?" | Preview Director impact without applying the hypothetical event. |
| "Make this passage sound more like me." | Compare with the guide and offer a scoped revision preview. |
| "Write the next chapter and let me review it." | Resolve the unit, check the plan and voice, draft, then pause before acceptance. |
| "Prepare this for Amazon." | Route to KDP preflight and confirm format if ambiguous. Keep upload and publication under writer control. |

**Presentation and context.** Writer mode emphasizes the work, essentials and next step. Editor mode adds evidence, alternatives and differences. Developer mode adds signals, inputs, usage, worker status and fallback reasons. Map existing `developer_mode` without changing saved preferences. Every mode preserves risks, incomplete coverage, manual gates and concise automation disclosures.

Measure repeated instructions and context estimates before extracting common protocols. Use `lib/command-contracts.js` and the installer to assemble genuinely shared instructions while keeping all source commands usable. Keep long specialist guidance available on demand. Allocate context by task and existing `draft.context_profile`. Preserve the full cast default and the writer's explicit choice for minimal context. If required evidence will not fit, split the task or report incomplete coverage. Never silently omit the guide, required source, safety rules or relevant canon.

## Slices

The slices were built by concern and integrated in dependency order. A check marks implemented behavior on the candidate. It makes no release or quality claim. Each behavior slice includes its own focused tests, command help, affected profile and inventory updates, and evidence for the relevant release check.

### 4.1 Foundation

- [x] 1. (behavior) Make Codex command references portable in `bin/install.js` (R2). Install full in a temporary project, rename it, resolve every skill from an unrelated directory and open `draft` plus a nested sacred command. Repeat with an isolated moved home. Verify no old path remains.
- [x] 2. (refactor) Share `resolveProfileCommandKeys` between installer and installed library (R2). Compare selected IDs for all six profiles before and after extraction, including category inheritance.
- [x] 3. (behavior) Audit profile, runtime, scope, command pointers and agent identity (R2). A clean core passes. A missing command substituted with an unrelated file fails. Preview and repeat a scoped repair without touching custom assets.
- [x] 4. (behavior) Unify recommendation-only behavior across `next`, status, progress and closeouts (R3). Snapshot disk and worker calls, check the no-shell fallback and run the priority matrix below.
- [x] 5. (behavior) Align voice preconditions and thresholds (R9). Check 69, 70, 74, 75, 89, 90, a stricter threshold, a missing check and a placeholder guide across manual and automated routes.
- [x] 6. (behavior) Establish the quality and host baseline (R1, R11, R12). Capture the unmodified 4.0 comparison inputs first. Replay the moved install and demo from a packed 4.1 candidate. Replace tests that permanently require a queued host with evidence-aware assertions.

### 4.2 Return to the book

- [x] 7. (behavior) Record explicit creative decisions during discussion and review (R4, R7). Replay approval, correction, supersession and a missing reason. Confirm old collaboration records still resolve.
- [x] 8. (behavior) Ship the short read-only Catch Up with its recommendation path (R3, R4). Test a new project, a long absence, a recently active draft, hand-edited files and a missing handoff. Compare all project state before and after.
- [x] 9. (behavior) Add focused and deep recaps (R4). Exercise every flag, passage citations, spoiler cutoffs and an unavailable linked book. Confirm no plan is presented as an event.

### 4.3 Story management

- [x] 10. (behavior) Add an explicit Director inspection, evidence index and recommendations (R3, R5). Catch the workshop discrepancy without writing a fix. Show a useful result on a runbook and skip unsupported fiction advice for poetry.
- [x] 11. (behavior) Add character, reader and timeline reasoning (R5). Test an inference, a private conversation, a later flashback and an intentional secret. Verify what each person could know at a specified scene.
- [x] 12. (behavior) Add revision impact and promise tracking (R5). Move a date, change an age and split a scene. Verify references, unresolved anchors, payoff windows, linked series and a deliberately abandoned subplot.
- [x] 13. (behavior) Add Off and Observer modes to supported events (R5, R12). Repeated saves, unchanged chapters and a read-only visit trigger zero extra worker calls and no recursion.

### 4.4 Editorial readings

- [x] 14. (behavior) Ship a unit Council with three role prompts, manifest, synthesis and route (R3, R6). Verify identical input IDs and separate first reads. A missing reviewer yields a partial report. A non-panel install offers a real alternative.
- [x] 15. (behavior) Extend Council to ranges and books (R6, R12). Run a 20-chapter fixture under a constrained context budget. Resume interruption and invalidate changed sections. Show coverage per editor and the final cross-book pass.
- [x] 16. (behavior) Add focus, debate, comparison and final review (R6, R7). Preserve a minority finding and missing scores. Confirm final mode cannot approve a manuscript and reports cannot count as ordinary editor coverage.

### 4.5 Learning and editing

- [x] 17. (behavior) Connect Council dispositions to Director and Catch Up (R7). Accept, decline, defer and protect a passage, then compare results after unrelated and relevant changes.
- [x] 18. (behavior) Introduce Learning and scoped preferences (R8). Compare author revisions, present supporting and contrary examples and test rejection, narrowing, disable, restoration and project isolation.
- [x] 19. (behavior) Add opt-in Assisted refresh (R8, R12). Check authorized events, stale revisions, interrupted writes and a return to Off. Verify all original prose and decisions survive.
- [x] 20. (behavior) Add developmental and audience-specific readings (R5, R7). Trace a structural weakness across chapters and test a first-time reader without access to the hidden reveal.
- [x] 21. (behavior) Add voice comparison and targeted rewriting (R7, R9). Protect a deliberate fragment, compare pre/post meaning and verify unselected bytes and a stale selection guard.

### 5.0 Integration

- [x] 22. (behavior) Ship named profiles, guide history, calibration identity and learned voice proposals (R8, R9). Switch registers and character speakers, restore an earlier guide and verify each isolated drafter received it first.
- [ ] 23. (behavior) Support target-language voice profiles (R9). Check two target languages with different sentence structures, reuse approved terms and have a qualified reader evaluate meaning and register.
- [x] 24. (refactor) Extract duplicated instructions and load specialist references on demand (R12). Compare installed contracts, required inputs and context estimates for the same tasks before and after.
- [x] 25. (behavior) Ship the conversational entry point and three presentation modes (R3, R10). Replay the intent table through direct commands, `do` and the alias on supported hosts. Confirm every mode retains approvals and errors.
- [x] 26. (behavior) Introduce the lighter fresh-install default (R1, R10). Verify first run, demo, import, settings, `do`, core writing, all three new skills and profile expansion. Leave an upgraded full install full.
- [ ] 27. (behavior) Validate the complete 5.0 experience (R1 through R12). Rehearse upgrade, interruption, return, Council, writer correction, a new draft, translation, export and rollback. Publish evidence with limitations before making new quality claims.

## Evaluation progress

**Slice 23.** Both literary profiles, glossary reuse, conflict handling, isolated translation and exact source preservation were exercised. The [evaluation record](../data/proof/voice-dna/EVALUATION.md) covers nine source pairs per language. Qualified English and French and English and Japanese readers still need to return the scorecards and resolve any disputed meaning or register.

**Slice 27.** The [upgrade rehearsal](../data/proof/first-run/README.md), [tool-disabled Council](../data/proof/runtime-parity/claude-code/COUNCIL.md), five-scene checkpoint and return, continuous 20-chapter short story, selective revisions and DOCX and EPUB checks have run. The [study helper](../test/helpers/reader-study.md) passed a synthetic rehearsal. Consent, writer comparisons, secondary checks and final host validation remain outstanding. The [host captures](../data/proof/runtime-parity/README.md) distinguish the verified Claude command path, the Codex permission recovery, OpenCode discovery and Next, and [T3 Code threads](../data/proof/runtime-parity/t3-code/TRANSCRIPT.md) using Codex, Claude Code and OpenCode. The [return retest](../data/proof/runtime-parity/t3-code/TRANSCRIPT.md#retest-after-the-corrections) passed on both hosts and covers both label formats in automated tests. Automatic worker isolation was unavailable in both T3 capability checks. The separately isolated Council remains the positive demonstration.

## Verification

### Test ownership and commands

Use the existing files below as starting points. Add new behavioral tests to the same Node test runner. A Markdown assertion can check the shape of instructions. A behavior claim also needs an executed fixture or an observed session.

| Area | Fast command against current tests | Add coverage as the feature lands |
| --- | --- | --- |
| Install and runtime | `node --test test/installer.test.js test/install.test.js test/runtime-parity.test.js test/package.test.js` | Relocation, profile selection, scoped recovery, missing prompt and packed assets |
| Routing | `node --test test/auto-invoke-engine.test.js test/adaptive-concierge.test.js test/command-surface-coherence.test.js test/agent-automation-status.test.js` | Gate order, trigger suppression, all host forms, direct versus recommended execution |
| Voice and first run | `node --test test/drafter-quality-aware.test.js test/proof-replay.test.js test/first-run-proof-surface.test.js test/phase2-autopilot.test.js test/cycle-autosave.test.js` | Thresholds, changed guides, blind samples and selective edit integrity |
| Project state | `node --test test/phase46-record-store.test.js test/phase48-progress-ledger.test.js test/history-version-contract.test.js test/surface-resolution-workflows.test.js` | `test/catch-up.test.js`, `test/director.test.js` and `test/editorial-memory.test.js` |
| Editorial and translation | `node --test test/collaboration-trust-surface.test.js test/phase7-translation-localization.test.js test/phase4-quality-publishing.test.js` | `test/council.test.js` and `test/voice-workflows.test.js` with isolation, refusal, incomplete and revision cases |

**Recommendation fixtures.** Extend `data/proof/replay/golden-workflows.json` and `test/proof-replay.test.js` beyond the three current workflows. Inject a fixed clock. For every row below assert primary command and argument, reason, ordered alternatives, exclusions, automation policy, invocation spelling and zero unrequested writes or spawns.

| Case | Expected behavior |
| --- | --- |
| No project, stale state, failed command, uncalibrated voice, pending proposal | Existing setup, repair or prerequisite wins. No unsolicited panel. |
| Six days away, seven days away, no known date, already briefed this session | Catch Up appears only at the right priority and never recommends itself. |
| Current contradiction blocks the planned scene, then is resolved | Director leads, then the draft route returns. A low-priority observation remains optional. |
| Director inspection, deep diagnosis, suggested refresh, explicitly approved refresh | Only the approved refresh writes the derived indexes and action log. No path modifies the draft. |
| Ordinary unreviewed draft, reviewed milestone, existing complete panel, changed revision | Editor review leads first, then Council at the milestone. Suppress a repeat. Offer comparison when valid. |
| Long absence plus active continuity issue plus book ready for review | Brief once, address the blocking evidence, then offer a panel. The writer may choose another valid action. |
| Translation verification pending, mandatory publication checks, stale export | Keep the appropriate verification or release route. Council cannot satisfy a gate. |
| Unsupported persona isolation, missing skill, older profile, no shell | Give a truthful fallback. Never recommend an uninstalled command or claim three independent reviews. |

**End-to-end demo.** Work on a disposable copy of [The Watchmaker's Daughter](../data/demo/.manuscript/WORK.md). After a simulated absence, Catch Up reports four drafted scenes, the planned reunion and pending Scene 2 edits. Director cites [Scene 2](../data/demo/.manuscript/drafts/body/2-the-workshop-DRAFT.md#L19) and [Scene 4](../data/demo/.manuscript/drafts/body/4-the-clock-DRAFT.md#L3) for the workshop question. Keep the door interpretation open for the writer. In an explicit Council run, test a disagreement over the repair sequence. Preserve a writer's choice to keep its detail. Return after a checkpoint and verify that the decision survives, the reunion is still planned and the next eligible draft is Scene 5.

### Evaluation for 5.0

1. Freeze a consented, held-out set before prompt tuning. Include distinct writer voices, fiction, memoir, technical and academic work, poetry and translation. Keep evaluation passages out of profiles and prompt examples. Include phrase lists, swapped guides, copied reference text and deliberate fragments as controls.
2. Compare unguided, 4.0 and candidate drafts from identical briefs and comparable host settings. Randomize labels and order. Have the writer judge resemblance and usefulness separately. Record ties and uncertainty. Reviewers check meaning, factual integrity, character continuity and preservation of deliberate roughness.
3. Run a continuous 20-chapter exercise. Sample early, middle and late chapters for voice drift, recurring knowledge errors, lost setups and repetitive language. Repeat the affected cases after a selective revision and in translation.
4. For writer-approved pairs, measure retained prose as unchanged aligned draft words divided by original draft words. Report insertions, cuts, corrected meaning, edit time and writer satisfaction alongside it. Flag reordered passages and collaborative edits. Exclude unattributed edits. Never train toward a raw retention target.
5. Before evaluation, register sample size, comparison rubric and exclusions. A better-voice claim needs more blinded wins than losses against 4.0, no new unresolved critical meaning or continuity errors and no hidden declines by work family. Report counts and uncertainty. If evidence is weak, retain the prior default and describe the experiment without a superiority claim.

### Release and rollback checklist

- Package every new agent explicitly in `package.json`. Verify `collectAgentEntries`, shared assets, generated metadata, prompt fallback and cleanup on both project and global installs. Update command counts, tests, help, command reference, README, shipped assets, runtime matrix, starter sets, examples and release notes only as each feature lands.
- Run `npm test` for the full development suite and `npm run policy:check` for written surfaces. At release use `npm run release:check` once per candidate on the Node 20 and 24 lanes. It includes tests, policy, reproducible packs and dry-run packaging. Keep the release checklist's separate checks where required.
- In a temporary consumer, run `node bin/install.js status --project . --apply-safe`, `node bin/install.js sync --check`, `node bin/install.js smoke --json`, `node bin/install.js agents --json` and `node bin/install.js routes --json` from a candidate package with isolated home and project paths. Confirm all 11 registered targets retain their documented support level. Record guided-only limitations.
- Capture real Claude Code and Codex transcripts and one standard command host where available. Include versions, scope, selected profile, intended and observed commands, isolation evidence, coverage, fallback behavior and a redacted result. Do not promote a queued host on installer evidence. Keep unsupported cases visible.
- Use high-risk review for persistence, concurrency, privacy and destructive operations. Test interrupted runs, duplicate events, track switches, hostile text, writer edits during review and restoration from backup. Keep approval prompts and the release maintainer's publishing process intact.
- Rehearse on copies of a legacy manuscript, a tracked collaboration project, a series and a translated work. Take a recoverable checkpoint before any approved migration. Preserve old fields and readable Markdown. If a release fails, turn optional modes off, restore the previous owned install and guide snapshot, keep new evidence separately and verify original drafts and history by digest. Never roll back by discarding writer edits.

## Open questions

The candidate uses a seven-day return interval, a minimum pause at 75 and a 36-command fresh core. Test these defaults and presentation modes with writers. The release maintainer decides which host and quality claims the collected evidence supports.
