# Proof Badges

Scriveno uses proof badges for claims, not feature badges. A feature can exist while its evidence level is still modest. This page defines the badge vocabulary and points at the live data in [data/proof/evidence-levels.json](../data/proof/evidence-levels.json).

## Evidence Levels

| Level | Meaning |
|-------|---------|
| shipped | The files or commands are included in the package. |
| install-tested | Automated tests verify installer output or CLI behavior. |
| artifact-proven | Committed proof artifacts can be inspected in `data/proof/`. |
| replay-tested | Automated tests replay saved project states or proof fixtures. |
| host-capture-ready | A capture protocol and target are defined, but no host transcript is committed. |
| host-partial | A real host ran part of a scenario. The transcript identifies the unverified steps. |
| host-captured | A transcript or screenshot from the real host runtime is committed. |
| external-tool-dependent | The workflow requires user-installed external tools. |

## Current Claim Matrix

| Claim | Evidence level | Evidence |
|-------|----------------|----------|
| Core first-run path | artifact-proven | `data/proof/first-run/README.md`, `docs/quick-proof.md` |
| Voice DNA changes draft behavior | replay-tested | `data/proof/voice-dna/eval-fixtures.json`, `lib/voice-dna-eval.js` |
| Route decisions for key workflows | replay-tested | `data/proof/replay/golden-workflows.json`, `test/proof-replay.test.js` |
| Runtime install surfaces | install-tested | installer tests and `docs/runtime-support.md` |
| Claude Code command dispatch and checkpoint recovery | host-captured | [Transcript](../data/proof/runtime-parity/claude-code/TRANSCRIPT.md) |
| Codex saves, OpenCode discovery and T3 Code with Codex, Claude Code and OpenCode | host-partial | `data/proof/runtime-parity/HOST-CAPTURE-PROTOCOL.md`, `capture-status.json` |
| Publishing export packages | external-tool-dependent | export templates plus user-installed Pandoc, Typst, and platform tools |

## Rule

A partial session supports only the observed steps. Native dispatch and completion require evidence from the full host protocol.
