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
- The [host captures](../data/proof/runtime-parity/README.md) cover partial Claude Code, Codex and OpenCode exercises. The Codex demo included a separate test of three separate readings on the same model. An enforced read boundary was unverified. The [upgrade rehearsal](../data/proof/first-run/README.md) restored 4.0 without changing any demo manuscript files.

## Next
- Before a public release, collect qualified language judgments and blind writer comparisons under the [registered protocol](../data/proof/voice-dna/EVALUATION.md). Complete the sustained 20-chapter exercise and capture native dispatch, review and save on supported hosts. Keep the current evidence limits in the release notes.

## Risks
- [x] medium: Portable command references, scoped smoke checks and moved installations are covered by installer tests.
- [x] medium: The recommendation, checkpoint and voice helpers have shared behavior checks for guided, supervised and full-auto workflows.
- [ ] medium: Human voice quality, multilingual meaning and complete native dispatch remain unverified. See slices 23 and 27.
- [ ] medium: MEDIUM-001 in [the archived audit](archive/v6/harden/FINDINGS.mdx) remains open. CI still uses mutable action tags and implicit permissions.
- [ ] medium: MEDIUM-002 remains open. The local release workflow lacks a verified binding between source identity and package bytes.
- [ ] medium: MEDIUM-003 remains open. A crash during an in-place provenance batch may leave partially replaced files. Keep this separate from manuscript editing and track it with the provenance maintainer.
