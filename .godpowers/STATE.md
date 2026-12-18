---
godpowers: 7
project: scriveno
stage: build
verify: npm test
updated: 2026-12-18
---
# scriveno

## Goal
Deliver Scriveno 4.1 through 5.0 so writers can return to a manuscript, track its story, review it with three editors and preserve their own voice. Recommend the next useful action while keeping creative decisions with the writer.

## Now
- The [implementation plan](PLAN.md) starts from 4.0.0 at `b375700`. Planning is complete. All 27 implementation slices remain open.
- The existing command registry, shared status engine and manual fallback will serve Catch Up, Story Director and Editorial Council. No new commands have shipped.
- Record the full checks separately with Godpowers. Set `NODE_OPTIONS=--test-reporter=tap` on the verification runner to keep test symbols out of tracked evidence, then verify `npm test` and `npm run policy:check` for the same candidate.

## Next
- Start 4.1 slice 1 with a failing relocation test in `test/installer.test.js`. Resolve installed Codex command references relative to their skill files in `bin/install.js`. Exercise temporary global and project installs without changing a writer's installed skills.

## Risks
- [ ] medium: Codex skills can keep stale absolute paths and smoke can misreport profile health. Verify identities and moved installs in 4.1.
- [ ] medium: Recommendation and voice rules differ between command text and runtime decisions. Align direct, suggested and automated routes in 4.1.
- [ ] medium: Real host isolation and voice quality remain unproven beyond existing fixtures. Keep coverage and limitations visible through 5.0.
- [ ] medium: MEDIUM-001 in [the archived audit](archive/v6/harden/FINDINGS.mdx) remains open. CI still uses mutable action tags and implicit permissions.
- [ ] medium: MEDIUM-002 remains open. The local release workflow lacks a verified binding between source identity and package bytes.
- [ ] medium: MEDIUM-003 remains open. A crash during an in-place provenance batch may leave partially replaced files. Keep this separate from manuscript editing and track it with the provenance maintainer.
