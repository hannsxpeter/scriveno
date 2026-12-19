# Proof Artifacts

Read the samples to see how a draft changes. The recorded walkthroughs show what the team tried and which steps still need a person to check the result.

## Start Here

- [Try the demo](quick-proof.md) or [read the recorded first session](../data/proof/first-run/README.md).
- [Follow the watchmaker story](../data/proof/watchmaker-flow/README.md) from the first idea to an editorial review.
- [Compare two versions of a scene](../data/proof/voice-dna/README.md) written from the same brief with different guidance.
- [Trace a creative choice](creative-context.md) through discussion, planning, drafting and review.
- [Versatility Paths](versatility-paths.md) covers technical, sacred, visual, translation and publishing examples.
- [Proof Badges](proof-badges.md) explains what the checks behind each claim establish.

## Showcase Proof Bundles

These bundles make the range inspectable without making every path compete with the first-run proof.

| Bundle | What it proves | Canonical artifact |
|--------|----------------|--------------------|
| Technical Flow | Reader-state movement, procedures, validation, rollback, and source boundaries for runbooks | [data/proof/technical-flow/README.md](../data/proof/technical-flow/README.md) |
| Sacred Commentary Flow | Tradition-native surfaces, source care, sacred register, and doctrinal review before publishing | [data/proof/sacred-flow/README.md](../data/proof/sacred-flow/README.md) |
| Visual Flow | Comic-native page rhythm, panel layout, art handoff, and visual review before asset production | [data/proof/visual-flow/README.md](../data/proof/visual-flow/README.md) |
| Translation And Publishing Flow | Glossary, memory, back-translation, front/back matter, prepublish review, and package gating | [data/proof/translation-publishing-flow/README.md](../data/proof/translation-publishing-flow/README.md) |

Each bundle includes a state snapshot, representative plan, representative draft or output artifact, and a next-command continuation. They are proof of workflow shape and evidence discipline, not a claim that every possible project in that domain has been exhaustively verified.

## Replay-Tested Proofs

Scriveno now has a small replay layer for the claims that should be more than inspectable prose:

- [data/proof/replay/golden-workflows.json](../data/proof/replay/golden-workflows.json) replays flagship novel, technical runbook, and publishing-package states into expected route decisions.
- [data/proof/voice-dna/eval-fixtures.json](../data/proof/voice-dna/eval-fixtures.json) checks the watchmaker guided and unguided samples against durable Voice DNA markers.
- [test/proof-replay.test.js](https://github.com/hannsxpeter/scriveno/blob/main/test/proof-replay.test.js) runs those replay checks through the shared auto-invoke engine and Voice DNA evaluator.

## Watchmaker Sample Flow

**What it proves:** Scriveno ships one credible writing workflow from setup context through drafted outcome, review evidence, and next-step continuity.

**Canonical artifact:** [data/proof/watchmaker-flow/README.md](../data/proof/watchmaker-flow/README.md)

**Underlying shipped files:**

- [data/demo/.manuscript/WORK.md](../data/demo/.manuscript/WORK.md)
- [data/demo/.manuscript/OUTLINE.md](../data/demo/.manuscript/OUTLINE.md)
- [data/demo/.manuscript/STATE.md](../data/demo/.manuscript/STATE.md)
- [data/demo/.manuscript/STYLE-GUIDE.md](../data/demo/.manuscript/STYLE-GUIDE.md)
- [data/demo/.manuscript/drafts/body/1-the-letter-DRAFT.md](../data/demo/.manuscript/drafts/body/1-the-letter-DRAFT.md)
- [data/demo/.manuscript/drafts/body/2-the-workshop-DRAFT.md](../data/demo/.manuscript/drafts/body/2-the-workshop-DRAFT.md)
- [data/demo/.manuscript/drafts/body/3-the-pier-DRAFT.md](../data/demo/.manuscript/drafts/body/3-the-pier-DRAFT.md)
- [data/demo/.manuscript/drafts/body/4-the-clock-DRAFT.md](../data/demo/.manuscript/drafts/body/4-the-clock-DRAFT.md)
- [data/demo/.manuscript/reviews/2-the-workshop-REVIEW.md](../data/demo/.manuscript/reviews/2-the-workshop-REVIEW.md)
- [data/demo/.manuscript/plans/5-the-reunion-PLAN.md](../data/demo/.manuscript/plans/5-the-reunion-PLAN.md)

Start with the proof bundle if you want the curated version. Follow the underlying files if you want to inspect the raw sample directly.

## First-Run Proof

**What it proves:** Scriveno has an executable first-run guide and committed transcript artifacts for the first proof path.

**Canonical artifact:** [data/proof/first-run/README.md](../data/proof/first-run/README.md)

**Related parity artifact:** [data/proof/runtime-parity/README.md](../data/proof/runtime-parity/README.md)

## Voice DNA

**What it proves:** Scriveno's style-guide layer changes draft behavior in visible ways when the same brief is written unguided versus guided.

**Canonical artifact:** [data/proof/voice-dna/README.md](../data/proof/voice-dna/README.md)

**Artifact bundle:**

- [data/proof/voice-dna/STYLE-GUIDE-EXCERPT.md](../data/proof/voice-dna/STYLE-GUIDE-EXCERPT.md)
- [data/proof/voice-dna/UNGUIDED-SAMPLE.md](../data/proof/voice-dna/UNGUIDED-SAMPLE.md)
- [data/proof/voice-dna/GUIDED-SAMPLE.md](../data/proof/voice-dna/GUIDED-SAMPLE.md)

Read the bundle in order if you want to inspect sentence rhythm, metaphor selection, dialogue restraint, and physical grounding at the same time.

## Creative Context

**What it proves:** Scriveno can preserve craft choices, character behavior, and subject movement across the core writing loop without adding labels to manuscript prose.

**Canonical artifact:** [data/proof/creative-context/README.md](../data/proof/creative-context/README.md)

## Related Trust Docs

- [Proof Badges](proof-badges.md) -- evidence levels for major product claims
- [Shipped Assets](shipped-assets.md) -- canonical inventory of the trust-critical files Scriveno actually bundles
- [Quick Proof](quick-proof.md) -- copy the demo, draft a scene, review it and save a checkpoint
- [Starter Sets](starter-sets.md) -- small command sets by writing goal
- [Versatility Paths](versatility-paths.md) -- curated showcase paths for the product's range
- [Authenticity And AI Detectors](authenticity-and-detectors.md) -- external detector scores, process evidence, and authenticity diagnostic boundaries
- [data/proof/first-run/README.md](../data/proof/first-run/README.md) -- committed first-run transcript artifact
- [data/proof/runtime-parity/README.md](../data/proof/runtime-parity/README.md) -- runtime surface evidence and host-parity boundary
- [data/proof/runtime-parity/HOST-CAPTURE-PROTOCOL.md](../data/proof/runtime-parity/HOST-CAPTURE-PROTOCOL.md) -- repeatable protocol for capturing real host-runtime parity evidence
- [Runtime Support](runtime-support.md) -- canonical runtime matrix and installer-baseline framing
- [Auto-Invoke Policy](auto-invoke-policy.md) -- proactive status, safe apply, local-helper, and agent-spawn boundaries
- [Route Graph Audit](route-graph.md) -- generated route graph, automation lanes, and priority fixtures
- [Release Notes](release-notes.md) -- summary of what changed in the latest package release
