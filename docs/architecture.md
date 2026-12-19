# Scriveno Architecture

How Scriveno works under the hood -- for developers who want to understand the system before extending it.

## Overview

Scriveno is a markdown-first skill system with a small Node.js support layer. AI coding agents (Claude Code, Cursor, Gemini CLI, and others) read markdown command files and follow their instructions using their built-in tools (Read, Write, Bash). Node.js handles installation, packaging, runtime synchronization, the shared read-only status engine, and the executable provenance audit and cleaning helpers.

The entire system is a collection of files:

- **Command files** tell the agent what to do when a writer invokes `/scr:draft` or `/scr:new-work`
- **Agent files** provide specialized instructions for tasks like drafting and voice-checking
- **CONSTRAINTS.json** is the central registry that controls which commands are available for which work types
- **Templates** provide starting content for new projects

The command layer uses Markdown directly. Install the edited files from the source checkout to exercise them through a host command. Hosts can cache command text, so reload the host if it still uses the previous version.

## Skill System Design

The skill system works like this:

1. The writer types a slash command (e.g., `/scr:draft 3`)
2. The AI agent reads the installed draft command or the source file at `commands/scr/draft.md`
3. The command file contains step-by-step instructions in plain markdown
4. The agent follows those instructions, using its tools to read files, write drafts, and run checks

Each command file has YAML frontmatter (metadata) and a markdown body (instructions):

```yaml
---
description: Draft the planned unit. Invokes the drafter agent in fresh context.
argument-hint: "[unit number, optional]"
---

# Draft {unit}

You are orchestrating the drafter agent to produce the actual prose...

## What to do

1. Find all plan files for the unit...
2. For each atomic unit, invoke the drafter agent in fresh context...
3. Save drafted output...
```

The agent reads this file and executes it. No SDK, no API calls, no imports. The markdown IS the program.

### Why markdown?

- **Portability.** Any AI agent that can read files can run Scriveno
- **Direct editing.** Contributors can edit and inspect the Markdown source directly
- **Inspectable.** The writer can read any command file to understand exactly what Scriveno will do
- **No dependencies.** No node_modules, no pip install, no version conflicts

## CONSTRAINTS.json Schema

`data/CONSTRAINTS.json` is the central registry. Commands and CLI helpers use it for availability, adaptive behavior, and restrictions. The excerpts below show the work-type and command entries.

### work_type_groups

Groups related work types together. Commands use these groups for availability:

```json
"work_type_groups": {
  "prose": {
    "label": "Prose",
    "members": ["novel", "novella", "short_story", "flash_fiction",
                "memoir", "creative_nonfiction", "biography", "essay",
                "essay_collection"]
  },
  "sacred": {
    "label": "Sacred & Historical",
    "members": ["scripture_biblical", "scripture_quranic", "commentary",
                "devotional", "liturgical", "historical_chronicle", ...]
  }
}
```

The 50 work types span 9 groups. The groups are prose, script, academic, technical, visual, poetry, interactive, speech_song, and sacred.

### work_types

Individual work type definitions. Each entry specifies its structural hierarchy and which hierarchy level commands operate on:

```json
"novel": {
  "label": "Novel",
  "group": "prose",
  "hierarchy": { "top": "part", "mid": "chapter", "atomic": "scene" },
  "command_unit": "chapter"
}
```

- **`hierarchy`** -- Three structural levels. The `top` is the largest division (part, act, testament), `mid` is the middle (chapter, scene, section), and `atomic` is the smallest unit that gets drafted individually (scene, beat, verse).
- **`command_unit`** -- Determines how commands adapt their terminology. A novel's `/scr:draft` talks about drafting a chapter. A screenplay's `/scr:draft` talks about drafting an act.

Sacred work types can also specify defaults:

```json
"scripture_quranic": {
  "label": "Scripture (Quranic)",
  "group": "sacred",
  "hierarchy": { "top": null, "mid": "surah", "atomic": "ayah" },
  "command_unit": "surah",
  "config_defaults": {
    "verse_numbering_system": "quranic_hafs",
    "calendar_system": "hijri"
  }
}
```

### commands

The command registry. Each entry maps a command name to its category, availability, and behavior:

