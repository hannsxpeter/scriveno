---
godpowers: 7
project: scriveno
stage: review
verify: npm test
updated: 2026-12-18
---
# scriveno

## Goal
Deliver Scriveno 4.1 through 5.0 so writers can return to a manuscript, track its story, review it with three editors and preserve their own voice. Recommend the next useful action while keeping creative decisions with the writer.

## Now
- The [plan](PLAN.md) covers 4.1 through 5.0 in an unpublished 5.0.0 candidate. Catch Up, Story Director and Editorial Council are available in the 36-command core and 130-command full catalog.
- Suggestions remain read-only. [Autopilot and Cycle](../docs/workflow-decisions.md) use explicit opt-in checkpoints and keep mandatory stops. Approved choices, voice calibration and review coverage are separate.
- The [host captures](../data/proof/runtime-parity/README.md) now include a verified local Claude save after a refusal, a separate isolated Council, a typed Codex save with scoped Git access, native OpenCode discovery and Next, and [T3 Code](../data/proof/runtime-parity/t3-code/TRANSCRIPT.md) with Codex, Claude Code and OpenCode. The [evaluation](../data/proof/voice-dna/EVALUATION.md) includes a 20-chapter exercise, two targeted edits and 18 translated passages. Blind human observations are still zero.

## Next
- Correct the [Catch Up return issue](../data/proof/runtime-parity/t3-code/TRANSCRIPT.md#reproducing-the-return-issue). Test both state label formats, preserve open review evidence when attention lists are empty and repeat the live return check.
- Collect both bilingual scorecards and consented materials for the [blind study](../test/helpers/reader-study.md). T3 picker behavior and automatic worker isolation remain unverified. Keep the 5.0 candidate unpublished while release evidence remains incomplete.

## Risks
- [x] medium: Portable command references, scoped smoke checks and moved installations are covered by installer tests.
- [x] medium: The recommendation, checkpoint and voice helpers have shared behavior checks for guided, supervised and full-auto workflows.
- [ ] medium: Human voice quality, multilingual meaning and complete native dispatch remain unverified. See slices 23 and 27.
- [ ] medium: MEDIUM-001 in [the archived audit](archive/v6/harden/FINDINGS.mdx) remains open. CI still uses mutable action tags and implicit permissions.
- [ ] medium: MEDIUM-002 remains open. The local release workflow lacks a verified binding between source identity and package bytes.
- [ ] medium: MEDIUM-003 remains open. A crash during an in-place provenance batch may leave partially replaced files. Keep this separate from manuscript editing and track it with the provenance maintainer.
