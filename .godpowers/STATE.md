---
godpowers: 7
project: scriveno
stage: review
verify: npm test
updated: 2026-12-19
---
# scriveno

## Goal
Deliver Scriveno 4.1 through 5.0 so writers can return to a manuscript, track its story, review it with three editors and preserve their own voice. Recommend the next useful action while keeping creative decisions with the writer.

## Now
- The published 5.0.2 package supplied the worker prompts for a two-scene test. A trusted host verified 39 native assignments and four further translation reviews under the [Claude Code 2.1.353 profile](../docs/subagent-spawning-protocol.md#native-agents-file-profile). Each assignment used a fresh parent without fallback. Version 5.0.2 predates the updated preflight.
- Catch Up, Story Director and Editorial Council are available in the 36-command core and 130-command full catalog.
- Suggestions remain read-only. [Autopilot and Cycle](../docs/workflow-decisions.md) use explicit opt-in checkpoints and keep mandatory stops. Approved choices, voice calibration and review coverage are separate.
- The [host captures](../data/proof/runtime-parity/README.md) now include a verified local Claude save after a refusal, a separate isolated Council, a typed Codex save with scoped Git access, native OpenCode discovery and Next, and [T3 Code](../data/proof/runtime-parity/t3-code/TRANSCRIPT.md) with Codex, Claude Code and OpenCode. The [evaluation](../data/proof/voice-dna/EVALUATION.md) includes a 20-chapter exercise, two targeted edits and 18 translated passages. Blind human observations are still zero.
- The [T3 retest](../data/proof/runtime-parity/t3-code/TRANSCRIPT.md#retest-after-the-corrections) verified the Claude Code and OpenCode pickers, both live returns, a conditional impact check, a named OpenCode save and resuming a local wait. All twelve state and view combinations have regression coverage.

## Next
- Collect French and Japanese scorecards and consented materials for the [blind study](../test/helpers/reader-study.md). Keep voice and translation quality claims within the available evidence. Use a verified separate session for Council only when the request permits fallback. If a native-only request cannot qualify, withhold the brief and report `unverified`.

## Risks
- [x] medium: Portable command references, scoped smoke checks and moved installations are covered by installer tests.
- [x] medium: The recommendation, checkpoint and voice helpers have shared behavior checks for guided, supervised and full-auto workflows.
- [ ] medium: Human readers have yet to assess voice and multilingual meaning. The native test required an external host. Automatic in-project dispatch remains ineligible. See slices 23 and 27.
- [x] medium: MEDIUM-001 in [the archived audit](archive/v6/harden/FINDINGS.mdx) is covered by pinned CI actions, read-only permissions and a regression test.
- [x] medium: MEDIUM-002 has a signed source and package verification workflow. The tests use disposable keys. The maintainer signs the actual release.
- [x] medium: MEDIUM-003 has durable transaction markers, interruption tests and manual recovery instructions. Recovery refuses to overwrite subsequent writer edits. A multi-file batch can still be partially applied when interrupted.