```json
"draft": {
  "category": "core",
  "available": ["all"],
  "renames_by_unit": true,
  "description": "Draft the planned unit"
},
"editor-review": {
  "category": "core",
  "available": ["all"],
  "adapted": {
    "academic": { "rename": "peer-review" },
    "technical": { "rename": "technical-review" },
    "sacred": { "rename": "scholarly-review" }
  },
  "description": "Manual review of drafted unit and editor-writer collaboration workflow"
}
```

- **`available`** -- `["all"]` means universal. Otherwise, list specific group names like `["prose", "script"]`.
- **`renames_by_unit`** -- Legacy schema flag indicating that the command's terminology adapts based on the project's `command_unit`. The runnable command id remains the canonical base command.
- **`adapted`** -- Per-group overrides. Review displays as `peer-review` for academic works, `technical-review` for technical docs, and `scholarly-review` for sacred works. The canonical ID is `/scr:editor-review`.

## File Structure

```
scriveno/
  commands/
    scr/                   Command contracts, including sacred subcommands
      draft.md             Core workflow: draft a unit
      new-work.md          Core workflow: start a new project
      autopilot.md         Autonomous pipeline orchestrator
      help.md              Navigation: show available commands
      ...
      sacred/              8 sacred-exclusive subcommands
        concordance.md
        cross-reference.md
        ...
  agents/
    drafter.md             Drafts one atomic unit in the writer's voice
    voice-checker.md       Compares drafts against STYLE-GUIDE.md
    continuity-checker.md  Catches contradictions and timeline errors
    plan-checker.md        Validates unit plans before drafting
    researcher.md          Gathers research material
    translator.md          Translates content with voice preservation
    story-director.md      Checks story evidence and revision impact
    editorial-*.md        Three independent Council reader roles
  data/
    CONSTRAINTS.json       Central constraint registry (the source of truth)
    demo/                  Pre-baked demo project (watchmaker story)
    export-templates/      Output format templates
      scriveno-book.typst     Book interior PDF
      scriveno-epub.css       EPUB styling
      scriveno-academic.latex Academic paper formatting
    proof/                 Committed proof bundles (voice-dna, runtime-parity)
  templates/               Per-project starting content (repo root, sibling of data/)
    config.json            Per-project configuration template
    WORK.md                Work overview template
    OUTLINE.md             Structural outline template
    RECORD.md              Established content store template
    CHARACTERS.md          Character profiles template
    STYLE-GUIDE.md         Voice DNA template
    WRITING-RULES.md       General writing checks used in drafting and review
    THEMES.md              Thematic threads template
    STATE.md               Progress tracking template
    CONTEXT.md             Session bootstrap scaffold (derived, auto-regenerated)
    PROGRESS.md            Per-unit progress ledger scaffold (derived)
    BRIEF.md               Project brief template
    WORLD.md               World-building template
    RELATIONSHIPS.md       Derived pairwise relationship map scaffold
    CONFLICTS.md           Derived conflict map scaffold
    pitfalls/              Per-work-type pitfall packs
      novel.md, memoir.md, screenplay.md, runbook.md,
      research_paper.md, poetry_collection.md, comic.md,
      commentary.md (drop-in extensible: contributors add
      <work_type>.md and listPitfallPacks() picks it up)
    technical/             Technical-writing template variants
      DOC-BRIEF.md           Replaces BRIEF.md for technical docs
      AUDIENCE.md            Reader and audience contract
      DEPENDENCIES.md        Systems, owners, and interface map
      SYSTEM.md              Replaces WORLD.md for technical docs
      PROCEDURES.md          Replaces PLOT-GRAPH.md for technical docs
      REFERENCES.md          Replaces THEMES.md for technical docs
    sacred/                Sacred-specific templates
      FIGURES.md             Replaces CHARACTERS.md for sacred works
      DOCTRINES.md           Theological framework
      COSMOLOGY.md           World/cosmological structure
      LINEAGES.md            Genealogies and lineage tracking
      FRAMEWORK.md           Interpretive framework
      THEOLOGICAL-ARC.md     Replaces PLOT-GRAPH.md for sacred works
  bin/
    install.js             Multi-platform installer (Node.js)
  lib/
    installer-runtime-registry.js  Runtime paths and install profiles
    auto-invoke-engine.js          Read-only status, smoke and route audits
    provenance-audit.js    Local provenance classification and report engine
    provenance-provider.js Opt-in watermarks-remover HTTP adapter
    provenance-clean.js    Dry-run-first verified cleaning engine
  docs/
    proof-artifacts.md     Canonical proof layer and artifact index
    quick-proof.md         Executable first-run proof path and command shapes
    getting-started.md     Installation through the first draft
    command-reference.md   Full command listing with usage
    work-types.md          50 work types and how they adapt Scriveno
    voice-dna.md           Voice profile system guide
    publishing.md          Export formats and publishing pipelines
    sacred-texts.md        Sacred work types and voice registers
    translation.md         Translation pipeline guide
    contributing.md        How to extend Scriveno (commands, agents, etc.)
    model-adaptation.md    Runtime and model-tier adaptation contract
    configuration.md       Package, installer, constraints, and project config surfaces
    testing.md             Test suite coverage and release-safety checks
    shipped-assets.md      Canonical shipped-template and trust-file inventory
    runtime-support.md     Canonical runtime matrix and Node baseline
    release-notes.md       Public package-release summaries
    architecture.md        This file
  .manuscript/             Per-project working directory (created by commands)
```

