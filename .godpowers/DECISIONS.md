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
