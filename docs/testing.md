# Testing

Run these commands from the checkout. The scripts in `package.json` define the checks.

## Run the suite

| Change | Command |
| --- | --- |
| Commands or routing during development | `node --test test/commands.test.js test/constraints.test.js test/auto-invoke-engine.test.js` |
| Guides, README or package links | `node --test test/writer-docs.test.js test/package.test.js` |
| Documentation or prompts | `npm run policy:check` |
| Full verification | `npm test` and `npm run policy:check` |
| Release candidate | `npm run release:check` |

The release check includes full verification, compares two offline package builds and lists the files that would ship. The `prepublishOnly` hook runs it again during publication. Follow the [release checklist](release-checklist.md) for signing and publication.

Use Node 24 for development. On Node 20, the test runner needs [20.10 or later for `--test-concurrency`](https://nodejs.org/docs/latest-v20.x/api/cli.html#--test-concurrency). The installer still supports Node 20.0 and later.

The suite runs up to three test files at once. This limits disk contention when several tests install full profiles into temporary projects. Each installer keeps its existing timeout.

## What is covered

Tests exercise installer writes and deterministic CLI behavior, replay saved project states, and check command prompt contracts. For recorded execution inside individual hosts, see [Runtime Support](runtime-support.md#host-capture-queue).

## High-signal test categories

### Package and release safety

Use these when changing package metadata, release docs, or shipped-file expectations:

- `test/package.test.js`
- `test/provenance-consumer.test.js`
- `node scripts/check-pack-reproducibility.js`
- `npm run release:check`

These catch drift around Node baseline, packed files, and release-facing package claims.

### Constraints and command inventory

Use these when changing command registration, work-type counts, or adaptive terminology:

- `test/constraints.test.js`
- `test/commands.test.js`

### Installer and runtime support

Use these when touching `bin/install.js`, runtime docs, or installer target messaging:

- `test/install.test.js` checks scoped repair, backups and repeat installs.
- `test/installer.test.js` covers installer output.
- `test/worker-isolation.test.js` checks preflight instructions, role names and launch settings. Only a [live host check](subagent-spawning-protocol.md#worker-isolation-preflight) can establish isolation.
- `test/phase14-runtime-credibility.test.js`
- `test/phase16-trust-regression.test.js`

### Documentation and trust surfaces

Use these when changing README, docs, shipped-assets claims, or milestone trust wording:

- `test/writer-docs.test.js` checks local links, section titles and command examples in the checkout.
- `test/package.test.js` checks linked files and directories against the npm package listing.
- `test/phase13-launch-surface-integrity.test.js`
- `test/phase15-proof-artifacts-positioning.test.js`
- `test/first-run-proof-surface.test.js`
- `test/phase19-verification-trust-surface-updates.test.js`
- `test/repository-policy.test.js`
- `npm run policy:check`

### Feature-family regression tests

Use these when changing milestone-specific capabilities:

- `test/phase5-export-publishing.test.js`
- `test/phase6-illustration.test.js`
- `test/phase7-translation-localization.test.js`
- `test/phase8-collaboration-platform-sacred.test.js`
- `test/phase18-technical-writing-domain-modeling.test.js`

### Routing, editorial checks and saves

- `test/recommendation-routing.test.js` covers Catch Up, Director and Council recommendations.
- `test/workflow-decisions.test.js` covers authorized checkpoints and pauses.
- `test/council.test.js` checks the isolation evidence required by Council and the saved reports.
- `test/save-checkpoint.test.js` and `test/history-version-contract.test.js` cover save verification and version history.
- `test/t3-provider.test.js`, `test/t3-wait.test.js` and `test/opencode-runtime.test.js` cover provider routing, wait receipts and OpenCode installs.

### Workflow smoke matrix

Use these when changing context surfaces, work-type adaptation, `/scr:new-work`, `/scr:health --repair`, `/scr:save`, or `/scr:scan`:

| Scenario | Representative work type | Expected surface behavior | Primary tests |
|----------|--------------------------|---------------------------|---------------|
| Prose narrative | `novel` | Scaffold BRIEF, CHARACTERS, WORLD, PLOT-GRAPH, THEMES, PEOPLES, and PLACES; regenerate RELATIONSHIPS, CONFLICTS, PEOPLE-DYNAMICS, and GEOGRAPHY later; create neutral RESEARCH only by command | `test/surface-resolution-workflows.test.js`, `test/craft-surface-applicability.test.js`, `test/craft-world-layers.test.js` |
| Sacred commentary | `commentary` | Use FRAMEWORK, FIGURES, COSMOLOGY, THEOLOGICAL-ARC, DOCTRINES, PEOPLES, and PLACES; regenerate LINEAGES and sacred-aware derived maps | `test/surface-resolution-workflows.test.js`, `test/phase8-collaboration-platform-sacred.test.js`, `test/craft-world-layers.test.js` |
| Technical documentation | `runbook` | Use DOC-BRIEF, AUDIENCE, SYSTEM, PROCEDURES, REFERENCES, and PLACES; skip PEOPLES; regenerate DEPENDENCIES and GEOGRAPHY when enough source entries exist | `test/surface-resolution-workflows.test.js`, `test/phase18-technical-writing-domain-modeling.test.js`, `test/craft-world-layers.test.js` |
| Academic argument | `research_paper` | Use PROPOSAL, CONCEPTS, CONTEXT, ARGUMENT-MAP, QUESTIONS, and PLACES; skip RELATIONSHIPS and PEOPLES; keep RESEARCH as a neutral advisory surface | `test/surface-resolution-workflows.test.js`, `test/phase35-academic-latex-wrappers.test.js`, `test/craft-world-layers.test.js` |
| Short lyric work | `single_poem` | Scaffold BRIEF and THEMES only; skip cast, relationship, world, plot, and peoples surfaces | `test/surface-resolution-workflows.test.js`, `test/craft-surface-applicability.test.js` |
| Speech or song | `speech` | Scaffold BRIEF and THEMES only; skip narrative and collective-world surfaces | `test/surface-resolution-workflows.test.js`, `test/craft-surface-applicability.test.js` |

The shared resolver lives in `test/helpers/surface-resolution.js`. Use it instead of reimplementing the `surface_applicability` merge algorithm in individual tests.

## When to add tests

Add or extend tests when a change affects:

- visible command counts or work-type counts
- docs that make trust-sensitive claims
- installer targets or setup instructions
- package contents
- adaptation logic in `data/CONSTRAINTS.json`
- new milestone surfaces that should stay locked after shipping

If a user-facing claim can silently drift, it probably deserves a test.

## Additional checks

When changing proactive routing, runtime install paths, or agent surfaces, also run:

```bash
scriveno status --project . --apply-safe
scriveno sync --check
scriveno smoke --json
scriveno agents --json
scriveno routes --json
```

Run these against the project and installation under test. Replace `scriveno` with `node /absolute/path/to/scriveno/bin/install.js` when testing a checkout.

When changing proof claims, Voice DNA samples, or first-run routing, also run:

```bash
node --test test/proof-replay.test.js
```

That test replays the flagship novel, technical runbook, and publishing-package fixtures from `data/proof/replay/golden-workflows.json`, checks the Voice DNA paired samples through `lib/voice-dna-eval.js`, and verifies the host-capture queue stays honest.

## Related docs

- [Configuration](configuration.md)
- [Contributing](contributing.md)
- [Authenticity And AI Detectors](authenticity-and-detectors.md)
- [Quick Proof](quick-proof.md)
- [Proof Badges](proof-badges.md)
- [Versatility Paths](versatility-paths.md)
- [Release Checklist](release-checklist.md)
- [Release Notes](release-notes.md)