The `.manuscript/` directory is created when a writer runs `/scr:new-work`. It contains the project's context files (STYLE-GUIDE.md, OUTLINE.md, RECORD.md, adapted cast/world/theme surfaces, etc.), plans, drafts, and state. It is not shipped with Scriveno -- it is generated per project.

## Creative Context

Scriveno context files can include optional Creative Context metadata that helps commands route project memory without changing the historical file contract. See [Creative Context](creative-context.md) for the full pilot protocol.

The important rule is unchanged: `STYLE-GUIDE.md` is sovereign and loads first for any prose-producing task. Other metadata is advisory. Existing projects without frontmatter still work through the established filenames.

## Agent Orchestration

Commands invoke agents to perform specialized work. Here is how the orchestration flows:

```
Writer: /scr:draft 3
        |
        v
  commands/scr/draft.md
  (orchestration command)
        |
        |  Check for blocking questions and flagged plans.
        |  On resume, select only missing scenes.
        |
        v
  agents/drafter.md          <-- fresh context per unit
  receives: STYLE-GUIDE.md first, atomic plan, and selected context
            from the work, such as the previous unit’s last 200 words
  writes: .manuscript/drafts/body/3-1-DRAFT.md
  returns: file path and any state nudges to the coordinator
        |
        |  After the coordinator verifies every planned scene:
        v
  agents/voice-checker.md    <-- fresh context
  receives: STYLE-GUIDE.md and all the chapter's scenes
  produces: voice comparison and issues
        |
        v
  draft.md updates RECORD.md, STATE.md and PROGRESS.md
  and reports any pause to the writer or outer workflow
```

The autopilot command (`/scr:autopilot`) chains multiple stages:

```
/scr:autopilot
    |
    FOR each unit in OUTLINE.md:
    |
    +-> /scr:discuss N
    +-> /scr:plan N
    +-> /scr:draft N
    |     +-> drafter agent (per atomic unit)
    |     +-> voice-checker agent
    +-> /scr:editor-review N
    +-> /scr:submit N
    |
    Pause behavior depends on profile:
      guided     -> pause after every atomic unit
      supervised -> pause at structural boundaries
      full-auto  -> pause at quality gates and blockers
```

Key points:

- Commands are orchestrators. They read instructions and coordinate work.
- Agents are workers. They receive specific files and produce specific output.
- Each worker starts with the context supplied by the coordinator. A drafter that needs a fact returns the question to the coordinator, which can arrange a scoped research pass. [Research protocol](research-protocol.md)
- Drafters and voice reviewers load the approved voice guide first. Translation verification has two separate tasks. The meaning reviewer receives only the translation and language directions. The style reviewer starts with the target voice profile. [Translation guide](translation.md)

## Fresh Context per Unit

