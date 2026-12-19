# Contributing to Scriveno

Scriveno is a markdown-first skill system with a dependency-free Node.js support layer. Most behavior lives in files that AI agents read and execute. Deterministic installer, status, safety, and provenance behavior lives in `bin/` and `lib/`. There is no compilation or bundling step and no npm runtime dependency graph.

This guide walks you through extending Scriveno: adding commands, agents, work types, templates, and export formats. Each section is self-contained -- jump to what you need. For release operations, use [Release Checklist](release-checklist.md).

## File Structure Overview

See [Architecture](architecture.md#file-structure) for the repository layout and [Shipped Assets](shipped-assets.md) for the bundled files. Include focused `node --test` coverage when you change a helper.

## Adding a Command

Every `/scr:*` command is a markdown file in `commands/scr/`. The agent reads the file and follows its instructions. Here is the complete process.

### Step 1: Create the command file

Create `commands/scr/{name}.md` with YAML frontmatter and a markdown body. Here is a minimal example based on the `add-note` command:

```yaml
---
description: Add a quick note or reminder to the project notes file.
argument-hint: "<note text>"
---
```

The frontmatter has two fields:

- **`description`** -- One-line summary shown in help and command listings
- **`argument-hint`** -- Shows the expected arguments (use `<required>` and `[optional]` notation)

After the frontmatter, write the command instructions in markdown. Here is what the body of `add-note.md` looks like:

```markdown
# Add Note

You are adding a quick note to the project's notes file.

## What to do

1. Take the note text from the argument
2. Open `.manuscript/NOTES.md` (create it if it doesn't exist)
3. If creating: add header `# Project Notes\n\n`
4. Append the note with a timestamp:
   - [2026-04-07 14:30] Note text here
5. Save the file
6. Confirm: "Note added."
```

The body tells the AI agent exactly what to do -- step by step, in plain language.

Every command file also ends with a `## Response Contract` section. `test/commands.test.js` checks its required sentences, so copy the section from an existing command such as `commands/scr/add-note.md` and adjust only the examples.

### Step 2: Add to CONSTRAINTS.json

Open `data/CONSTRAINTS.json` and add an entry under the `"commands"` object:

```json
{
  "add-note": {
    "category": "utility",
    "available": ["all"],
    "description": "Add a quick note or reminder to the project notes file"
  }
}
```

The command entry fields:

- **`category`** -- Groups the command in help output (core, navigation, structure, craft, publishing, utility, sacred_exclusive, etc.)
- **`available`** -- Which work type groups can use this command. Use `["all"]` for universal commands, or list specific groups like `["prose", "script"]`
- **`description`** -- Help text consistent with the command’s frontmatter

Some commands have additional fields:

```json
{
  "draft": {
    "category": "core",
    "available": ["all"],
    "renames_by_unit": true,
    "description": "Draft the planned unit"
  }
}
```

- **`renames_by_unit`** -- Legacy schema flag indicating that the command adapts its terminology based on the work type. A novel project still runs `/scr:draft`, but Scriveno presents the work as drafting a chapter; a screenplay presents it as drafting an act.
- **`adapted`** -- Work-type-specific overrides (renames, behavior changes). For example, `editor-review` becomes `peer-review` for academic works.

Registration also needs these entries, which the tests check.

- Add the command to at least one list in `command_intents` or one family in `command_families` in `data/CONSTRAINTS.json`. `add-note` belongs to an intent list and to the `session` family. Check the result with `node bin/install.js routes --json` and the [route graph guide](route-graph.md).
- Add one entry for `/scr:{name}` to [the command reference](command-reference.md), following the existing heading format. Its usage line must match the `argument-hint` and its availability must match the registry. Update the headline command count there.
- Decide which install profiles include the command. Profile definitions live in `SURFACE_PROFILES` in `lib/installer-runtime-registry.js`. A command outside a profile is not installed with it.

### Step 3: Understand adaptive terminology

Commands that set `renames_by_unit: true` in CONSTRAINTS.json adapt their terminology based on `command_unit` in the project's `.manuscript/config.json`. The command file itself handles this:

```markdown
## Adaptive naming

Load `.manuscript/config.json` for `command_unit`. This command stays `/scr:draft`; use the active unit term in prompts and output.
```

When a writer starts a novel project, `command_unit` is set to `"chapter"`, so `/scr:draft` is presented in chapter terms. For a screenplay, the same `/scr:draft` command is presented in act terms. The command file itself does not change -- the adaptation happens at runtime through config.json.

### Step 4: Write a full command

A full command file typically has these sections:

1. **Title** -- `# Command Name`
2. **Adaptive naming** (if applicable) -- How the command name adapts
3. **Prerequisites** -- What must exist before this command runs
4. **What to do** -- Step-by-step instructions for the agent
5. **Tone** -- How the agent should communicate with the writer
6. **Edge Cases** -- What to do when things go wrong

Look at `commands/scr/draft.md` for a complex example (orchestrates the drafter agent) or `commands/scr/add-unit.md` for a structural command with work-type adaptation.

Every command ends each writer-facing response with a `Next commands:` block containing one to four available commands and a short explanation for each. Use canonical IDs in source and the active host’s invocation format in the response.

### Minimal vs full

A minimal command like `add-note.md` needs frontmatter, a short procedure and the response contract. A full command like `draft.md` adds adaptive terminology, prerequisites, worker dispatch, autopilot behavior and tone guidance. Start minimal and add sections as needed.

## Adding an Agent

Agents are specialized markdown files in `agents/`. Commands dispatch them only through a launch that passes the [worker isolation preflight](subagent-spawning-protocol.md#worker-isolation-preflight).

### Step 1: Create the agent file

Create `agents/{name}.md` with YAML frontmatter:

```yaml
---
name: drafter
description: Drafts a single atomic unit in the writer's voice. Invoked in fresh context per atomic unit.
tools: Read, Write
---
```

The frontmatter fields:

- **`name`** -- Agent identifier
- **`description`** -- What the agent does
- **`tools`** -- The tools the role is meant to use. Use `[]` for a role that needs none, as `agents/translator.md` does

Agent files carry no model field. The host chooses the model. The `tools` field describes intent and does not enforce permissions. A verified launch sets the effective tools and file access through host controls. Read-only roles run with all tools disabled regardless of their metadata. Only the drafter assigned a new draft may write, and only that one file. See the [verified launch list](subagent-spawning-protocol.md#verified-launch-list).

Add the agent to `AGENT_NAMES` in `lib/installer-runtime-registry.js` so installation and smoke checks account for it. List the file in the `package.json` `files` array. Check the installed prompt and, for Codex, the generated agent metadata. A new role is outside the native profile in the [Subagent Spawning Protocol](subagent-spawning-protocol.md#native-agents-file-profile) until maintainers verify it there.

### Step 2: Write the agent body

The body explains what the agent receives, what it does, and what it must never do. Here is the pattern from `agents/drafter.md`:

```markdown
# Drafter agent

You are the Scriveno drafter. Your single job is to draft one atomic unit
in the writer's established voice.

## What you receive

Load the project STYLE-GUIDE.md first. Include the atomic plan and the context required by the active draft profile, as listed in agents/drafter.md.

## How to draft

[Step-by-step instructions...]

## What you must never do

[Hard constraints...]
```

### The fresh-context-per-unit pattern

Apply these rules whenever a command dispatches a worker.

- The worker's task context holds only its brief and the verified inputs for this one unit, with no inherited conversation or accumulated state
- The order of inputs follows the role. The drafter and voice checker load the approved STYLE-GUIDE.md first. The translator loads the approved target-language profile first, then the source guide and source unit. The blind back-translation meaning reviewer gets only the translated text and the language to back-translate into
- The worker returns its result to the coordinator, which verifies it and owns project state
- If no verified launch is available, the pass is reported unverified. A native-only request with no qualifying native launch stops without a fallback

This limits what can carry over between units. [Architecture](architecture.md#fresh-context-per-unit) explains the reasons and the [Subagent Spawning Protocol](subagent-spawning-protocol.md) defines the full contract.

### Existing agents

`AGENT_NAMES` in `lib/installer-runtime-registry.js` lists the installed roles. Read each file's `description` for its purpose. The [Subagent Spawning Protocol](subagent-spawning-protocol.md#native-agents-file-profile) names the same roles and the command-local back-translation readers.

## Adding a Work Type

Work types define what a writer is creating -- novel, screenplay, Quran commentary, etc. They live in `data/CONSTRAINTS.json` under two sections.

### Step 1: Check if you need a new group

Work types belong to groups defined in `work_type_groups`. See [Work Type Groups](work-types.md#work-type-groups) for the current groups and members.

If your work type fits an existing group, skip to Step 2. Otherwise, merge the new group into the existing registry.

```json
{
  "work_type_groups": {
    "your_group": {
      "label": "Your Group",
      "members": ["your_work_type"]
    }
  }
}
```

### Step 2: Add the work type entry

Add an entry to `work_types` in `data/CONSTRAINTS.json`. This example uses the existing prose group.

```json
{
  "your_work_type": {
    "label": "Your Work Type",
    "group": "prose",
    "hierarchy": { "top": "part", "mid": "chapter", "atomic": "scene" },
    "command_unit": "chapter"
  }
}
```

The fields:

- **`label`** -- Human-readable name
- **`group`** -- Which group this belongs to
- **`hierarchy`** -- Three structural levels:
  - `top` -- Largest division (part, act, testament). Use `null` if not applicable.
  - `mid` -- Middle division (chapter, scene, section)
  - `atomic` -- Smallest draft unit (scene, beat, verse, stanza)
- **`command_unit`** -- Which hierarchy level commands operate on by default

For sacred work types, see the [registry defaults](architecture.md#work_types) for an example of `config_defaults`.

### Step 3: Add to the group's members array

Append the new work type key to the matching group's `members` array. Keep all existing entries. If you created a group in Step 1, set the work type's `group` to that new key and check that it appears in the group exactly once.

### Step 4: Update command availability

Review commands in CONSTRAINTS.json. For each command, check its `available` array. If the command should work with your new work type's group, it probably already does (most commands use `["all"]`). If a command is group-restricted and should include your type, add the group name.

## Adding a Template

Templates are markdown files in `templates/` that define the starting content for project context files. When a writer runs `/scr:new-work`, these templates are copied into `.manuscript/`.

### Step 1: Create the template file

Create `templates/{NAME}.md` with placeholder content. Here is the pattern -- each template uses `{placeholders}` that the `new-work` command fills in:

```markdown
# {work_title} -- Work Overview

## Premise

{premise}

## Tone & Mood

[To be developed during /scr:discuss]
```

### Step 2: Technical and sacred variants

If your template needs a technical-writing-specific or sacred-specific version, add it to `templates/technical/` or `templates/sacred/`. These templates replace or extend the standard ones for their work-type groups. For example, `templates/CHARACTERS.md` becomes `templates/technical/AUDIENCE.md` for technical docs and `templates/sacred/FIGURES.md` for sacred works. The `file_adaptations` section of `data/CONSTRAINTS.json` maps each standard file to its group replacement. [Shipped Assets](shipped-assets.md) lists the bundled templates.

### Step 3: Register in config.json

The `templates/config.json` file is the project configuration template. If your new template adds a configuration option, add the default value there.

## Adding an Export Format

Export templates live in `data/export-templates/` and define how manuscripts are converted to output formats.

See `docs/shipped-assets.md` for the canonical inventory of shipped export templates and trust-critical launch assets.

### Step 1: Create the template file

Add your template to `data/export-templates/`. Name your file `scriveno-{purpose}.{ext}` following the existing pattern, such as `scriveno-book.typst`, `scriveno-epub.css` and `scriveno-academic.latex`. Add it to [Shipped Assets](shipped-assets.md#export-templates-shipped-today) in the same change.

### Step 2: Update the export command

The export command (`commands/scr/export.md`) needs to know about your format. Add handling for the new format in the command's instruction body.

### Step 3: Register format availability

Register the format under `exports` in `data/CONSTRAINTS.json`. Set `available` to the supported work type groups or `["all"]` for a universal format.

## Local Setup and Maintenance

Use npm and Git with a currently supported LTS such as Node.js 24. The installer accepts Node.js >=20.0.0. The [test runner](testing.md#run-the-suite) needs at least 20.10 on the Node 20 line.

Working principles:

- keep the system markdown-first and dependency-light
- preserve the Voice DNA pipeline
- keep `>=20.0.0` as the installer compatibility floor unless the product plan changes
- treat `docs/runtime-support.md` and `docs/shipped-assets.md` as trust-critical docs
- avoid overstating runtime parity or shipped assets
- if a command file and the plan disagree, the plan is canonical and the command should be corrected

Useful commands:

```bash
npm test                                   # full suite
node --test test/package.test.js test/constraints.test.js   # targeted subset
npm run policy:check                       # writing-policy gate for docs, prompts, and commands
npm run release:check                      # release gate before publishing
npm start                                  # start the installer locally
node /absolute/path/to/scriveno/bin/install.js --runtime codex --project --profile full --dry-run
```

Run installation from a test project using the checkout’s absolute `bin/install.js` path. The example previews a project-scoped install. Omit `--dry-run` to write those files. Run `smoke` and `agents` with the same project and runtime options to check the resulting install. See [Runtime Support](runtime-support.md#runtime-smoke-and-agent-checks) for the audit commands.

Use `smoke` and `agents` to check installed files. Check discovery separately in the running host. Verify isolation at launch using the [worker isolation preflight](subagent-spawning-protocol.md#worker-isolation-preflight). Installer coverage alone cannot establish host-runtime parity.

Docs are part of the shipped product. If you change visible behavior, update every affected documentation surface in the same pass: root docs, files under `docs/`, proof READMEs, template READMEs, and command markdown that exposes user-facing contracts.

## Testing Your Changes

Scriveno has a test suite that validates the constraint system and command structure.

### Run the tests

```bash
npm test
```

The suite covers the constraint registry, command file structure, the command reference, installed file layouts for the registered targets and the trust-sensitive docs. It runs in temporary projects and does not exercise a live host. See [Testing](testing.md#high-signal-test-categories) for the categories and [When to add tests](testing.md#when-to-add-tests).

### Manual verification

After adding a command, verify:

1. The command file exists at `commands/scr/{name}.md` and ends with the response contract
2. The CONSTRAINTS.json entry matches the file and the command belongs to an intent or family
3. The descriptions in frontmatter and CONSTRAINTS.json describe the same operation
4. The command reference entry matches the `argument-hint` and availability
5. If the command references other files, those files exist

## Documenting a Release

When a package release changes the public story, update the release docs alongside the code.

### Release docs to update

- `CHANGELOG.md` -- package-level release history
- `docs/release-notes.md` -- public-facing summary of what changed and why it matters
- `README.md` -- current version/status blurb when the release changes the headline positioning
- `docs/quick-proof.md` -- proof-first first-run route when install, demo, or proof expectations change
- `docs/starter-sets.md` -- goal-based command paths when command positioning changes
- `docs/release-checklist.md` -- publish workflow when release validation changes
- `docs/shipped-assets.md` -- canonical inventory when bundled docs, templates, proof assets, or trust-critical files change
- `docs/command-reference.md` -- command contract reference when command behavior or flags change
- `docs/auto-invoke-policy.md` -- proactive routing, safe apply, local-helper, and agent-spawn policy
- `docs/runtime-support.md` -- runtime matrix, install-surface checks, and agent availability claims
- `docs/route-graph.md` -- route graph, automation lanes, and priority fixtures when route logic changes
- `templates/*/README.md` and `data/proof/*/README.md` -- shipped profile and proof documentation when those assets change

### Before a release

Bump the version in `package.json` and every mirror that `test/constraints.test.js` checks, including `package-lock.json`, `data/CONSTRAINTS.json` and `templates/config.json`. Add the release to `CHANGELOG.md` and `docs/release-notes.md`. For runtime, installer, agent, sync or route changes, also run `node bin/install.js sync --check`, `smoke --json`, `agents --json` and `routes --json` from a test install. [Release Checklist](release-checklist.md) owns the gates, signing, packing and publication steps. Publish only after the docs and package metadata tell the same story.

## Code Style

Scriveno follows these conventions:

- **File formats.** Write commands, agent prompts and manuscript templates in Markdown. Keep configuration templates in JSON and follow the target format for export files.
- **YAML frontmatter** -- Delimited by `---` on its own line, top and bottom
- **No build step** -- Refresh the installed copy to test a source edit through the host
- **Friendly, direct tone** -- Write instructions as if talking to a capable colleague
- **Real examples** -- Use actual codebase patterns, not invented ones
- **Explicit inputs** -- Name required files and explain what to do when an input is missing

### Frontmatter conventions

Command frontmatter uses lowercase keys with hyphens:

```yaml
---
description: What this command does in one line.
argument-hint: "[optional args] <required args>"
---
```

Agent frontmatter uses lowercase keys:

```yaml
---
name: agent-name
description: What this agent does.
tools: Read, Write
---
```

## Questions?

Check the [architecture overview](architecture.md) for how the whole system fits together, or the [command reference](command-reference.md) for the full list of commands and their usage.
