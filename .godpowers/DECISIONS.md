# Decisions

Append-only. Newest last. To change a decision, add an entry that supersedes it.

## 2026-09-26: Move to the Godpowers 7 layout
Context: Godpowers 7 keeps one state file, a plan, this decision log, and an evidence ledger.
Decision: Archived the 6.x files under `.godpowers/archive/v6/`.
Why: Less state to keep in sync; gates are enforced by code instead of instructions.

## 2026-12-18: Use one recommendation system for the three new skills
Context: Commands already offer next steps and a shared engine ranks evidence from the active project.
Decision: Add Catch Up, Story Director and Editorial Council to that registry, policy, fallback and installed help as each ships. A recommendation never starts the suggested task.
Why: Writers can find an appropriate action without knowing its name or accidentally running an expensive review.

## 2026-12-18: Keep editorial readings in the writer's current host and model
Context: The writer wants three editorial temperaments and a single model.
Decision: Give the strict Critic, lenient Advocate and moderate Editor separate first readings of one snapshot. Disclose coverage and isolation limits. Preserve dissent and leave revision decisions with the writer.
Why: Independent prompts can reveal competing interpretations while avoiding an external provider dependency. The reviewers may still share model biases.

## 2026-12-18: Keep project evidence local and preserve existing manuscript ownership
Context: Scriveno already distinguishes written events, planned work, session state and voice guidance.
Decision: Catch Up reads without side effects. Director runs at selected workflow events, ranks evidence and records only authorized updates. Learning and voice changes require writer approval. Keep existing files readable and new records optional.
Why: A writer can resume safely, reverse a choice and understand which passage or decision led to a recommendation.

## 2026-12-18: Separate opt-in checkpoints from recommendations

The writer requested that automation understand all three new skills. Run a recap on authorized resume, inspect changed evidence before planning and invite isolated readings at explicitly chosen unit or book milestones. Keep all three off on upgrade. Use the same eligibility, voice and editorial evidence in interactive and automatic paths. The outer workflow handles each authorized event once, including resume after a pause. A read-only recommendation has no execution authority.

## 2026-12-18: Evaluate one 5.0 candidate

Integrate the successive 4.1 through 4.5 changes into the 5.0 candidate on this branch. Keep the package unpublished and preserve 4.0 as the comparison. Leave human judgments and native host coverage unclaimed until witnessed.

## 2026-12-18: Host selection and checkpoint permissions

Resolve T3 Code to its selected provider and store one installation per concrete runtime. Keep host syntax at the display boundary and command IDs stable for automation. Preserve the old OpenCode project directory when installing into the native location. Codex Save checks permission before preparation and leaves approval decisions with the host and writer. See [host evidence](../data/proof/runtime-parity/README.md).

## 2026-12-18: Release 5.0.0 with reader evaluation deferred

On 2026-12-18 the maintainer authorized publication before the blind writer comparison and bilingual assessments. Keep the existing voice defaults and the open evaluation items. The [release checklist](../docs/release-checklist.md) still requires signed source, package verification and npm two-factor authentication.