This is the core architectural pattern that makes Scriveno work. Every agent invocation starts with a clean context -- no prior conversation, no accumulated state, no cross-contamination.

### Why fresh context?

**Voice drift.** When an AI accumulates context across multiple scenes, its writing style gradually shifts. By scene 10, it no longer sounds like the writer -- it sounds like an average of everything it has read. Fresh context forces the agent to re-read STYLE-GUIDE.md every time, resetting the voice profile.

**Context bloat.** A 100,000-word novel would overwhelm the agent's context window if loaded all at once. Fresh context means each unit works within comfortable limits.

**Focus.** The agent receives only what it needs for this one unit. No distractions from other chapters, no temptation to revise what came before, no interference from unrelated plot threads.

### What the drafter receives

Load the project `STYLE-GUIDE.md` first, followed by any supplied series baseline and confirmed character profiles. The project’s voice guide governs narration. Use the optional `WRITING-RULES.md` and applicable pitfall pack as writing checks subordinate to the voice guide.

In the standard profile, the drafter receives the atomic plan, relevant plan notes, `RECORD.md`, place and research excerpts when relevant, the full adapted cast file, up to 200 words from the previous atomic unit, and relevant excerpts from the theme and work files. Use `agents/drafter.md` for the precise load order and the [drafter quality guide](drafter-quality.md) for the `minimal` and `full` profiles.

### What the drafter does NOT receive

- The full manuscript -- trust the plan file
- Other units' drafts -- no cross-contamination
- Revision history -- each draft is fresh
- The writer's conversation -- the agent is a craft worker, not a chatbot

This constraint is what makes voice fidelity possible. The drafter writes one unit at a time, grounded in the voice profile, without drifting toward a generic AI voice.

## Installer Architecture

The installer (`bin/install.js`) handles getting Scriveno's files into the right place for each AI agent runtime.

### Platform detection

The installer detects which AI agents are available by checking for their configuration directories:

| Runtime | Detection | Type |
|---------|-----------|------|
| Claude Code | `~/.claude` exists | commands |
| Cursor | `~/.cursor` exists | commands |
| Gemini CLI | `~/.gemini` exists | commands |
| Codex | `~/.codex` exists | skills |
| OpenCode | `~/.config/opencode` exists | commands |
| GitHub Copilot | `~/.github` exists | commands |
| Windsurf | `~/.windsurf` exists | commands |
| Antigravity | `~/.gemini/antigravity` exists | commands |
| Manus Desktop | `~/.manus` or Manus.app exists | skills |
| Perplexity Desktop | `/Applications/Perplexity.app` or `~/Applications/Perplexity.app` exists | guided-mcp |
| Generic | Fallback (never auto-detected) | skills |

### Three installation strategies

`lib/installer-runtime-registry.js` defines runtime paths, detection and install profiles. `bin/install.js` selects the target, renders the files and writes them. `lib/command-contracts.js` supplies a `Next commands:` block when one is missing during installation.

**Command-directory (type: `commands`).** Copies individual command markdown files into the agent's command directory (for Claude Code, `~/.claude/commands/scr-*.md`; for other slash-command runtimes, nested `scr/` directories are still used). Each file becomes a slash command. Also copies agent files to the agent directory. This is the native approach for agents that support file-based commands.

**Skill-file (type: `skills`).** Generates a single `SKILL.md` manifest file that lists all commands in a table. For platforms that do not support file-based command directories (like Manus), the SKILL.md acts as a command index that the agent reads to discover available commands. The agent reads the matching command file under the bundle’s `commands/scr/` directory.

Codex uses a skill-native variation of this strategy. The installer generates one `$scr-*` skill per Scriveno command under `.codex/skills/`, while also mirroring the underlying command markdown into `.codex/commands/scr/` so the generated skills can read the installed command files as their source of truth.

**Guided local-MCP (type: `guided-mcp`).** Writes setup assets and connector recipes for runtimes that expose a documented local-MCP surface instead of a writable slash-command directory. Perplexity Desktop currently fits this model: Scriveno writes a setup guide and filesystem-server command recipe under `.scriveno/perplexity/`, and the user adds that command inside Perplexity Desktop's Connectors UI.

[T3 Code](runtime-support.md#t3-code) is a provider selector. The CLI resolves it before installation or audit, so manifests and profiles still belong to Codex, Claude Code or OpenCode. The OpenCode renderer translates command IDs to `/scr/name` at the host boundary. The engine normalizes the trigger before checking for repeat suggestions or automation permissions.

### Shared status engine

Scriveno also ships `lib/auto-invoke-engine.js`, exposed through `scriveno status --project .`, `scriveno status . --json`, `scriveno status --project . --apply-safe`, `scriveno sync --check`, `scriveno smoke`, `scriveno agents`, and `scriveno routes`. The installer copies this library into the shared Scriveno asset directory for global and project installs, so command surfaces can call a single status and audit engine before falling back to embedded markdown logic. The shared asset directory also receives `templates/`, `data/`, and `docs/`, including [`docs/model-adaptation.md`](model-adaptation.md), so runtime-specific command surfaces can reference one model adaptation contract.

The engine checks disk evidence only: project presence, required project files, STATE.md, CONTEXT.md freshness, plan files, draft files, review coverage, unresolved notes, revision-track proposals, translation work, publishing prerequisites, exports, history, and save signals. It also computes the per-unit progress ledger (done / in progress / untouched) through `computeProgressLedger`, which `/scr:progress` and `.manuscript/PROGRESS.md` build on. It recommends the next command, but it does not mutate files and does not spawn agents by itself. That boundary keeps proactive behavior portable across Claude Code, Codex, Cursor, Gemini CLI, OpenCode, GitHub Copilot, Windsurf, Antigravity, Manus, Perplexity Desktop, and Kimi-compatible generic fallback hosts.

The engine now reports three automation lanes:

- **Candidate agents**: bounded specialist routes that may spawn when the host supports it, such as `drafter`, `voice-checker`, `continuity-checker`, `translator`, `plan-checker`, beta-reader workers, and import analysis workers.
- **Candidate local helpers**: deterministic file or status helpers such as `/scr:save`, `/scr:scan`, `/scr:check-notes`, `/scr:progress`, `/scr:session-report`, and `/scr:sync`.
- **Manual gates**: writer-owned routes that need explicit confirmation, including publishing packages, export overwrites, and revision-track merge or proposal decisions.

Every command registry category has an automation lane through `getCommandAutomationPolicy()`. Command-specific entries can override the category default. Use `scriveno routes --json` to inspect the effective lane for each command.

For a planned chapter, a blocking question leads to `/scr:discuss` and a flagged check leads back to `/scr:plan`. When the plan is ready, any missing scene keeps the chapter at `/scr:draft`. Completed drafts without reviews lead to `/scr:editor-review` before export. Notes route to `/scr:check-notes`. Revision proposals route to `/scr:editor-review --proposal` or `/scr:track`. Publishing gaps route to `/scr:front-matter`, `/scr:back-matter`, `/scr:blurb`, `/scr:cover-art`, or `/scr:publish` depending on disk evidence.

The route graph uses `command_intents` for lifecycle discovery and `command_families` for specialist hubs. See the [route graph audit](route-graph.md) for family membership and recommendation priorities.

The same engine now exposes:

- **Safe apply reporting**: `status --apply-safe` runs read-only checks, identifies safe helpers, lists agent candidates, and marks write-gated actions as skipped.
- **Sync check**: `sync --check` combines project status, safe apply, agent availability, and runtime smoke into one transcript.
- **Agent availability**: `agents` verifies prompt fallback readiness for non-Codex runtimes, metadata readiness for Codex, and the shared host-owned model policy.
- **Runtime smoke**: `smoke` checks installed command, skill, guide, agent, metadata, shared-engine, and shared model-doc surfaces.
- **Route graph audit**: `routes` derives a command graph from constraints, command intents, command families, dependencies, and automation lanes.
- **First-run guide**: `first-run` prints the guided proof path, runtime command shapes, proof artifacts, demo sequence, and next commands.

### Installation modes

The installer supports two scopes:

- **Global** -- Installs to the user's home directory (`~/.claude/commands/scr-*.md` for Claude Code). Commands available in all projects.
- **Project** -- Installs to the current project directory (`.claude/commands/scr-*.md` for Claude Code). Commands scoped to this project only.

Choose either scope during installation. Guided targets write their setup assets to that scope. The connector can access the project paths the writer allows. Choose a command profile independently of scope. Fresh installs default to `core`, and a reinstall reuses a recorded profile when it can resolve it. See [Installer targets](configuration.md#installer-targets) for profile choices.

### Runtime credibility

Scriveno's installer compatibility floor is `Node.js >=20.0.0`. For new installs, prefer a currently supported LTS such as Node.js 24. The compatibility floor applies to `npx @hxp-tools/scriveno@latest`, `bin/install.js`, `scriveno status --project .`, the proactive audit commands, the shared status engine, and the repo's JavaScript test suite, not to the markdown command system once files are installed.

This architecture doc is intentionally about mechanics: detection rules, install path shapes, `commands` versus `skills` versus `guided-mcp`, and global versus project scope. For the authoritative runtime matrix, support levels, and verification status, see [`docs/runtime-support.md`](runtime-support.md).

## Voice DNA Pipeline

The Voice DNA system is what makes Scriveno's output sound like the writer, not like AI. Here is how STYLE-GUIDE.md flows through the system.

### Creation

When the writer runs `/scr:new-work`, Scriveno asks if they have existing writing samples. If they do, `/scr:profile-writer` analyzes the samples across 15+ dimensions to build the voice profile:

- Point of view (close third, first person, omniscient, etc.)
- Tense (past, present, mixed)
- Sentence architecture (length distribution, variation patterns)
- Vocabulary register (formal, conversational, lyrical, sparse)
- Word origin preference (Anglo-Saxon vs Latinate)
- Figurative density (metaphor/simile frequency)
- Dialogue style (tagged, untagged, dialect handling)
- Pacing (scene-to-summary ratio, paragraph rhythm)
- Always/never/consider rules (specific writer preferences)

The result is saved to `.manuscript/STYLE-GUIDE.md`.

### Loading

The drafter and voice checker read STYLE-GUIDE.md **first**, before any other manuscript file. For translated voices, see the [separate guidance for meaning and style](translation.md).

### Enforcement

The voice-checker agent (`agents/voice-checker.md`) compares drafted prose against STYLE-GUIDE.md and produces:

- A voice consistency score
- Specific issues organized by category (structural voice, lexical voice, character voice, AI-slop indicators)
- Severity ratings (drift vs critical violation)

Each drafted unit gets a [voice comparison](voice-dna.md). Automation pauses below 75, for an unverified comparison or when drift exceeds the configured threshold. Guide history and calibration follow the exact approved bytes.

### Calibration

Writers can refine their voice profile over time with `/scr:voice-test` (test the profile against new samples) and `/scr:profile-writer` (re-analyze with additional samples). The profile is additive -- new samples refine the dimensions, they do not replace them.

## Design Principles

### Zero dependencies

Scriveno's `package.json` has no runtime dependencies. The installer and support helpers use Node.js built-ins, and commands remain markdown. This reduces dependency version conflicts and third-party package exposure, but it does not eliminate CI, release-identity, registry, or host-tool supply-chain risk. External tools (Pandoc, Typst) are optional prerequisites for export features. Keep Node.js available after setup for local helpers, including voice checks, project status and file inspection. Saving a checkpoint also needs Git and local write permission.

### Plan is canonical

The product plan is the source of truth. If a command file contradicts the plan, the command file is wrong. This ensures consistency across 130 commands and prevents drift as multiple contributors work on the system.

### Backward compatibility

Existing commands must keep working as new features are added. The constraint system (CONSTRAINTS.json) makes this manageable -- new work types and commands are additive, and existing `available` arrays are not modified without explicit decision.

### Progressive disclosure

Onboarding asks 3 questions max. Depth is optional and additive. The writer should be drafting within minutes, not configuring options. Advanced features (autopilot profiles, voice calibration, sacred voice registers) are discoverable but not mandatory.

## Next Steps

To extend Scriveno, see the [contributor guide](contributing.md). For the full command listing, see the [command reference](command-reference.md).
